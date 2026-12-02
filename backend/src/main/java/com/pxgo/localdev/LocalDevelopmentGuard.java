package com.pxgo.localdev;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.EnvironmentPostProcessor;
import org.springframework.boot.context.config.ConfigDataEnvironmentPostProcessor;
import org.springframework.boot.context.properties.bind.Bindable;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.bind.BindResult;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

/**
 * 在 DataSource、migration 或 fixture 存取前，檢查 local-dev 的資料目的地與本機限制。
 * 只保護應用設定的資料庫；不把任意 SQL Console 操作視為正式授權。
 * <p>預設（{@code spring.datasource.url} 為空，見 application-local-dev.yml）時，每個 context 啟動只選一次全新的
 * {@code <user.home>/.pxgo/local-dev/runs/<UUID>/pxgo} 檔，讓每次啟動都從空白的合成資料開始；
 * 明確設定的非空 URL 原樣沿用，所以仍可重開指定的檔案。兩種來源通過同一套檢查。
 * 本類只計算路徑，不建立、刪除、清空或覆寫任何檔案；資料庫檔由 H2 在檢查通過後第一次連線時才建立。
 */
public class LocalDevelopmentGuard implements EnvironmentPostProcessor, Ordered {
    private static final String RUN_DATABASE_SOURCE = "localDevelopmentRunDatabase";
    private static final String FILE_URL_PREFIX = "jdbc:h2:file:";

    /** 供 Spring 啟動流程從 spring.factories 建立，建構時不存取資料庫。 */
    public LocalDevelopmentGuard() {
    }

    /**
     * 先套用 profile，再於任何資料庫 bean 建立前執行檢查。
     * @return 緊接在設定檔處理後的順序
     */
    @Override
    public int getOrder() {
        return ConfigDataEnvironmentPostProcessor.ORDER + 1;
    }

