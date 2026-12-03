package com.pxgo.localdev;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

import org.springframework.beans.factory.BeanInitializationException;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.web.servlet.ServletRegistrationBean;

/**
 * 為本次 local-dev context 的原生 H2 Console 預填同檔連線，不自動登入。
 * 只調整 Boot 的 Console registration，不建立 DataSource，也不讀寫使用者全域 H2 設定。
 * 每次啟動使用獨立暫存目錄；正常關閉後只移除自己的設定，強制終止仍可能殘留。
 */
final class LocalH2Console implements BeanPostProcessor, DisposableBean {
    private static final String SETTINGS_FILE = ".h2.server.properties";
    private final String acceptedUrl;
    private Path directory;

    /** @param acceptedUrl 已由 LocalDevelopmentGuard 固定並驗證的應用 file URL */
    LocalH2Console(String acceptedUrl) {
        this.acceptedUrl = acceptedUrl;
    }

    /**
     * 在 servlet 初始化前指定本 context 的設定目錄；其他 bean 原樣返回。
     * {@code h2Console} 是 Boot 4.2 的 bean 名稱，不是專用 customizer API，須以登入頁回歸保護。
     *
     * @param bean 已初始化的 Spring bean
     * @param beanName bean 名稱
     * @return 同一個 bean；只對 Console registration 加入 properties 參數
     * @throws BeanInitializationException if the private preset cannot be written
     */
    @Override
    public Object postProcessAfterInitialization(Object bean, String beanName) {
        if ("h2Console".equals(beanName) && bean instanceof ServletRegistrationBean<?> registration) {
            try {
                directory = Files.createTempDirectory("pxgo-h2-console-");
                var settings = new Properties();
                settings.setProperty("0", "local-dev|org.h2.Driver|" + presetField(consoleUrl(acceptedUrl)) + "|sa");
                try (var output = Files.newOutputStream(directory.resolve(SETTINGS_FILE))) {
                    settings.store(output, "Temporary local-dev H2 Console settings");
                }
                registration.addInitParameter("properties", directory.toString());
            } catch (IOException exception) {
                throw new BeanInitializationException("Cannot prepare isolated local-dev H2 Console settings", exception);
            }
        }
        return bean;
    }

    /**
     * 產生指向相同檔案、禁止誤建 DB 的 Console URL；不改應用首次建庫 URL。
     *
     * @param acceptedUrl 守門檢查已接受的絕對 file URL
     * @return 可預填及記錄於本機日誌的 Console URL，不含密碼
     */
    static String consoleUrl(String acceptedUrl) {
        return acceptedUrl.substring(0, acceptedUrl.indexOf(';')) + ";IFEXISTS=TRUE;DB_CLOSE_ON_EXIT=FALSE";
    }

    // H2's pipe-delimited preset has its own escaping, in addition to Properties.store escaping.
    private static String presetField(String value) {
        return value.replace("\\", "\\\\").replace("|", "\\|");
    }

    /**
     * 在 context 銷毀時刪除自有設定檔與空目錄，不遞迴、不刪 DB 或其他使用者檔案。
     *
     * @throws IOException if a remaining file or operating-system lock prevents cleanup
     */
    @Override
    public void destroy() throws IOException {
        if (directory != null) {
            Files.deleteIfExists(directory.resolve(SETTINGS_FILE));
            Files.deleteIfExists(directory);
        }
    }
}
