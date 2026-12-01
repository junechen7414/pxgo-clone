package com.pxgo.localdev;

import java.util.UUID;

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
     *
     * @param fixtures 與安裝 marker 共用短交易的一次性資料安裝器
     * @param buyerId 啟動設定的固定買方，不接受 HTTP 選擇
     * @return 僅適用本機假資料的身分，含這次啟動新產生、不持久化的 scope UUID
     * @throws IllegalStateException if fixture installation or buyer validation fails
     */
    @Bean
    @DependsOnDatabaseInitialization
    Identity localDevelopmentIdentity(LocalFixtureInstaller fixtures,
            @Value("${pxgo.local-dev.buyer-id}") int buyerId) {
        fixtures.prepareForBuyer(buyerId);
        LoggerFactory.getLogger(LocalDevelopment.class).warn(
                "LOCAL DEVELOPMENT ONLY: fake data and fixed buyer {} are enabled. No authentication; do not expose or use real data.",
                buyerId);
        return new Identity(buyerId, UUID.randomUUID());
    }
}
