package com.pxgo.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Size;

/**
 * 目前仍有有效保留的受理項目，不取代買方不可變的首次 receipt。
 *
 * @param id 原購買要求識別
 * @param buyerId 原測試買方
 * @param submittedAt 首次保存時間
 * @param items 仍待處理的行，按原要求順序，不含首次排除或已無有效保留的行
 */
@Schema(description = "唯讀待揀明細；名稱與單價為受理快照，保留量為目前值。不是供應保證或完整歷史。")
public record StorePickingDetail(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
        @Schema(minimum = "1", requiredMode = Schema.RequiredMode.REQUIRED) int buyerId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) Instant submittedAt,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) @Size(min = 1, max = 100) List<Item> items) {

    /**
     * 保存不可變的查詢結果，不回查目前商品。
     *
     * @param id 要求識別
     * @param buyerId 原買方
     * @param submittedAt 首次保存時間
     * @param items 本次仍待揀的行
     */
    public StorePickingDetail {
        items = List.copyOf(items);
    }

    /**
     * 同一行的歷史受理與目前有效保留，不把解除保留當作供應完成。
     *
     * @param productId 原商品識別
     * @param acceptedName 固定的受理名稱，停售或改名後仍保留
     * @param acceptedUnitPrice 固定受理單價，整數新臺幣
     * @param acceptedQuantity 首次全量受理件數
     * @param reservedQuantity 目前仍有效保留件數，正整數且不超過受理件數
     */
    @Schema(name = "StorePickingDetailItem", description = "只列已受理且仍有有效保留的商品；不使用目前可售條件過濾。")
    public record Item(
            @Schema(minimum = "1", requiredMode = Schema.RequiredMode.REQUIRED) int productId,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String acceptedName,
            @Schema(minimum = "1", requiredMode = Schema.RequiredMode.REQUIRED) int acceptedUnitPrice,
            @Schema(minimum = "1", requiredMode = Schema.RequiredMode.REQUIRED) int acceptedQuantity,
            @Schema(minimum = "1", requiredMode = Schema.RequiredMode.REQUIRED) int reservedQuantity) {
    }
}
