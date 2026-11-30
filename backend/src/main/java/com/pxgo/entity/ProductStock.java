package com.pxgo.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 商品的目前販售資訊與單一帳面庫存池。
 * 帳面量包含有效保留；更新前必須持有該列寫鎖，不能據此保證實際供應。
 */
@Entity
@Table(name = "product_stock")
public class ProductStock {
    @Id
    private Integer id;
    @Column(nullable = false, length = 200)
    private String name;
    private boolean saleable;
    @Column(name = "unit_price", nullable = false)
    private int unitPrice;
    @Column(name = "book_quantity", nullable = false)
    private int bookQuantity;
    @Column(name = "reserved_quantity", nullable = false)
    private int reservedQuantity;

    /** 僅供 JPA 載入。 */
    protected ProductStock() {
    }

    /**
     * 讀取目前商品名稱，不改動歷史受理快照。
     * @return 目前名稱
     */
    public String name() {
        return name;
    }

    /**
     * 判斷是否接受新要求，不影響既有受理與保留。
     * @return 目前可售旗標
     */
    public boolean isSaleable() {
        return saleable;
    }

    /**
     * 讀取目前權威單價，不代表歷史受理的固定價。
     * @return 整數新臺幣單價
     */
    public int unitPrice() {
        return unitPrice;
    }

    /**
     * 計算可給新要求保留的帳面量，不保證現場實有量。
     * @return 帳面量減有效保留量
     */
    public int available() {
        return bookQuantity - reservedQuantity;
    }

    /**
     * 在已持有寫鎖的短交易中增加完整保留；不減帳面量、不表示已售出。
     * 先由用例將正常不足轉成逐項結果，此檢查只防止錯誤呼叫破壞不變量。
     *
     * @param quantity 不超過可用量的正整數件數
     * @throws IllegalArgumentException if the quantity is non-positive or exceeds availability
     */
    public void reserve(int quantity) {
        if (quantity <= 0 || quantity > available()) {
            throw new IllegalArgumentException("Reservation must fit the available quantity");
        }
        reservedQuantity += quantity;
    }
}