    /**
     * 僅驗 local-dev，不建立連線、資料夾或資料庫。
     * URL 為空時先選一個新的資料檔，與明確 URL 一樣必須通過全部檢查；全部通過後，才以最高優先的單一屬性來源
     * 固定這個 {@code spring.datasource.url}，使 DataSource、Flyway 與日誌讀到同一個值，不重新隨機取值。
     * 非空的明確 URL 不被取代。重複處理同一個 environment 時，已固定的值會被當成明確 URL，不會再換檔。
     *
     * @param environment 已套用 profile 的啟動設定；只有預設選檔時會加入上述屬性來源
     * @param application 正在啟動的應用
     * @throws IllegalStateException if local-only access or database isolation cannot be established,
     *         or the newly chosen run location already exists
     */
    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        if (!environment.matchesProfiles("local-dev")) {
            return;
        }
        if (!"127.0.0.1".equals(environment.getProperty("server.address"))) {
            throw invalid("HTTP must bind only to 127.0.0.1");
        }
        if (environment.getProperty("spring.h2.console.settings.web-allow-others", Boolean.class, false)) {
            throw invalid("H2 Console must not allow remote clients");
        }
        // Avoid alternative connection settings bypassing the checked URL. No second Flyway datasource.
        for (String property : new String[] { "spring.flyway.url", "spring.datasource.jndi-name",
                "spring.datasource.hikari.jdbc-url", "spring.datasource.hikari.data-source-class-name",
                "spring.datasource.hikari.data-source-jndi" }) {
            if (environment.containsProperty(property)) {
                throw invalid("Alternate datasource settings are not supported in local-dev");
            }
        }
        BindResult<Map<String, String>> dataSourceProperties = Binder.get(environment)
                .bind("spring.datasource.hikari.data-source-properties", Bindable.mapOf(String.class, String.class));
        if (dataSourceProperties.isBound() && !dataSourceProperties.get().isEmpty()) {
            throw invalid("Alternate datasource properties are not supported in local-dev");
        }
        // Only an empty value means "choose for me"; any other text is an explicit URL and is validated as such.
        boolean chooseRunFile = environment.getProperty("spring.datasource.url", "").isEmpty();
        String url = chooseRunFile
                ? newRunUrl(Path.of(environment.getRequiredProperty("user.home")), UUID.randomUUID())
                : environment.getRequiredProperty("spring.datasource.url");
        if (!url.startsWith(FILE_URL_PREFIX)) {
            throw invalid("An isolated embedded H2 file URL is required");
        }
        String[] parts = url.substring(FILE_URL_PREFIX.length()).split(";", -1);
        for (int index = 1; index < parts.length; index++) {
            if (!"DB_CLOSE_ON_EXIT=FALSE".equalsIgnoreCase(parts[index])) {
                throw invalid("Only DB_CLOSE_ON_EXIT=FALSE is allowed in a local-dev file URL");
            }
        }
        Path database = Path.of(parts[0]);
        if (!database.isAbsolute() || parts.length != 2 || parts[0].endsWith(".mv.db")) {
            throw invalid("Use an absolute database base path, without .mv.db, and DB_CLOSE_ON_EXIT=FALSE");
        }
        try {
            Path actual = canonical(database);
            // Protect both the real JVM home and an explicitly configured home (tests use a temporary one).
            for (String home : new String[] { System.getProperty("user.home"), environment.getRequiredProperty("user.home") }) {
                Path protectedBase = Path.of(home, ".pxgo", "data", "pxgo");
                Path protectedPath = canonical(protectedBase);
                Path actualFile = Path.of(database + ".mv.db");
                Path protectedFile = Path.of(protectedBase + ".mv.db");
                boolean sameExistingFile = Files.exists(actualFile) && Files.exists(protectedFile)
                        && Files.isSameFile(actualFile, protectedFile);
                if (sameExistingFile || samePath(actual, protectedPath)) {
                    throw invalid("The default daily database cannot be used for local fixtures");
                }
            }
        } catch (IOException exception) {
            throw new IllegalStateException("Cannot verify the local-dev database destination", exception);
        }
        Integer buyer = environment.getProperty("pxgo.local-dev.buyer-id", Integer.class);
        if (buyer == null || buyer <= 0) {
            throw invalid("A positive fixed development buyer ID is required");
        }
        if (chooseRunFile) {
            // One fixed value for the DataSource, Flyway and the console log; never a per-read random lookup.
            environment.getPropertySources().addFirst(
                    new MapPropertySource(RUN_DATABASE_SOURCE, Map.<String, Object>of("spring.datasource.url", url)));
        }
    }

    /**
     * 為一次 context 啟動計算全新的 H2 檔位置，不建立任何資料夾或檔案。
     * 位置是 {@code <home>/.pxgo/local-dev/runs/<runId>/pxgo}，與日常資料庫及舊的固定 local-dev 檔都不同。
     * 該 {@code <runId>} 的位置只要已有任何檔案或資料夾（含失效的連結）就拒絕，不重選、不重用、不覆寫。
     *
     * @param home 使用者家目錄；會轉成正規化的絕對路徑
     * @param runId 這次啟動的唯一識別
     * @return 通過本類 URL 格式的 {@code jdbc:h2:file:} 絕對路徑 URL，使用 {@code /} 分隔
     * @throws IllegalStateException if anything already exists at the run's location
     */
    private static String newRunUrl(Path home, UUID runId) {
        Path run = home.toAbsolutePath().normalize().resolve(".pxgo").resolve("local-dev").resolve("runs")
                .resolve(runId.toString());
        if (Files.exists(run, LinkOption.NOFOLLOW_LINKS)) {
            throw invalid("The generated run database location already exists");
        }
        return FILE_URL_PREFIX + run.resolve("pxgo").toString().replace('\\', '/') + ";DB_CLOSE_ON_EXIT=FALSE";
    }

    private Path canonical(Path path) throws IOException {
        Path absolute = path.toAbsolutePath().normalize();
        Path parent = absolute;
        while (parent != null && !Files.exists(parent)) {
            parent = parent.getParent();
        }
        if (parent == null) {
            throw invalid("Cannot resolve the local-dev database destination");
        }
        return parent.toRealPath().resolve(parent.relativize(absolute)).normalize();
    }

    private boolean samePath(Path first, Path second) {
        if (System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win")) {
            return first.toString().equalsIgnoreCase(second.toString());
        }
        return first.equals(second);
    }

    private static IllegalStateException invalid(String message) {
        return new IllegalStateException("Unsafe local-dev configuration: " + message);
    }
}
