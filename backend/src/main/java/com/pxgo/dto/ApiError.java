package com.pxgo.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * 送單操作、待揀查詢與可選本機 context 檢查中可供程式辨識的失敗，不包裝正常逐項不受理結果。
 * 顯示文字可以修改，呼叫者應依穩定的 code 判斷，不解析 message。
 *
 * @param code 此用例已約定的穩定錯誤識別
 * @param message 安全的顯示文字，不包含 SQL、路徑或原始例外內容
 * @param errors 可定位的欄位問題；沒有額外資訊時為 null
 */
@Schema(description = "送單／待揀查詢已約定的輸入或查無結果／可選本機 context 錯誤 JSON；不是所有 Spring 技術失敗的通用格式，405／406／415 等不保證此形狀。")
public record ApiError(
        @Schema(description = "程式依此判斷，不解析 message", requiredMode = Schema.RequiredMode.REQUIRED,
                allowableValues = {"INVALID_REQUEST", "BUYER_INELIGIBLE", "SUBMISSION_NOT_FOUND", "SUBMISSION_CONTENT_CONFLICT",
                        "LOCAL_DEVELOPMENT_CONTEXT_CHANGED", "PURCHASING_TEMPORARILY_UNAVAILABLE", "PURCHASING_FAILED",
                        "PICKING_REQUEST_NOT_FOUND"}) String code,
        @Schema(description = "安全顯示文字，可能調整", requiredMode = Schema.RequiredMode.REQUIRED) String message,
        @Schema(description = "可定位的欄位錯誤，沒有時為 null", nullable = true) List<FieldError> errors) {

    /**
     * 可供畫面定位的輸入問題；不保存或回傳原始拒絕值。
     *
     * @param field 輸入路徑，例如 items[0].quantity
     * @param code 穩定欄位錯誤識別
     * @param message 安全的顯示文字
     */
    @Schema(name = "InputFieldError")
    public record FieldError(
            @Schema(description = "輸入路徑，不包含 rejected value", requiredMode = Schema.RequiredMode.REQUIRED) String field,
            @Schema(allowableValues = {"REQUIRED", "POSITIVE_INTEGER_REQUIRED", "ITEM_COUNT_OUT_OF_RANGE", "DUPLICATE_PRODUCT", "INVALID_VALUE"},
                    requiredMode = Schema.RequiredMode.REQUIRED) String code,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String message) {
    }
}
