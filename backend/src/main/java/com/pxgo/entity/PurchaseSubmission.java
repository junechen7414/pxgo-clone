package com.pxgo.entity;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import com.pxgo.dto.PurchaseReceipt;
import com.pxgo.dto.PurchaseRequest;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderColumn;
import jakarta.persistence.Table;

/**
 * 買方一次意圖與首次受理結果的持久紀錄；全數排除也保存。
 * 這不是已保證供應的 Order，也不提供任意修改或重設首次結果的操作。
 */
@Entity
@Table(name = "purchase_submission")
public class PurchaseSubmission {
    @Id
    private UUID id;
    @Column(name = "buyer_id", nullable = false, updatable = false)
    private int buyerId;
    @Column(name = "submission_key", nullable = false, updatable = false)
    private UUID submissionKey;
    @Column(name = "submitted_at", nullable = false, updatable = false)
    private Instant submittedAt;
    @ElementCollection
    @CollectionTable(name = "purchase_submission_item", joinColumns = @JoinColumn(name = "submission_id"))
    @OrderColumn(name = "line_number")
    private List<SubmissionItem> items = new ArrayList<>();

    /** 僅供 JPA 載入。 */
    protected PurchaseSubmission() {
    }

    /**
     * 建立新紀錄；用例負責先鎖買方／商品並在同交易保存保留。
     *
     * @param buyerId 已驗證的新送單買方
     * @param key 買方範圍內尚未使用的意圖識別
     * @param items 已依原始順序核對的所有結果，不刪除未受理項
     */
    public PurchaseSubmission(int buyerId, UUID key, List<SubmissionItem> items) {
        id = UUID.randomUUID();
        this.buyerId = buyerId;
        submissionKey = key;
        // Align with the database precision so first response and replay share the same instant.
        submittedAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
        this.items.addAll(items);
    }

    /**
     * 比較商品、數量及同意價，忽略排列與 JSON 表達方式。
     *
     * @param request 已驗結構且沒有重複 productId 的原意圖
     * @return 是否與保存的首次要求完全相同
     */
    public boolean hasSameIntent(PurchaseRequest request) {
        Map<Integer, PurchaseRequest.Item> submitted = request.items().stream()
                .collect(Collectors.toMap(PurchaseRequest.Item::productId, item -> item));
        return items.size() == submitted.size()
                && items.stream().allMatch(item -> item.matches(submitted.get(item.productId())));
    }

    /**
     * 從保存的資料建立答案，不回查現價、可售或目前庫存。
     *
     * @return 首次排列與微秒精度時間的不可變快照
     */
    public PurchaseReceipt receipt() {
        return new PurchaseReceipt(id, submittedAt, items.stream().map(SubmissionItem::receipt).toList());
    }
}
