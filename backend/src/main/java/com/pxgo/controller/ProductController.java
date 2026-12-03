package com.pxgo.controller;

import com.pxgo.dto.ProductList;
import com.pxgo.localdev.LocalDevelopment;
import com.pxgo.service.Products;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.headers.Header;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

import org.springframework.context.annotation.Profile;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 僅本機開發可用的商品查詢，組合目前商品與本次啟動的非認證識別。
 * 買方及 scope 由啟動設定固定，不接受請求切換，不快取啟動識別或現價。
 */
@Tag(name = "商品", description = "僅本機假資料的目前可售商品；不是庫存或供應保證。")
@RestController
@Profile("local-dev")
@RequestMapping(value = "/api/products", produces = "application/json")
public class ProductController {
    private final Products products;
    private final LocalDevelopment.Identity identity;

    /**
     * 固定身分由假資料初始化完成後提供，不代表正式認證。
     *
     * @param products 從資料庫讀目前可售商品的唯讀用例
     * @param identity 本次啟動固定、不持久化的本機身分
     */
    public ProductController(Products products, LocalDevelopment.Identity identity) {
        this.products = products;
        this.identity = identity;
    }

    /**
     * 回傳目前可售商品及這次啟動的非認證 scope；每項帶查詢當下的可用量，缺貨（0）不被過濾。
     * 不提供帳面量或保留量。scope 同次 context 固定、重啟更換；送單可選擇帶回以拒絕舊頁面，省略仍相容。
     *
     * @return 不可快取的本機 context 與目前可售商品
     * @see Products#listSaleable()
     */
    @Operation(summary = "查詢目前可售商品與本機 context", description = """
            名稱、整數新臺幣單價與可用量 availableQuantity 每次從資料庫查詢，依商品 ID 遞增。只列 saleable 商品，
            availableQuantity 為 0 的缺貨商品仍列出；可用量是帳面量減有效保留量，不揭露帳面量或保留量。
            context 的 buyerId 由本機啟動設定固定；scopeToken 不是認證，整次 context 固定、重啟即更換且不持久化。
            POST 購買要求可選帶 Local-Development-Scope 偵測舊頁面；省略仍可送單與跨啟動重播。
            清單與可用量只是瀏覽快照，不是供應保證，送單仍會重新核價與檢查可用量。回應一律 no-store。
            """)
    @ApiResponse(responseCode = "200", description = "目前可售商品，可能為空",
            headers = @Header(name = "Cache-Control", schema = @Schema(type = "string", example = "no-store")),
            content = @Content(schema = @Schema(implementation = ProductList.class)))
    @GetMapping
    public ResponseEntity<ProductList> list() {
        var localContext = new ProductList.Context(identity.buyerId(), identity.scopeToken());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new ProductList(localContext, products.listSaleable()));
    }
}
