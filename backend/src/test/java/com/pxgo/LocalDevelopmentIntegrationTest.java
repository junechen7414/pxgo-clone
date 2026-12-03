package com.pxgo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.DriverManager;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;

import javax.sql.DataSource;

import com.pxgo.localdev.LocalDevelopment;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.servlet.ServletRegistrationBean;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.ApplicationListener;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.event.ContextRefreshedEvent;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.util.HtmlUtils;

class LocalDevelopmentIntegrationTest {
    @Test
    @ExtendWith(OutputCaptureExtension.class)
    void defaultRestartsUseFreshFilesAndPreserveThePreviousPurchase(@TempDir Path home, CapturedOutput output)
            throws Exception {
        String firstUrl;
        UUID firstScope;
        Path firstFile;
        Path firstConsoleSettings;
        Path secondConsoleSettings;
        try (var client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build()) {
            try (var context = startDefault(home)) {
                firstFile = assertRunFile(context, home, output);
                firstUrl = context.getEnvironment().getRequiredProperty("spring.datasource.url");
                assertConsolePrefill(context, client, firstUrl);
                firstConsoleSettings = consoleSettingsDirectory(context);
                assertThat(firstConsoleSettings.resolve(".h2.server.properties")).isRegularFile();
                firstScope = context.getBean(LocalDevelopment.Identity.class).scopeToken();
                var jdbc = new JdbcTemplate(context.getBean(DataSource.class));
                assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isZero();
                assertThat(jdbc.queryForList("SELECT book_quantity FROM product_stock ORDER BY id", Integer.class))
                        .containsExactly(20, 2, 10, 20);
                assertThat(jdbc.queryForObject("SELECT SUM(reserved_quantity) FROM product_stock", Integer.class)).isZero();
                String base = "http://127.0.0.1:" + context.getEnvironment().getRequiredProperty("local.server.port");
                HttpResponse<String> created = client.send(HttpRequest.newBuilder(URI.create(base + "/api/purchase-submissions"))
                        .timeout(Duration.ofSeconds(10)).header("Content-Type", "application/json")
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .header("Local-Development-Scope", firstScope.toString())
                        .POST(HttpRequest.BodyPublishers.ofString("""
                                {"items":[{"productId":101,"quantity":2,"agreedUnitPrice":80}]}
                                """)).build(), HttpResponse.BodyHandlers.ofString());
                assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
                assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isEqualTo(1);
                assertThat(jdbc.queryForObject("SELECT reserved_quantity FROM product_stock WHERE id = 101", Integer.class))
                        .isEqualTo(2);
            }
            assertThat(firstFile).isRegularFile();
            assertThat(firstConsoleSettings).doesNotExist();
            try (var context = startDefault(home)) {
                Path secondFile = assertRunFile(context, home, output);
                String secondUrl = context.getEnvironment().getRequiredProperty("spring.datasource.url");
                assertConsolePrefill(context, client, secondUrl);
                secondConsoleSettings = consoleSettingsDirectory(context);
                assertThat(secondConsoleSettings).isNotEqualTo(firstConsoleSettings);
                assertThat(secondConsoleSettings.resolve(".h2.server.properties")).isRegularFile();
                assertThat(secondFile).isNotEqualTo(firstFile);
                assertThat(context.getEnvironment().getRequiredProperty("spring.datasource.url")).isNotEqualTo(firstUrl);
                assertThat(context.getBean(LocalDevelopment.Identity.class).scopeToken()).isNotEqualTo(firstScope);
                var jdbc = new JdbcTemplate(context.getBean(DataSource.class));
                assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isZero();
                assertThat(jdbc.queryForList("SELECT book_quantity FROM product_stock ORDER BY id", Integer.class))
                        .containsExactly(20, 2, 10, 20);
                assertThat(jdbc.queryForObject("SELECT SUM(reserved_quantity) FROM product_stock", Integer.class)).isZero();
                assertThat(firstFile).isRegularFile();
                try (var connection = DriverManager.getConnection(firstUrl + ";IFEXISTS=TRUE", "sa", "");
                        var statement = connection.createStatement();
                        var rows = statement.executeQuery("""
                                SELECT (SELECT COUNT(*) FROM purchase_submission), book_quantity, reserved_quantity
                                FROM product_stock WHERE id = 101
                                """)) {
                    assertThat(rows.next()).isTrue();
                    assertThat(rows.getInt(1)).isEqualTo(1);
                    assertThat(rows.getInt(2)).isEqualTo(20);
                    assertThat(rows.getInt(3)).isEqualTo(2);
                }
            }
        }
        assertThat(secondConsoleSettings).doesNotExist();
        assertThat(home.resolve(".pxgo/data/pxgo.mv.db")).doesNotExist();
    }

