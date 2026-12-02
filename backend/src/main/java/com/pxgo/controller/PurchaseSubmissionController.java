package com.pxgo.controller;

import java.net.URI;
import java.util.UUID;
import java.util.regex.Pattern;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.headers.Header;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

import com.pxgo.dto.ApiError;
import com.pxgo.dto.PurchaseReceipt;
import com.pxgo.dto.PurchaseRequest;
import com.pxgo.localdev.LocalDevelopment;
import com.pxgo.service.Purchasing;

import jakarta.validation.Valid;

import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * 僅供本機假資料的 HTTP 入口，使用啟動時固定買方而非請求中的買方識別。
 * 具體 HTTP 契約由此 controller 的 OpenAPI metadata 與 DTO 產生。
 */
@Tag(name = "購買要求", description = "僅本機假資料：買方由啟動設定固定，沒有登入認證。受理會保留庫存，但不保證供應；尚無買方取消、揀貨或解除保留功能。")
@RestController
@Profile("local-dev")
@RequestMapping(value = "/api/purchase-submissions", produces = "application/json")
public class PurchaseSubmissionController {
    private static final Pattern UUID_TEXT = Pattern.compile(
            "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");
    private final Purchasing purchasing;
    private final LocalDevelopment.Identity identity;

    /**
     * 固定身分必須在假資料初始化成功後才能提供；這不是正式認證。
     *
     * @param purchasing 原子受理與查詢用例
     * @param identity 啟動設定的本機開發買方
     */
    public PurchaseSubmissionController(Purchasing purchasing, LocalDevelopment.Identity identity) {
        this.purchasing = purchasing;
        this.identity = identity;
    }

