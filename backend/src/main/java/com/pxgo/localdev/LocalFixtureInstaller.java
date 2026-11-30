package com.pxgo.localdev;

import java.nio.charset.StandardCharsets;
import java.util.List;

import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 安裝明確啟用的本機合成資料，不是正常 migration 或每次啟動的資料重設器。
 * SQL、安裝紀錄與固定買方驗證共用一個短交易；失敗不留下半套資料。
 */
@Component
@Profile("local-dev")
class LocalFixtureInstaller {
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaction;

    LocalFixtureInstaller(JdbcTemplate jdbc, PlatformTransactionManager transactions) {
        this.jdbc = jdbc;
        this.transaction = new TransactionTemplate(transactions);
    }

    /**
     * 每個 context 啟動檢查一次，已安裝就只驗買方、不寫業務資料。
     * 此方法由資料庫初始化後建立的身分 bean 呼叫，故資料表已存在。
     *
     * @param buyerId 啟動設定的固定測試買方
     * @throws IllegalStateException if existing data is unsafe to initialize or the buyer is missing
     */
    void prepareForBuyer(int buyerId) {
        transaction.executeWithoutResult(status -> {
            if (!isInstalled()) {
                requireEmptyBusinessTables();
                install();
            }
            requireBuyer(buyerId);
        });
    }

    private boolean isInstalled() {
        Integer installations = jdbc.queryForObject(
                "SELECT COUNT(*) FROM local_fixture_installation WHERE name = 'local-dev-v1'", Integer.class);
        return installations != null && installations > 0;
    }

    private void requireEmptyBusinessTables() {
        for (String table : List.of("buyer", "product_stock", "purchase_submission")) {
            Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Integer.class);
            if (count == null || count != 0) {
                throw new IllegalStateException("Local fixtures require empty business tables on first use");
            }
        }
    }

    private void install() {
        var script = new EncodedResource(new ClassPathResource("localdev/fixtures.sql"), StandardCharsets.UTF_8);
        jdbc.execute((ConnectionCallback<Void>) connection -> {
            // JdbcTemplate supplies the transaction-bound connection; the script does not commit.
            ScriptUtils.executeSqlScript(connection, script);
            return null;
        });
        jdbc.update("""
                INSERT INTO local_fixture_installation (name, installed_at)
                VALUES ('local-dev-v1', CURRENT_TIMESTAMP)
                """);
    }

    private void requireBuyer(int buyerId) {
        Integer matches = jdbc.queryForObject("SELECT COUNT(*) FROM buyer WHERE id = ?", Integer.class, buyerId);
        if (matches == null || matches != 1) {
            throw new IllegalStateException("The configured local development buyer does not exist");
        }
    }
}
