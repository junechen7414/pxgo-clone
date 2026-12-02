package com.pxgo.service;

import java.util.List;

import com.pxgo.dto.ProductList;

import jakarta.persistence.EntityManager;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 唯讀查詢目前可售商品，不取得庫存寫鎖，也不保留或承諾供應。
 * 直接投影名稱與單價，不將庫存 entity 或初始化假資料當成公開資料。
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
     * 從資料庫讀取目前可售商品，依 ID 遞增；即使沒有可用帳面量仍列出。
     * 每次呼叫重新查詢，不更新資料、不取得寫鎖、不輸出任何庫存欄位。
     * 清單單價只供買方選擇同意價，送單時仍由 {@link Purchasing} 重新核價。
     *
     * @return 依 ID 遞增的目前可售商品投影，沒有可售商品時為空集合
     */
    @Transactional(readOnly = true)
    public List<ProductList.Item> listSaleable() {
        return entityManager.createQuery("""
                select new com.pxgo.dto.ProductList$Item(p.id, p.name, p.unitPrice)
                from ProductStock p where p.saleable = true order by p.id asc
                """, ProductList.Item.class).getResultList();
    }
}
