package com.pxgo.service;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.pxgo.dto.StorePickingDetail;
import com.pxgo.dto.StorePickingList;

import jakarta.persistence.EntityManager;
import jakarta.persistence.Tuple;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 從既有受理／有效保留派生門市待揀視圖；不認領、不寫庫存，也不改首次受理結果。
 * 查詢所有買方，不以目前買方資格、商品可售或現價過濾既有工作。
 */
@Service
@Transactional(readOnly = true)
public class StorePicking {
    private static final String PENDING = "i.acceptedQuantity > 0 and i.reservedQuantity > 0";
    private final EntityManager entityManager;

    /**
     * 直接使用 Spring 管理的持久化環境，不另建資料來源或資料存取框架。
     *
     * @param entityManager Spring 管理的唯讀持久化環境
     */
    public StorePicking(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    /**
     * 查一頁要求摘要，不載入全表或取得寫鎖。多讀一筆只供計算 hasNext，不做 total count。
     *
     * @param page 從零開始的頁碼
     * @param size 每頁 1 至 100 筆
     * @return 按首次保存時間／ID 遞增的當次查詢快照，超出最後一頁時為空
     * @throws IllegalArgumentException if pagination is invalid or its offset exceeds the JPA integer range
     */
    public StorePickingList list(int page, int size) {
        long offset = (long) page * size;
        if (page < 0 || size < 1 || size > 100 || offset > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("Invalid picking page or size");
        }
        List<StorePickingList.Item> found = entityManager.createQuery("""
                select new com.pxgo.dto.StorePickingList$Item(s.id, s.buyerId, s.submittedAt, count(i.productId))
                from PurchaseSubmission s join s.items i
                where %s
                group by s.id, s.buyerId, s.submittedAt
                order by s.submittedAt asc, s.id asc
                """.formatted(PENDING), StorePickingList.Item.class)
                .setFirstResult((int) offset).setMaxResults(size + 1).getResultList();
        return new StorePickingList(found.subList(0, Math.min(size, found.size())), page, size, found.size() > size);
    }

    /**
     * 查仍待揀的行；不 join 目前商品，不因下架／改價而藏起已保存工作。
     *
     * @param id 原購買要求的非 null 識別
     * @return 依原行順序的明細；不存在、全排除或已無有效保留時為 empty，不代表原紀錄被刪除
     */
    public Optional<StorePickingDetail> detail(UUID id) {
        List<Tuple> rows = entityManager.createQuery("""
                select s.id as id, s.buyerId as buyerId, s.submittedAt as submittedAt,
                       i.productId as productId, i.acceptedName as acceptedName,
                       i.acceptedUnitPrice as acceptedUnitPrice, i.acceptedQuantity as acceptedQuantity,
                       i.reservedQuantity as reservedQuantity
                from PurchaseSubmission s join s.items i
                where s.id = :id and %s
                order by index(i) asc
                """.formatted(PENDING), Tuple.class).setParameter("id", id).getResultList();
        if (rows.isEmpty()) return Optional.empty();
        Tuple first = rows.getFirst();
        List<StorePickingDetail.Item> items = rows.stream().map(row -> new StorePickingDetail.Item(
                row.get("productId", Integer.class), row.get("acceptedName", String.class),
                row.get("acceptedUnitPrice", Integer.class), row.get("acceptedQuantity", Integer.class),
                row.get("reservedQuantity", Integer.class))).toList();
        return Optional.of(new StorePickingDetail(first.get("id", UUID.class), first.get("buyerId", Integer.class),
                first.get("submittedAt", Instant.class), items));
    }
}
