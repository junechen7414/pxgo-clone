package com.pxgo.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import com.pxgo.dto.PurchaseReceipt;
import com.pxgo.dto.PurchaseRequest;
import com.pxgo.entity.Buyer;
import com.pxgo.entity.ProductStock;
import com.pxgo.entity.PurchaseSubmission;
import com.pxgo.entity.SubmissionItem;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;

/**
 * 保存一次購買意圖、固定首次受理答案，並原子地保留完整帳面數量。
 * 呼叫者提供可信的買方識別，不可直接信任 HTTP 傳來的任意買方欄位。
 * 受理不是現場供應保證；本用例不包含揀貨、取消或解除保留。
 */
@Service
@Validated
public class Purchasing {
    private final EntityManager entityManager;

    /**
     * 使用 Spring 管理的持久化環境；不用自行建立連線或開始第二個交易。
     *
     * @param entityManager 參與當前交易的 EntityManager
     */
    public Purchasing(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    /**
     * 一次操作的結果；建立與重播共用相同的不可變答案。
     *
     * @param receipt 已保存的首次受理結果
     * @param created 本次是否建立新紀錄，重播時為 false
     */
    public record Submission(PurchaseReceipt receipt, boolean created) {
    }

    /** 此用例無法完成的明確原因，不包含正常的逐項排除。 */
    public static final class Rejected extends RuntimeException {
        /** 送單或查詢的呼叫契約問題，不是通用錯誤碼全集。 */
        public enum Reason {
            /** 同次要求中商品重複，不能推測應合併還是覆蓋。 */
            DUPLICATE_PRODUCT,
            /** 新意圖的買方不存在或不具資格。 */
            BUYER_INELIGIBLE,
            /** 相同 key 已綁定其他內容。 */
            SUBMISSION_CONTENT_CONFLICT,
            /** 沒有屬於此買方的對應紀錄。 */
            SUBMISSION_NOT_FOUND
        }

        /** 呼叫者可判斷的拒絕分類，不保存原始請求或個資。 */
        private final Reason reason;

        private Rejected(Reason reason) {
            super(reason.name());
            this.reason = reason;
        }

        /**
         * 讀取拒絕分類，正常逐項排除不會使用這個例外。
         * @return 呼叫者可辨認的用例拒絕原因
         */
        public Reason reason() {
            return reason;
        }
    }

    /**
     * 保存原始要求、所有逐項結果及保留，一起提交或一起 rollback。
     * <p>同買方、同 key 與相同商品／數量／同意價會重播首次答案，忽略排列差異。
     * 重播先於目前資格、現價與庫存檢查，所以不會重試原排除項或再次保留。
     * 全數排除仍會保存；只有新意圖需要啟用中的買方。
     * <p>同買方的送單依序處理；先鎖買方，商品再依 ID 遞增逐列鎖定。
     * 獨立呼叫經 Spring 交易代理返回後已完成提交。若上層有交易，則參與上層交易；
     * 不得帶著預先載入的舊 entity 呼叫，也不應在這個交易裡等待人工處理。
     * 技術失敗或回應遺失時，必須以原 key／原內容確認，不代表已知 commit 未成功。
     *
     * @param buyerId 可信的正整數買方識別，不是任意請求欄位
     * @param key 買方範圍的穩定 UUID，重試時沿用
     * @param request 非 null、結構有效且沒有重複商品的原始意圖
     * @return 固定受理答案及是否首次建立
     * @throws Rejected if products repeat, the new-intent buyer is ineligible, or the key conflicts
     * @throws jakarta.validation.ConstraintViolationException if the request structure is invalid
     * @see PurchaseReceipt
     */
    @Transactional(isolation = Isolation.READ_COMMITTED, timeout = 5)
    public Submission submit(@Positive int buyerId, @NotNull UUID key, @NotNull @Valid PurchaseRequest request) {
        requireDistinctProducts(request);
        Buyer buyer = lockBuyer(buyerId);
        Optional<PurchaseSubmission> existing = findByIntent(buyerId, key);
        if (existing.isPresent()) {
            return replay(existing.get(), request);
        }
        if (!buyer.isEnabled()) {
            throw new Rejected(Rejected.Reason.BUYER_INELIGIBLE);
        }
        Map<Integer, ProductStock> products = lockProducts(request);
        List<SubmissionItem> items = evaluateItems(request, products);
        return save(buyerId, key, items);
    }

    /**
     * 只讀買方自己的首次受理，不推測或重新計算供應進度。
     * 找不到與屬於其他買方的紀錄刻意使用同一結果，停用不阻擋讀取舊紀錄。
     *
     * @param buyerId 可信的買方識別
     * @param id 非 null 的購買紀錄 UUID
     * @return 不回查現價的歷史快照
     * @throws Rejected if there is no matching receipt owned by this buyer
     */
    @Transactional(readOnly = true)
    public PurchaseReceipt get(@Positive int buyerId, @NotNull UUID id) {
        return entityManager.createQuery("""
                select s from PurchaseSubmission s where s.id = :id and s.buyerId = :buyer
                """, PurchaseSubmission.class).setParameter("id", id).setParameter("buyer", buyerId)
                .getResultList().stream().findFirst().map(PurchaseSubmission::receipt)
                .orElseThrow(() -> new Rejected(Rejected.Reason.SUBMISSION_NOT_FOUND));
    }

    private void requireDistinctProducts(PurchaseRequest request) {
        Set<Integer> ids = new HashSet<>();
        for (PurchaseRequest.Item item : request.items()) {
            if (!ids.add(item.productId())) {
                throw new Rejected(Rejected.Reason.DUPLICATE_PRODUCT);
            }
        }
    }

    private Buyer lockBuyer(int buyerId) {
        Buyer buyer = entityManager.find(Buyer.class, buyerId, LockModeType.PESSIMISTIC_WRITE);
        if (buyer == null) {
            throw new Rejected(Rejected.Reason.BUYER_INELIGIBLE);
        }
        return buyer;
    }

    private Optional<PurchaseSubmission> findByIntent(int buyerId, UUID key) {
        return entityManager.createQuery("""
                select s from PurchaseSubmission s where s.buyerId = :buyer and s.submissionKey = :key
                """, PurchaseSubmission.class).setParameter("buyer", buyerId).setParameter("key", key)
                .getResultList().stream().findFirst();
    }

    private Submission replay(PurchaseSubmission stored, PurchaseRequest request) {
        if (!stored.hasSameIntent(request)) {
            throw new Rejected(Rejected.Reason.SUBMISSION_CONTENT_CONFLICT);
        }
        return new Submission(stored.receipt(), false);
    }

    /** Lock acquisition is deliberately sequential; ORDER BY alone does not guarantee row-lock order. */
    private Map<Integer, ProductStock> lockProducts(PurchaseRequest request) {
        Map<Integer, ProductStock> products = new HashMap<>();
        List<Integer> ids = request.items().stream().map(PurchaseRequest.Item::productId).sorted().toList();
        for (int id : ids) {
            ProductStock product = entityManager.find(ProductStock.class, id, LockModeType.PESSIMISTIC_WRITE);
            if (product != null) {
                products.put(id, product);
            }
        }
        return products;
    }

    private List<SubmissionItem> evaluateItems(PurchaseRequest request, Map<Integer, ProductStock> products) {
        List<SubmissionItem> results = new ArrayList<>();
        for (PurchaseRequest.Item item : request.items()) {
            results.add(evaluate(item, products.get(item.productId())));
        }
        return results;
    }

    /** First applicable exclusion wins; normal exclusions never mark the transaction rollback-only. */
    private SubmissionItem evaluate(PurchaseRequest.Item item, ProductStock product) {
        if (product == null) {
            return SubmissionItem.excluded(item, PurchaseReceipt.Reason.PRODUCT_NOT_FOUND, null);
        }
        if (!product.isSaleable()) {
            return SubmissionItem.excluded(item, PurchaseReceipt.Reason.NOT_SALEABLE, null);
        }
        if (product.unitPrice() != item.agreedUnitPrice()) {
            return SubmissionItem.excluded(item, PurchaseReceipt.Reason.PRICE_CHANGED, product.unitPrice());
        }
        if (product.available() < item.quantity()) {
            return SubmissionItem.excluded(item, PurchaseReceipt.Reason.INSUFFICIENT_STOCK, null);
        }
        product.reserve(item.quantity());
        return SubmissionItem.accepted(item, product);
    }

    private Submission save(int buyerId, UUID key, List<SubmissionItem> items) {
        var submission = new PurchaseSubmission(buyerId, key, items);
        entityManager.persist(submission);
        entityManager.flush();
        return new Submission(submission.receipt(), true);
    }
}
