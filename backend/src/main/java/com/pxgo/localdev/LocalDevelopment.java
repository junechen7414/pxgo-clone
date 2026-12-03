package com.pxgo.localdev;

import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * 只在 local-dev 啟動的固定身分設定，不是登入或正式授權。
 * 每次 context 啟動都檢查資料安裝狀態，不代表每次重灌或補貨。
 */
@Configuration(proxyBeanMethods = false)
@Profile("local-dev")
public class LocalDevelopment {
    /** 由 Spring 建立 profile 設定；此時尚未安裝合成資料。 */
    public LocalDevelopment() {
    }

    /**
     * 啟動設定的合成買方；請求不得自行切換，不能代替正式認證。
     * scopeToken 僅識別本次 context，整次啟動固定、重啟更換且不持久化。
     * 呼叫端可選擇在送單時帶上 token 偵測舊頁面；不是授權，省略仍能送單與跨啟動重播。
     *
     * @param buyerId 已確認存在的正整數測試買方識別
     * @param scopeToken 本次 context 的非認證 UUID，不寫資料庫
     */
    public record Identity(int buyerId, UUID scopeToken) {
    }

    /**
     * 準備假資料後才提供 controller 所需的固定身分。
     * {@link DependsOnDatabaseInitialization} 只指定 bean 建立順序：先完成 Flyway
     * 等資料庫初始化，再進行本機資料檢查，不會自行執行 SQL 或按 HTTP 請求觸發。
     * <p>準備完成後記錄一行 INFO，固定前綴 {@code "H2 Console JDBC URL: "}，其後到行尾就是 URL：指向
     * {@link LocalDevelopmentGuard 守門檢查}已確認、本次實際使用的同一個檔案，並加上 {@code IFEXISTS=TRUE}，
     * 路徑打錯時不會建立空資料庫。該行只出現在日誌，不進入任何 HTTP 回應、OpenAPI 或資料庫；
     * 不含帳號與密碼（帳號 {@code sa}、密碼留空）。路徑含空白時 URL 也含空白，請取到行尾。
     *
     * @param fixtures 與安裝 marker 共用短交易的一次性資料安裝器
     * @param buyerId 啟動設定的固定買方，不接受 HTTP 選擇
     * @param databaseUrl 守門檢查後固定的 {@code spring.datasource.url}，可能是本次新選的執行檔或明確指定的檔案
     * @return 僅適用本機假資料的身分，含這次啟動新產生、不持久化的 scope UUID
     * @throws IllegalStateException if fixture installation or buyer validation fails
     */
    @Bean
    @DependsOnDatabaseInitialization
    Identity localDevelopmentIdentity(LocalFixtureInstaller fixtures,
            @Value("${pxgo.local-dev.buyer-id}") int buyerId,
            @Value("${spring.datasource.url}") String databaseUrl) {
        fixtures.prepareForBuyer(buyerId);
        Logger log = LoggerFactory.getLogger(LocalDevelopment.class);
        log.warn("LOCAL DEVELOPMENT ONLY: fake data and fixed buyer {} are enabled. No authentication; do not expose or use real data.",
                buyerId);
        log.info("H2 Console JDBC URL: {}", consoleUrl(databaseUrl));
        return new Identity(buyerId, UUID.randomUUID());
    }

    /**
     * 把已通過守門檢查的 {@code jdbc:h2:file:<絕對路徑>;DB_CLOSE_ON_EXIT=FALSE} 轉成可貼到 H2 Console 的 URL。
     * 同一個檔案，加 {@code IFEXISTS=TRUE}，其餘選項不變，不包含密碼。
     *
     * @param acceptedUrl 守門檢查已接受的 file URL；格式不符時守門檢查已先拒絕啟動
     * @return Console 登入用 JDBC URL
     */
    private static String consoleUrl(String acceptedUrl) {
        return acceptedUrl.substring(0, acceptedUrl.indexOf(';')) + ";IFEXISTS=TRUE;DB_CLOSE_ON_EXIT=FALSE";
    }
}
