package com.pxgo.controller;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

import com.pxgo.dto.ApiError;
import com.pxgo.dto.StorePickingDetail;
import com.pxgo.dto.StorePickingList;
import com.pxgo.service.StorePicking;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.headers.Header;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 僅本機合成資料的門市唯讀查詢，不接受客戶端自稱角色，也不提供任何庫存／供應寫入。
 * 讀全部測試買方的有效保留，不代表正式門市認證或買方資源授權。
 */
@Tag(name = "門市待揀", description = "僅 local-dev：所有測試買方的唯讀視圖，沒有正式認證。不得公開部署或使用真實資料。")
@RestController
@Profile("local-dev")
@RequestMapping(value = "/api/store/picking-requests", produces = "application/json")
public class StorePickingController {
    private static final Pattern UUID_TEXT = Pattern.compile("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}");
    private static final Pattern UNSIGNED_INTEGER = Pattern.compile("[0-9]+");
    private final StorePicking picking;

    /**
     * 組合本機門市的唯讀查詢，不注入買方身分作為篩選條件。
     *
     * @param picking 唯讀待揀查詢，不使用固定買方篩選
     */
    public StorePickingController(StorePicking picking) {
        this.picking = picking;
    }

    /**
     * 查目前仍有有效保留的要求分頁，不快取、不認領、不改任何業務資料。
     *
     * @param page 零起算頁碼文字；省略為 0，非數字／負數／超界為 400
     * @param size 每頁上限文字；省略為 20，範圍 1 至 100
     * @return 本頁要求或明確輸入錯誤；查無資料是 200 空清單
     */
    @Operation(summary = "查詢門市待揀要求", description = """
            僅本機合成 DB，讀所有測試買方，不是登入、角色切換或固定買方篩選。
            只列 acceptedQuantity > 0 且 reservedQuantity > 0 的要求，按 submittedAt／id 遞增分頁；
            pendingItemCount 是商品種類數，不是件數。每次 GET 是當時快照，不是認領或嚴格 FIFO 保證。
            page*size 必須不超過 2147483647；size+1 查詢決定 hasNext，超出最後頁回 200 空 items。
            不回意圖 key／開發 scope，不改首次受理答案或保留量。回應 no-store。
            """)
    @ApiResponse(responseCode = "200", description = "待揀要求分頁，可為空",
            headers = @Header(name = "Cache-Control", schema = @Schema(type = "string", example = "no-store")),
            content = @Content(schema = @Schema(implementation = StorePickingList.class)))
    @ApiResponse(responseCode = "400", description = "INVALID_REQUEST：page／size 非法或 offset 超界",
            content = @Content(schema = @Schema(implementation = ApiError.class)))
    @ApiResponse(responseCode = "500", description = "技術讀取失敗，Spring 處理，不保證 ApiError 形狀", content = @Content)
    @GetMapping
    public ResponseEntity<?> list(
            @Parameter(description = "零起算頁碼", schema = @Schema(type = "integer", minimum = "0", maximum = "2147483647", defaultValue = "0"))
            @RequestParam(required = false) String page,
            @Parameter(description = "每頁筆數上限", schema = @Schema(type = "integer", minimum = "1", maximum = "100", defaultValue = "20"))
            @RequestParam(required = false) String size) {
        Integer pageNumber = unsigned(page, 0);
        Integer pageSize = unsigned(size, 20);
        List<ApiError.FieldError> errors = paginationErrors(pageNumber, pageSize);
        if (!errors.isEmpty()) {
            return ResponseEntity.badRequest().cacheControl(CacheControl.noStore()).body(new ApiError("INVALID_REQUEST",
                    "Check page and size: page starts at 0, size is 1 to 100, and the offset must fit an integer.", errors));
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(picking.list(pageNumber, pageSize));
    }

    /**
     * 讀目前待揀明細，使用受理時的名稱／單價，不套目前販售狀態。
     *
     * @param id 原要求的完整 UUID
     * @return 明細；非法識別為 400，沒有仍待揀項目為 404，不代表原購買紀錄已刪除
     */
    @Operation(summary = "查詢門市待揀明細", description = """
            只讀仍有效保留的受理項目，按原行順序；名稱與單價來自送單快照，商品改名／改價／下架或買方停用都不隱藏既有保留。
            acceptedQuantity 是首次受理量，reservedQuantity 是目前有效保留量；不是現場備齊或供應確認。
            不存在、全排除或已無有效保留一律 404 PICKING_REQUEST_NOT_FOUND，不能推論原要求被刪除／取消。
            本機所有測試買方可見，沒有正式認證；回應 no-store。
            """)
    @ApiResponse(responseCode = "200", description = "目前待揀明細",
            headers = @Header(name = "Cache-Control", schema = @Schema(type = "string", example = "no-store")),
            content = @Content(schema = @Schema(implementation = StorePickingDetail.class)))
    @ApiResponse(responseCode = "400", description = "INVALID_REQUEST：不是完整 UUID", content = @Content(schema = @Schema(implementation = ApiError.class)))
    @ApiResponse(responseCode = "404", description = "PICKING_REQUEST_NOT_FOUND：目前沒有此待揀要求，不代表紀錄被刪除", content = @Content(schema = @Schema(implementation = ApiError.class)))
    @ApiResponse(responseCode = "500", description = "技術讀取失敗，Spring 處理，不保證 ApiError 形狀", content = @Content)
    @GetMapping("/{id}")
    public ResponseEntity<?> detail(@Parameter(schema = @Schema(type = "string", format = "uuid")) @PathVariable String id) {
        if (!UUID_TEXT.matcher(id).matches()) {
            return ResponseEntity.badRequest().cacheControl(CacheControl.noStore())
                    .body(new ApiError("INVALID_REQUEST", "A canonical UUID is required.", null));
        }
        return picking.detail(UUID.fromString(id))
                .<ResponseEntity<?>>map(value -> ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND).cacheControl(CacheControl.noStore())
                        .body(new ApiError("PICKING_REQUEST_NOT_FOUND", "No pending picking request was found.", null)));
    }

    private List<ApiError.FieldError> paginationErrors(Integer page, Integer size) {
        List<ApiError.FieldError> errors = new ArrayList<>();
        if (page == null) {
            errors.add(new ApiError.FieldError("page", "INVALID_VALUE", "Page must be an integer from 0 to 2147483647."));
        }
        if (size == null || size < 1 || size > 100) {
            errors.add(new ApiError.FieldError("size", "INVALID_VALUE", "Size must be an integer from 1 to 100."));
        }
        if (errors.isEmpty() && (long) page * size > Integer.MAX_VALUE) {
            errors.add(new ApiError.FieldError("page", "INVALID_VALUE", "The page and size offset exceeds 2147483647."));
            errors.add(new ApiError.FieldError("size", "INVALID_VALUE", "The page and size offset exceeds 2147483647."));
        }
        return errors;
    }

    private Integer unsigned(String value, int fallback) {
        if (value == null) return fallback;
        if (!UNSIGNED_INTEGER.matcher(value).matches()) return null;
        try { return Integer.valueOf(value); }
        catch (NumberFormatException failure) { return null; }
    }
}
