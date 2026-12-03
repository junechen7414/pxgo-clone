package com.pxgo.service;

import java.util.List;

import com.pxgo.dto.ProductList;

import jakarta.persistence.EntityManager;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 唯讀查詢目前可售商品，不取得庫存寫鎖，也不保留或承諾供應。
 * 直接投影名稱、單價與可用量，不將庫存 entity、帳面量、保留量或初始化假資料當成公開資料。
 */
@Service
public class Products {
    private final EntityManager entityManager;

    /**
     * 使用 Spring 管理的持久化環境，不自行建立連線或額外資料存取層。
     *
     * @param entityManager 參與當前唯讀交易的 EntityManager
     */
    public Products(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    /**
     * 從資料庫讀取目前可售商品，依 ID 遞增；可用量為 0 的商品仍列出。
     * 每次呼叫重新查詢，不更新資料、不取得寫鎖；只輸出可用量（帳面量減保留量），不輸出帳面量或保留量。
     * 可用量由單一查詢在資料庫內計算，與 {@link com.pxgo.entity.ProductStock#available()} 同一算式；
     * 資料表的檢查限制保證保留量不超過帳面量，所以結果必為 0 到 {@link Integer#MAX_VALUE}。
     * 清單單價與可用量只供買方瀏覽與選擇，送單時仍由 {@link Purchasing} 鎖定後重新核價與檢查可用量。
     *
     * @return 依 ID 遞增的目前可售商品投影，沒有可售商品時為空集合
     */
    @Transactional(readOnly = true)
    public List<ProductList.Item> listSaleable() {
        return entityManager.createQuery("""
                select new com.pxgo.dto.ProductList$Item(p.id, p.name, p.unitPrice,
                       p.bookQuantity - p.reservedQuantity)
                from ProductStock p where p.saleable = true order by p.id asc
                """, ProductList.Item.class).getResultList();
    }
}
