package com.pxgo.localdev;

import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.sql.init.dependency.DependsOnDatabaseInitialization;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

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
     * 只為本次 Console 預填原生登入表單；static factory 避免提早建立本設定與資料庫 bean。
     *
     * @param environment 守門檢查完成、datasource URL 已固定的啟動設定
     * @return 本 context 的 Console 設定與暫存檔生命週期
     */
    @Bean
    static LocalH2Console localH2Console(Environment environment) {
        return new LocalH2Console(environment.getRequiredProperty("spring.datasource.url"));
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
     * 路徑打錯時不會建立空資料庫。URL 只供本機日誌與 Console 登入表單，不進入業務 HTTP 回應、OpenAPI 或資料庫；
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
        log.info("H2 Console JDBC URL: {}", LocalH2Console.consoleUrl(databaseUrl));
        return new Identity(buyerId, UUID.randomUUID());
    }

}