    @Test
    void leavesOrdinaryStartupWithoutBusinessRoutesOrFakeData(@TempDir Path directory) throws Exception {
        try (var context = new SpringApplicationBuilder(PxgoApplication.class).run(
                "--spring.datasource.url=" + url(directory.resolve("daily")), "--server.port=0");
                var client = HttpClient.newHttpClient()) {
            var jdbc = new JdbcTemplate(context.getBean(DataSource.class));
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM buyer", Integer.class)).isZero();
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM product_stock", Integer.class)).isZero();
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM local_fixture_installation", Integer.class)).isZero();
            var response = client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:"
                    + context.getEnvironment().getRequiredProperty("local.server.port")
                    + "/api/purchase-submissions/" + java.util.UUID.randomUUID())).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode()).isEqualTo(404);
        }
    }

    @Test
    void rejectsProtectedDestinationBeforeCreatingDatabaseOrMigration(@TempDir Path directory) {
        var protectedBase = directory.resolve(".pxgo/data/pxgo");
        assertThatThrownBy(() -> new SpringApplicationBuilder(PxgoApplication.class).run(
                "--spring.profiles.active=local-dev", "--user.home=" + directory.toAbsolutePath(),
                "--spring.datasource.url=" + url(directory.resolve(".pxgo/data/../data/pxgo")), "--server.port=0"))
                .hasStackTraceContaining("default daily database cannot be used");
        assertThat(Files.exists(Path.of(protectedBase + ".mv.db"))).isFalse();
    }

    @Test
    void rejectsAnExistingFileAliasOfTheProtectedDatabase(@TempDir Path directory) throws Exception {
        var protectedFile = directory.resolve(".pxgo/data/pxgo.mv.db");
        Files.createDirectories(protectedFile.getParent());
        Files.writeString(protectedFile, "test sentinel, not a database");
        var alias = directory.resolve("alias.mv.db");
        Files.createLink(alias, protectedFile);
        assertThatThrownBy(() -> new SpringApplicationBuilder(PxgoApplication.class).run(
                "--spring.profiles.active=local-dev", "--user.home=" + directory.toAbsolutePath(),
                "--spring.datasource.url=" + url(directory.resolve("alias")), "--server.port=0"))
                .hasStackTraceContaining("default daily database cannot be used");
        assertThat(Files.readString(protectedFile)).isEqualTo("test sentinel, not a database");
    }

    @Test
    void rejectsNonLocalBindingAndServerOrUnsafeFileSettingsBeforeMigration(@TempDir Path directory) {
        var database = directory.resolve("unsafe");
        assertThatThrownBy(() -> new SpringApplicationBuilder(PxgoApplication.class).run(
                "--spring.profiles.active=local-dev", "--spring.datasource.url=" + url(database),
                "--server.address=0.0.0.0", "--server.port=0"))
                .hasStackTraceContaining("HTTP must bind only to 127.0.0.1");
        assertThat(Files.exists(Path.of(database + ".mv.db"))).isFalse();
        for (var badUrl : new String[] { "jdbc:h2:mem:wrong", "jdbc:h2:tcp://localhost/wrong",
                url(database) + ";AUTO_SERVER=TRUE", url(database) + ";INIT=SELECT 1" }) {
            assertThatThrownBy(() -> new SpringApplicationBuilder(PxgoApplication.class).run(
                    "--spring.profiles.active=local-dev", "--spring.datasource.url=" + badUrl, "--server.port=0"))
                    .hasStackTraceContaining("Unsafe local-dev configuration");
        }
        assertThat(Files.exists(Path.of(database + ".mv.db"))).isFalse();
    }

    @Test
    void rejectsRemoteConsoleBeforeTheDatabaseCanBeCreated(@TempDir Path directory) {
        Path database = directory.resolve("remote-console");
        assertThatThrownBy(() -> new SpringApplicationBuilder(PxgoApplication.class).run(
                "--spring.profiles.active=local-dev", "--spring.datasource.url=" + url(database),
                "--spring.h2.console.settings.web-allow-others=true", "--server.port=0"))
                .hasStackTraceContaining("H2 Console must not allow remote clients");
        assertThat(Files.exists(Path.of(database + ".mv.db"))).isFalse();
    }

    @Test
    void rejectsAlternateDataSourcesBeforeEitherFileCanBeCreated(@TempDir Path directory) {
        var checked = directory.resolve("checked");
        var other = directory.resolve("other");
        for (var property : new String[] { "spring.flyway.url", "spring.datasource.hikari.jdbc-url",
                "spring.datasource.hikari.data-source-properties.URL" }) {
            assertThatThrownBy(() -> new SpringApplicationBuilder(PxgoApplication.class).run(
                    "--spring.profiles.active=local-dev", "--spring.datasource.url=" + url(checked),
                    "--" + property + "=" + url(other), "--server.port=0"))
                    .hasStackTraceContaining("Alternate datasource");
        }
        assertThat(Files.exists(Path.of(checked + ".mv.db"))).isFalse();
        assertThat(Files.exists(Path.of(other + ".mv.db"))).isFalse();
    }

    @Test
    void fixtureInitializationRollsBackIfConfiguredBuyerIsMissing(@TempDir Path directory) throws Exception {
        var url = url(directory.resolve("missing-buyer"));
        assertThatThrownBy(() -> new SpringApplicationBuilder(PxgoApplication.class).run(
                "--spring.profiles.active=local-dev", "--spring.datasource.url=" + url,
                "--pxgo.local-dev.buyer-id=99", "--server.port=0"))
                .hasStackTraceContaining("configured local development buyer does not exist");
        try (var connection = DriverManager.getConnection(url + ";IFEXISTS=TRUE", "sa", "");
                var statement = connection.createStatement()) {
            for (var table : new String[] { "buyer", "product_stock", "local_fixture_installation" }) {
                try (var rows = statement.executeQuery("SELECT COUNT(*) FROM " + table)) {
                    assertThat(rows.next()).isTrue();
                    assertThat(rows.getInt(1)).isZero();
                }
            }
        }
    }

    @Test
    void refusesUnexpectedDataRatherThanRepairingOrReplenishing(@TempDir Path directory) throws Exception {
        var url = url(directory.resolve("unexpected"));
        Flyway.configure().dataSource(url, "sa", "").load().migrate();
        try (var connection = DriverManager.getConnection(url, "sa", ""); var statement = connection.createStatement()) {
            statement.executeUpdate("INSERT INTO buyer (id, enabled) VALUES (9, TRUE)");
        }
        assertThatThrownBy(() -> new SpringApplicationBuilder(PxgoApplication.class).run(
                "--spring.profiles.active=local-dev", "--spring.datasource.url=" + url, "--server.port=0"))
                .hasStackTraceContaining("Local fixtures require empty business tables");
        try (var connection = DriverManager.getConnection(url + ";IFEXISTS=TRUE", "sa", "");
                var statement = connection.createStatement(); var rows = statement.executeQuery("SELECT id FROM buyer")) {
            assertThat(rows.next()).isTrue();
            assertThat(rows.getInt(1)).isEqualTo(9);
            assertThat(rows.next()).isFalse();
        }
    }

    @Test
    void upgradesAnExistingV1FileWithoutChangingItsHistoryOrData(@TempDir Path directory) throws Exception {
        var url = url(directory.resolve("upgrade"));
        var old = Flyway.configure().dataSource(url, "sa", "").target("1").load();
        old.migrate();
        var checksum = old.info().current().getChecksum();
        var installed = old.info().current().getInstalledOn();
        try (var connection = DriverManager.getConnection(url, "sa", ""); var statement = connection.createStatement()) {
            statement.executeUpdate("INSERT INTO bootstrap_marker (application_name) VALUES ('before-v2')");
        }
        try (var context = new SpringApplicationBuilder(PxgoApplication.class).run(
                "--spring.datasource.url=" + url, "--server.port=0")) {
            var flyway = context.getBean(Flyway.class);
            assertThat(flyway.validateWithResult().validationSuccessful).isTrue();
            assertThat(flyway.info().applied()).hasSize(2);
            assertThat(flyway.info().applied()[0].getChecksum()).isEqualTo(checksum);
            assertThat(flyway.info().applied()[0].getInstalledOn()).isEqualTo(installed);
            var jdbc = new JdbcTemplate(context.getBean(DataSource.class));
            assertThat(jdbc.queryForObject("SELECT application_name FROM bootstrap_marker WHERE application_name = 'before-v2'",
                    String.class)).isEqualTo("before-v2");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM buyer", Integer.class)).isZero();
        }
    }

    @Test
    void cleansPrivateConsoleSettingsWhenRefreshFailsAfterWebInitialization(@TempDir Path directory) {
        var settings = new AtomicReference<Path>();
        ApplicationListener<ContextRefreshedEvent> failDuringRefresh = event -> {
            settings.set(consoleSettingsDirectory((ConfigurableApplicationContext) event.getApplicationContext()));
            assertThat(settings.get().resolve(".h2.server.properties")).isRegularFile();
            throw new IllegalStateException("test failure during context refresh");
        };
        assertThatThrownBy(() -> new SpringApplicationBuilder(PxgoApplication.class).listeners(failDuringRefresh).run(
                "--spring.profiles.active=local-dev", "--spring.datasource.url=" + url(directory.resolve("failure")),
                "--server.port=0")).hasStackTraceContaining("test failure during context refresh");
        assertThat(settings.get()).isNotNull().doesNotExist();
        assertThat(directory.resolve("failure.mv.db")).isRegularFile();
    }

    private Path consoleSettingsDirectory(ConfigurableApplicationContext context) {
        ServletRegistrationBean<?> registration = context.getBean("h2Console", ServletRegistrationBean.class);
        String directory = registration.getInitParameters().get("properties");
        assertThat(directory).as("The Console must use context-private properties").isNotBlank();
        return Path.of(directory);
    }

    private void assertConsolePrefill(ConfigurableApplicationContext context, HttpClient client, String appUrl)
            throws Exception {
        String base = "http://127.0.0.1:" + context.getEnvironment().getRequiredProperty("local.server.port");
        HttpResponse<String> entry = client.send(HttpRequest.newBuilder(URI.create(base + "/h2-console/"))
                .timeout(Duration.ofSeconds(10)).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(entry.statusCode()).as(entry.body()).isEqualTo(200);
        var redirect = Pattern.compile("location\\.href = '([^']+)'").matcher(entry.body());
        assertThat(redirect.find()).as("H2 native login redirect").isTrue();
        HttpResponse<String> login = client.send(HttpRequest.newBuilder(entry.uri().resolve(redirect.group(1)))
                .timeout(Duration.ofSeconds(10)).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(login.statusCode()).as(login.body()).isEqualTo(200);
        var input = Pattern.compile("<input\\b[^>]*\\bname=\"url\"[^>]*\\bvalue=\"([^\"]*)\"").matcher(login.body());
        assertThat(input.find()).as("Native login JDBC URL field").isTrue();
        assertThat(HtmlUtils.htmlUnescape(input.group(1))).isEqualTo(
                appUrl.substring(0, appUrl.indexOf(';')) + ";IFEXISTS=TRUE;DB_CLOSE_ON_EXIT=FALSE");
    }

    private ConfigurableApplicationContext startDefault(Path home) {
        return new SpringApplicationBuilder(PxgoApplication.class).run("--spring.profiles.active=local-dev",
                "--user.home=" + home.toAbsolutePath(), "--server.port=0");
    }

    private Path assertRunFile(ConfigurableApplicationContext context, Path home, CapturedOutput output) throws Exception {
        String acceptedUrl = context.getEnvironment().getRequiredProperty("spring.datasource.url");
        String root = home.toAbsolutePath().resolve(".pxgo/local-dev/runs").toString().replace('\\', '/');
        assertThat(acceptedUrl).startsWith("jdbc:h2:file:" + root + "/").endsWith("/pxgo;DB_CLOSE_ON_EXIT=FALSE");
        Path database = Path.of(acceptedUrl.substring("jdbc:h2:file:".length(), acceptedUrl.indexOf(';')));
        assertThat(UUID.fromString(database.getParent().getFileName().toString())).isNotNull();
        Path file = Path.of(database + ".mv.db");
        assertThat(file).isRegularFile();
        try (var connection = context.getBean(DataSource.class).getConnection();
                var statement = connection.createStatement(); var rows = statement.executeQuery("SELECT DATABASE_PATH()")) {
            assertThat(rows.next()).isTrue();
            assertThat(Files.isSameFile(Path.of(rows.getString(1) + ".mv.db"), file)).isTrue();
        }
        assertThat(output.getAll()).contains("H2 Console JDBC URL: jdbc:h2:file:"
                + database.toString().replace('\\', '/') + ";IFEXISTS=TRUE;DB_CLOSE_ON_EXIT=FALSE");
        return file;
    }

    private String url(Path database) {
        return "jdbc:h2:file:" + database.toAbsolutePath().toString().replace('\\', '/') + ";DB_CLOSE_ON_EXIT=FALSE";
    }
}
