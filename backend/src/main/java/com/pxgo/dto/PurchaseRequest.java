package com.pxgo.dto;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/**
 * 一次購買意圖的原始要求；同一意圖的內容不應在重試時改變。
 * 結構限制由 Bean Validation 檢查，商品識別不可重複由送單用例檢查。
 *
 * @param items 依買方原始排列的 1～100 項要求，不得為 null
 * @see com.pxgo.service.Purchasing#submit(int, java.util.UUID, PurchaseRequest)
 */
@Schema(description = "固定購買意圖。商品不得重複；JSON 屬性及項目順序不影響重播比較。不接受未知欄位、數字字串或小數 token。",
        additionalProperties = Schema.AdditionalPropertiesValue.FALSE)
public record PurchaseRequest(
        @Schema(description = "1～100 個不同商品，依原始排列回傳結果；不默默合併重複商品。")
        @NotNull @Size(min = 1, max = 100) List<@NotNull @Valid Item> items) {

    /**
     * 複製集合，避免呼叫者在核對／保留期間變更同一意圖。
     * 無效的 null 仍交給 Bean Validation 回報，不在資料建構時隱藏成空集合。
     *
     * @param items 原始要求，可暫為 null 以便結構驗證回報
     */
    public PurchaseRequest {
        if (items != null) {
            items = Collections.unmodifiableList(new ArrayList<>(items));
        }
    }

    /**
     * 買方指定的完整數量與同意單價，不表示後端已核價或保證供應。
     *
     * @param productId 正整數商品識別
     * @param quantity 正整數件數；不足時整項排除，不縮量
     * @param agreedUnitPrice 買方同意的正整數新臺幣單價
     */
    @Schema(name = "PurchaseRequestItem", additionalProperties = Schema.AdditionalPropertiesValue.FALSE)
    public record Item(
            @Schema(description = "商品識別", minimum = "1", maximum = "2147483647", example = "101")
            @NotNull @Positive Integer productId,
            @Schema(description = "整數件數；不足整項排除，不縮量。", minimum = "1", maximum = "2147483647", example = "2")
            @NotNull @Positive Integer quantity,
            @Schema(description = "同意的整數新臺幣單價；不接受 80.0 或字串。", minimum = "1", maximum = "2147483647", example = "80")
            @NotNull @Positive Integer agreedUnitPrice) {
    }
}