    /**
     * 將 HTTP 請求交給 {@link Purchasing#submit(int, UUID, PurchaseRequest)}，不自行操作庫存。
     * 回應遺失後必須保留原 key／內容，不能推定送單失敗而另建意圖。
     * 可選 scope 僅偵測舊的本機 context，不是認證；重啟更換，省略仍可跨啟動重播。
     * 提供但為空、非完整 UUID 或與本次啟動不同時，在進入用例／交易前拒絕。
     *
     * @param key 完整 UUID 意圖識別
     * @param scope 可選的本次啟動 UUID，null 表示省略，不改變既有送單與重播語意
     * @param request 經結構驗證的原始要求
     * @return 首次或重播的受理快照，不是供應結果
     * @throws ResponseStatusException if the key is not a canonical UUID (400), or the provided scope is invalid or stale (409)
     */
    @Operation(summary = "送出一次購買意圖或重播首次結果", description = """
            每項全量受理或整項排除；部分／全部不受理仍保存並成功回應，不是 HTTP 錯誤。
            同買方＋key＋相同商品／數量／同意價重播首次答案，不重新核價或保留；排列不影響比較。
            網路失敗或提交結果不明時沿用原 key 與原內容；修改內容、在 Swagger 切換範例，或另買一次，都必須使用新的 UUID。
            同 key 異內容的 409 僅為違反契約時的防線，不是正常前端流程。
            目前不自動清理 key／結果；查詢與重播只表示首次受理，不是供應進度。
            可選 Local-Development-Scope 取自 GET /api/products 的 context.scopeToken；它不是認證，重啟即更換且不持久化。
            提供但為空、非法或不是本次啟動的 UUID，先回 409 LOCAL_DEVELOPMENT_CONTEXT_CHANGED，不進入受理或重播。
            省略此 header 維持既有送單與跨啟動重播相容性；scope 不會改變 key 或首次受理內容。
            """)
    @ApiResponse(responseCode = "201", description = "首次保存完成（含全數排除）",
            headers = @Header(name = "Location", description = "本買方的受理紀錄位置", schema = @Schema(type = "string", format = "uri-reference")),
            content = @Content(schema = @Schema(implementation = PurchaseReceipt.class)))
    @ApiResponse(responseCode = "200", description = "重播相同的首次受理結果，不再保留", content = @Content(schema = @Schema(implementation = PurchaseReceipt.class)))
    @ApiResponse(responseCode = "400", description = "INVALID_REQUEST：JSON、欄位、UUID 或商品重複無效", content = @Content(schema = @Schema(implementation = ApiError.class)))
    @ApiResponse(responseCode = "403", description = "BUYER_INELIGIBLE：買方不能建立新意圖，仍可重播歷史", content = @Content(schema = @Schema(implementation = ApiError.class)))
    @ApiResponse(responseCode = "409", description = "SUBMISSION_CONTENT_CONFLICT：原 key 已綁定其他內容；LOCAL_DEVELOPMENT_CONTEXT_CHANGED：提供的 scope 為空、非法或不屬於本次啟動。均不做任何變更。", content = @Content(schema = @Schema(implementation = ApiError.class)))
    @ApiResponse(responseCode = "503", description = "PURCHASING_TEMPORARILY_UNAVAILABLE：暫時技術失敗，以原 key／內容確認結果", content = @Content(schema = @Schema(implementation = ApiError.class)))
    @ApiResponse(responseCode = "500", description = "PURCHASING_FAILED：未預期技術失敗，以原 key／內容確認結果", content = @Content(schema = @Schema(implementation = ApiError.class)))
    @ApiResponse(responseCode = "415", description = "Spring 處理不支援的媒體類型，不保證 ApiError 形狀", content = @Content)
    @PostMapping(consumes = "application/json")
    public ResponseEntity<PurchaseReceipt> submit(
            @Parameter(description = "呼叫端產生的完整 UUID；相同意圖重試沿用，想再買一次才換新 UUID。",
                    example = "413123e6-0f2c-4ebe-9cd7-fca07bea43bb",
                    schema = @Schema(type = "string", format = "uuid", pattern = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"))
            @RequestHeader("Idempotency-Key") String key,
            @Parameter(description = "可選本機 context UUID，取自 GET /api/products；不是認證。同次啟動固定、重啟更換；省略仍可跨啟動重播。提供但為空、非法或不同時回 409。",
                    schema = @Schema(type = "string", format = "uuid", pattern = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"))
            @RequestHeader(value = "Local-Development-Scope", required = false) String scope,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(required = true, content = @Content(
                    examples = {
                            @ExampleObject(name = "ordinaryPurchase", summary = "一般購買",
                                    description = "初始假資料下 101 與 102 都完整受理。這是一次新的購買意圖：從其他範例切換過來、或內容與先前送出的不同時，"
                                            + "Idempotency-Key 必須改用新的 UUID；沿用舊 key 配不同內容會得 409 SUBMISSION_CONTENT_CONFLICT。",
                                    value = """
                                            {"items":[{"productId":101,"quantity":2,"agreedUnitPrice":80},
                                                      {"productId":102,"quantity":1,"agreedUnitPrice":60}]}
                                            """),
                            @ExampleObject(name = "mixedValidation", summary = "逐項混合驗證",
                                    description = "初始假資料下依序得到：101 受理；102 要 3 件超過可用量，INSUFFICIENT_STOCK；"
                                            + "103 不可售，NOT_SALEABLE；104 現價 90 與同意價 85 不同，PRICE_CHANGED；"
                                            + "999 不存在，PRODUCT_NOT_FOUND。實際結果仍依當時資料而定。這也是一次新的購買意圖，"
                                            + "切換範例或改內容時 Idempotency-Key 必須改用新的 UUID。",
                                    value = """
                                            {"items":[{"productId":101,"quantity":2,"agreedUnitPrice":80},
                                                      {"productId":102,"quantity":3,"agreedUnitPrice":60},
                                                      {"productId":103,"quantity":1,"agreedUnitPrice":45},
                                                      {"productId":104,"quantity":1,"agreedUnitPrice":85},
                                                      {"productId":999,"quantity":1,"agreedUnitPrice":1}]}
                                            """)
                    }))
            @Valid @RequestBody PurchaseRequest request) {
        requireCurrentScope(scope);
        Purchasing.Submission result = purchasing.submit(identity.buyerId(), uuid(key), request);
        ResponseEntity.BodyBuilder response = result.created()
                ? ResponseEntity.created(URI.create("/api/purchase-submissions/" + result.receipt().id()))
                : ResponseEntity.ok();
        return response.cacheControl(CacheControl.noStore()).body(result.receipt());
    }

    /**
     * 查詢固定買方自己的首次答案；不把歷史快照當成目前供應進度。
     *
     * @param id 完整的紀錄 UUID
     * @return 買方擁有的不可變答案
     * @throws ResponseStatusException if the ID is not a canonical UUID
     * @see Purchasing#get(int, UUID)
     */
    @Operation(summary = "查詢自己的首次受理結果", description = "使用啟動時固定買方。不存在與其他買方的紀錄一律 404；停用不影響自己的歷史查詢。這不是目前供應進度。")
    @ApiResponse(responseCode = "200", description = "不可變的首次受理結果", content = @Content(schema = @Schema(implementation = PurchaseReceipt.class)))
    @ApiResponse(responseCode = "400", description = "INVALID_REQUEST：紀錄識別不是完整 UUID", content = @Content(schema = @Schema(implementation = ApiError.class)))
    @ApiResponse(responseCode = "404", description = "SUBMISSION_NOT_FOUND：查無屬於本買方的紀錄", content = @Content(schema = @Schema(implementation = ApiError.class)))
    @ApiResponse(responseCode = "503", description = "PURCHASING_TEMPORARILY_UNAVAILABLE：稍後再查詢", content = @Content(schema = @Schema(implementation = ApiError.class)))
    @ApiResponse(responseCode = "500", description = "PURCHASING_FAILED：未預期技術失敗", content = @Content(schema = @Schema(implementation = ApiError.class)))
    @GetMapping("/{id}")
    public ResponseEntity<PurchaseReceipt> get(
            @Parameter(description = "首次送單回應中的紀錄 UUID", schema = @Schema(type = "string", format = "uuid"))
            @PathVariable String id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(purchasing.get(identity.buyerId(), uuid(id)));
    }

    /**
     * 在進入購買用例前拒絕過期的可選本機 scope；null 保留無 header 的舊行為。
     * 只比較完整 UUID 的值，不把字母大小寫視為不同 context。
     *
     * @param scope 可省略但不可為空的本機 context UUID
     * @throws ResponseStatusException if the supplied scope is invalid or belongs to another context
     */
    private void requireCurrentScope(String scope) {
        if (scope != null && (!UUID_TEXT.matcher(scope).matches()
                || !identity.scopeToken().equals(UUID.fromString(scope)))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "LOCAL_DEVELOPMENT_CONTEXT_CHANGED");
        }
    }

    private UUID uuid(String text) {
        if (!UUID_TEXT.matcher(text).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A canonical UUID is required");
        }
        return UUID.fromString(text);
    }
}
