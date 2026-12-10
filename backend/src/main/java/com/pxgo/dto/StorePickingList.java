package com.pxgo.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 門市的唯讀待揀要求分頁，不是訂單或認領結果。
 *
 * @param items 依首次保存時間及要求 ID 遞增的本頁要求
 * @param page 從零開始的頁碼
 * @param size 每頁上限，介於 1 與 100
 * @param hasNext 查詢時是否還有下一頁；不是固定快照或嚴格 FIFO 保證
 */
@Schema(description = "僅本機合成資料、所有測試買方的唯讀待揀視圖；不是登入授權、供應確認或認領。")
public record StorePickingList(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<Item> items,
        @Schema(minimum = "0", requiredMode = Schema.RequiredMode.REQUIRED) int page,
        @Schema(minimum = "1", maximum = "100", requiredMode = Schema.RequiredMode.REQUIRED) int size,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean hasNext) {

    /**
     * 保存本頁不可變集合。
     *
     * @param items 本頁要求，不能為 null
     * @param page 頁碼
     * @param size 每頁上限
     * @param hasNext 是否還有下一頁
     */
    public StorePickingList {
        items = List.copyOf(items);
    }

    /**
     * 一個至少仍有一項有效保留的購買要求。
     *
     * @param id 原購買要求識別，不是意圖 key
     * @param buyerId 保存此要求的測試買方
     * @param submittedAt 首次保存時間，不是待揀更新時間
     * @param pendingItemCount 仍受理且有有效保留的商品種類數，不是件數總和
     */
    @Schema(name = "StorePickingListItem", description = "按購買要求分組的待揀摘要，不包含意圖 key 或開發 scope。")
    public record Item(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) UUID id,
            @Schema(minimum = "1", requiredMode = Schema.RequiredMode.REQUIRED) int buyerId,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) Instant submittedAt,
            @Schema(minimum = "1", maximum = "100", requiredMode = Schema.RequiredMode.REQUIRED) long pendingItemCount) {
    }
}
