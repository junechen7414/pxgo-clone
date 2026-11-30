package com.pxgo.entity;

import com.pxgo.dto.PurchaseReceipt;
import com.pxgo.dto.PurchaseRequest;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/**
 * 原要求、首次結果與這一項目前的有效保留。
 * acceptedQuantity 是歷史事實，reservedQuantity 是操作狀態，兩者不可混為供應結果。
 */
@Embeddable
public class SubmissionItem {
    @Column(name = "product_id", nullable = false)
    private int productId;
    @Column(name = "requested_quantity", nullable = false)
    private int requestedQuantity;
    @Column(name = "agreed_unit_price", nullable = false)
    private int agreedUnitPrice;
    @Column(name = "accepted_quantity", nullable = false)
    private int acceptedQuantity;
    @Column(name = "reserved_quantity", nullable = false)
    private int reservedQuantity;
    @Enumerated(EnumType.STRING)
    @Column(length = 40)
    private PurchaseReceipt.Reason reason;
    @Column(name = "accepted_name", length = 200)
    private String acceptedName;
    @Column(name = "accepted_unit_price")
    private Integer acceptedUnitPrice;
    @Column(name = "observed_unit_price")
    private Integer observedUnitPrice;

    /** 僅供 JPA 載入。 */
    protected SubmissionItem() {
    }

    private SubmissionItem(PurchaseRequest.Item item) {
        productId = item.productId();
        requestedQuantity = item.quantity();
        agreedUnitPrice = item.agreedUnitPrice();
    }

    /**
     * 以鎖內核對通過的商品資料建立全量受理快照。
     *
     * @param item 原始要求
     * @param product 同交易內已保留且價格相符的商品
     * @return 固定名稱／單價及完整受理／保留件數
     */
    public static SubmissionItem accepted(PurchaseRequest.Item item, ProductStock product) {
        var result = new SubmissionItem(item);
        result.acceptedQuantity = item.quantity();
        result.reservedQuantity = item.quantity();
        result.acceptedName = product.name();
        result.acceptedUnitPrice = product.unitPrice();
        return result;
    }

    /**
     * 保留未受理項的原始要求與第一次判斷，不為它建立保留。
     *
     * @param item 原始要求
     * @param reason 本次第一個適用的不受理原因
     * @param observedPrice 異價時的當次新價；其他原因為 null
     * @return 零受理、零保留的結果
     */
    public static SubmissionItem excluded(PurchaseRequest.Item item, PurchaseReceipt.Reason reason, Integer observedPrice) {
        var result = new SubmissionItem(item);
        result.reason = reason;
        result.observedUnitPrice = observedPrice;
        return result;
    }

    /**
     * 讀取買方原先指定的商品，不要求目前商品仍存在。
     * @return 原請求商品識別
     */
    public int productId() {
        return productId;
    }

    /**
     * 比較同商品的意圖內容，不讀目前商品資訊。
     *
     * @param item 已按相同 productId 找到的要求；不存在時可為 null
     * @return 數量與同意價皆相同
     */
    public boolean matches(PurchaseRequest.Item item) {
        return item != null && requestedQuantity == item.quantity() && agreedUnitPrice == item.agreedUnitPrice();
    }

    /**
     * 產生不可變的首次答案，刻意不暴露可變的有效保留量。
     *
     * @return 逐項歷史受理結果
     */
    public PurchaseReceipt.Item receipt() {
        return new PurchaseReceipt.Item(productId, requestedQuantity, agreedUnitPrice, acceptedQuantity,
                reason, acceptedName, acceptedUnitPrice, observedUnitPrice);
    }
}
