package com.pxgo.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 首次受理的不可變答案，不是發票或最後供應結果。
 * 重播只讀此快照，不套用現價或目前有效保留量。
 *
 * @param id 後端產生的紀錄識別
 * @param submittedAt 首次受理時間，重播不更新
 * @param items 首次要求排列的逐項答案，不得為 null
 * @see com.pxgo.service.Purchasing#get(int, UUID)
 */
@Schema(description = "不可變的首次受理紀錄，不是供應保證或目前處理進度。所有項目被排除仍保存；重播不重算或重新保留。")
public record PurchaseReceipt(
        @Schema(description = "後端產生的紀錄 UUID", requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
        @Schema(description = "首次保存時間，重播不變", requiredMode = Schema.RequiredMode.REQUIRED) Instant submittedAt,
        @Schema(description = "原始排列的逐項結果", requiredMode = Schema.RequiredMode.REQUIRED) List<Item> items) {

    /**
     * 保存不可變的逐項答案集合。
     *
     * @param id 紀錄識別
     * @param submittedAt 首次受理時間
     * @param items 非 null 的逐項答案
     */
    public PurchaseReceipt {
        items = List.copyOf(items);
    }

    /** 正常的逐項不受理原因；不是系統故障或交易 rollback。 */
    public enum Reason {
        /** 商品不存在，仍保留買方原始要求。 */
        PRODUCT_NOT_FOUND,
        /** 商品不接受新的購買要求。 */
        NOT_SALEABLE,
        /** 權威單價與買方同意價不同。 */
        PRICE_CHANGED,
        /** 可用帳面量不足完整要求量。 */
        INSUFFICIENT_STOCK
    }

    /**
     * 一個商品的固定受理結果；受理量只能是要求全量或零。
     *
     * @param productId 原商品識別，即使商品不存在也保留
     * @param quantity 原要求件數
     * @param agreedUnitPrice 原同意單價
     * @param acceptedQuantity 全量受理件數，排除時為零
     * @param reason 排除原因，受理時為 null
     * @param acceptedName 當次受理名稱，排除時為 null
     * @param acceptedUnitPrice 當次固定單價，排除時為 null
     * @param observedUnitPrice 首次核對的新單價，只有異價時有值，其餘為 null
     */
    @Schema(name = "PurchaseReceiptItem", description = "受理量是要求全量或零。正常排除依序判斷：商品不存在、不可售、異價、可用量不足；只記第一個原因。")
    public record Item(
            @Schema(minimum = "1", maximum = "2147483647", requiredMode = Schema.RequiredMode.REQUIRED) int productId,
            @Schema(description = "原要求件數", minimum = "1", maximum = "2147483647", requiredMode = Schema.RequiredMode.REQUIRED) int quantity,
            @Schema(description = "原同意單價 TWD", minimum = "1", maximum = "2147483647", requiredMode = Schema.RequiredMode.REQUIRED) int agreedUnitPrice,
            @Schema(description = "受理為原 quantity，排除為 0", minimum = "0", maximum = "2147483647", requiredMode = Schema.RequiredMode.REQUIRED) int acceptedQuantity,
            @Schema(description = "排除原因，受理時為 null", nullable = true) Reason reason,
            @Schema(description = "受理當時名稱，排除為 null", types = {"string", "null"}) String acceptedName,
            @Schema(description = "固定的受理單價 TWD，排除為 null", types = {"integer", "null"}, format = "int32", minimum = "1", maximum = "2147483647") Integer acceptedUnitPrice,
            @Schema(description = "僅 PRICE_CHANGED 時的首次新價 TWD，其他為 null", types = {"integer", "null"}, format = "int32", minimum = "1", maximum = "2147483647") Integer observedUnitPrice) {
    }
}
