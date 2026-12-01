package com.pxgo.dto;

import java.util.List;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 目前可售商品與提供本次清單的本機開發 context，不是庫存或供應保證。
 * 商品名稱與單價每次查詢都讀資料庫，不使用初始化假資料作為回應。
 *
 * @param context 啟動時固定的本機買方與非認證 scope
 * @param items 依商品 ID 遞增的可售商品，缺貨仍列出，不得為 null
 */
@Schema(description = "目前可售商品，包含缺貨項目但不揭露庫存；名稱與單價以每次資料庫查詢為準。")
public record ProductList(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) Context context,
        @Schema(description = "依商品 ID 遞增，僅可售商品；可能為空", requiredMode = Schema.RequiredMode.REQUIRED) List<Item> items) {

    /**
     * 保存本次唯讀查詢的商品集合，不讓呼叫者改變回應內容。
     *
     * @param context 本次啟動的固定本機身分
     * @param items 非 null 的可售商品清單
     */
    public ProductList {
        items = List.copyOf(items);
    }

    /**
     * 本機開發啟動識別，不是登入、授權或持久化的買方憑證。
     * scopeToken 在同一次 context 啟動內不變，重啟即更換且不寫資料庫。
     * 送單可選擇帶上此 token 偵測舊頁面；省略不影響既有送單或跨啟動重播。
     *
     * @param buyerId 啟動設定固定的正整數本機買方
     * @param scopeToken 僅識別這次 context 的 UUID，不是認證 token
     */
    @Schema(name = "ProductListContext", description = "僅本機開發：不是認證。scopeToken 同次 context 固定，重啟更換且不持久化；送單可選帶 Local-Development-Scope 偵測舊頁面，省略仍相容。")
    public record Context(
            @Schema(minimum = "1", maximum = "2147483647", requiredMode = Schema.RequiredMode.REQUIRED) int buyerId,
            @Schema(description = "本次 context 的非認證 UUID；重啟即更換", requiredMode = Schema.RequiredMode.REQUIRED) UUID scopeToken) {
    }

    /**
     * 目前可售商品的唯讀投影，不包含帳面量、保留量或可用量。
     *
     * @param productId 正整數商品識別
     * @param name 目前商品名稱
     * @param unitPrice 目前整數新臺幣單價，送單仍會重新核價
     */
    @Schema(name = "ProductListItem", description = "可售商品的目前名稱與單價，不表示供應保證，也不回傳任何庫存欄位。")
    public record Item(
            @Schema(minimum = "1", maximum = "2147483647", requiredMode = Schema.RequiredMode.REQUIRED) int productId,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String name,
            @Schema(description = "目前整數新臺幣單價", minimum = "1", maximum = "2147483647", requiredMode = Schema.RequiredMode.REQUIRED) int unitPrice) {
    }
}
