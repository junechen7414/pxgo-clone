package com.pxgo;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class LocalDevelopmentScopeIntegrationTest {
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String PAYLOAD = """
            {"items":[{"productId":101,"quantity":2,"agreedUnitPrice":80}]}
            """;

    @Test
    void rejectsWrongEmptyAndMalformedScopeBeforeSavingOrReserving(@TempDir Path directory) throws Exception {
        try (var context = start(directory); var client = HttpClient.newHttpClient()) {
            String currentScope = scope(context, client);
            String key = UUID.randomUUID().toString();
            for (String invalid : List.of(UUID.randomUUID().toString(), "", "not-a-uuid", "1-1-1-1-1")) {
                assertContextChanged(post(context, client, key, invalid));
                var jdbc = jdbc(context);
                assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isZero();
                assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission_item", Integer.class)).isZero();
                assertThat(jdbc.queryForObject("SELECT SUM(reserved_quantity) FROM product_stock", Integer.class)).isZero();
            }
            HttpResponse<String> accepted = post(context, client, key, currentScope);
            assertThat(accepted.statusCode()).as(accepted.body()).isEqualTo(201);
            assertThat(JSON.readTree(accepted.body()).path("items").get(0).path("acceptedQuantity").asInt()).isEqualTo(2);
            assertThat(jdbc(context).queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isEqualTo(1);
        }
    }

    @Test
    void acceptsMatchingUuidValueAndReplaysWithoutAnotherReservation(@TempDir Path directory) throws Exception {
        try (var context = start(directory); var client = HttpClient.newHttpClient()) {
            String currentScope = scope(context, client);
            String key = UUID.randomUUID().toString();
            HttpResponse<String> created = post(context, client, key, currentScope.toUpperCase(Locale.ROOT));
            assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
            assertThat(created.headers().firstValue("Cache-Control")).contains("no-store");
            JsonNode receipt = JSON.readTree(created.body());
            assertThat(receipt.path("items").get(0).path("acceptedQuantity").asInt()).isEqualTo(2);
            assertThat(created.headers().firstValue("Location"))
                    .contains("/api/purchase-submissions/" + receipt.path("id").asString());
            HttpResponse<String> replay = post(context, client, key, currentScope);
            assertThat(replay.statusCode()).as(replay.body()).isEqualTo(200);
            assertThat(replay.headers().firstValue("Cache-Control")).contains("no-store");
            assertThat(JSON.readTree(replay.body())).isEqualTo(receipt);
            assertThat(scope(context, client)).isEqualTo(currentScope);
            assertThat(jdbc(context).queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isEqualTo(1);
            assertThat(jdbc(context).queryForObject("SELECT COUNT(*) FROM purchase_submission_item", Integer.class)).isEqualTo(1);
            assertThat(jdbc(context).queryForObject("SELECT reserved_quantity FROM product_stock WHERE id = 101", Integer.class))
                    .isEqualTo(2);
        }
    }

    @Test
    void changesScopeAcrossContextRestartWhileHeaderlessReplayRemainsCompatible(@TempDir Path directory) throws Exception {
        String key = UUID.randomUUID().toString();
        String oldScope;
        JsonNode receipt;
        try (var client = HttpClient.newHttpClient()) {
            try (var context = start(directory)) {
                oldScope = scope(context, client);
                HttpResponse<String> created = post(context, client, key, oldScope);
                assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
                receipt = JSON.readTree(created.body());
                jdbc(context).update("UPDATE product_stock SET unit_price = 111 WHERE id = 101");
                jdbc(context).update("UPDATE buyer SET enabled = FALSE WHERE id = 1");
            }
            try (var context = start(directory)) {
                String newScope = scope(context, client);
                assertThat(newScope).isNotEqualTo(oldScope);
                assertContextChanged(post(context, client, key, oldScope));
                assertContextChanged(post(context, client, UUID.randomUUID().toString(), oldScope));
                assertThat(jdbc(context).queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isEqualTo(1);
                assertThat(jdbc(context).queryForObject("SELECT COUNT(*) FROM purchase_submission_item", Integer.class)).isEqualTo(1);
                assertThat(jdbc(context).queryForObject("SELECT reserved_quantity FROM product_stock WHERE id = 101", Integer.class))
                        .isEqualTo(2);
                HttpResponse<String> replay = post(context, client, key, null);
                assertThat(replay.statusCode()).as(replay.body()).isEqualTo(200);
                assertThat(JSON.readTree(replay.body())).isEqualTo(receipt);
                HttpResponse<String> currentScopeReplay = post(context, client, key, newScope);
                assertThat(currentScopeReplay.statusCode()).as(currentScopeReplay.body()).isEqualTo(200);
                assertThat(JSON.readTree(currentScopeReplay.body())).isEqualTo(receipt);
                assertThat(jdbc(context).queryForObject("SELECT unit_price FROM product_stock WHERE id = 101", Integer.class))
                        .isEqualTo(111);
                assertThat(jdbc(context).queryForObject("SELECT reserved_quantity FROM product_stock WHERE id = 101", Integer.class))
                        .isEqualTo(2);
                assertThat(jdbc(context).queryForObject("SELECT COUNT(*) FROM local_fixture_installation", Integer.class)).isEqualTo(1);
            }
        }
    }

    private ConfigurableApplicationContext start(Path directory) {
        String url = "jdbc:h2:file:" + directory.resolve("pxgo").toAbsolutePath().toString().replace('\\', '/')
                + ";DB_CLOSE_ON_EXIT=FALSE";
        return new SpringApplicationBuilder(PxgoApplication.class).run("--spring.profiles.active=local-dev",
                "--spring.datasource.url=" + url, "--server.port=0");
    }

    private JdbcTemplate jdbc(ConfigurableApplicationContext context) {
        return new JdbcTemplate(context.getBean(DataSource.class));
    }

    private String base(ConfigurableApplicationContext context) {
        return "http://127.0.0.1:" + context.getEnvironment().getRequiredProperty("local.server.port");
    }

    private String scope(ConfigurableApplicationContext context, HttpClient client) throws Exception {
        HttpResponse<String> products = client.send(HttpRequest.newBuilder(URI.create(base(context) + "/api/products"))
                .GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(products.statusCode()).as(products.body()).isEqualTo(200);
        return JSON.readTree(products.body()).path("context").path("scopeToken").asString();
    }

    private HttpResponse<String> post(ConfigurableApplicationContext context, HttpClient client, String key, String scope)
            throws Exception {
        var request = HttpRequest.newBuilder(URI.create(base(context) + "/api/purchase-submissions"))
                .header("Content-Type", "application/json").header("Idempotency-Key", key);
        if (scope != null) {
            request.header("Local-Development-Scope", scope);
        }
        return client.send(request.POST(HttpRequest.BodyPublishers.ofString(PAYLOAD)).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private void assertContextChanged(HttpResponse<String> response) {
        assertThat(response.statusCode()).as(response.body()).isEqualTo(409);
        assertThat(response.headers().firstValue("Cache-Control")).contains("no-store");
        JsonNode body = JSON.readTree(response.body());
        assertThat(body.size()).isEqualTo(3);
        assertThat(body.path("code").asString()).isEqualTo("LOCAL_DEVELOPMENT_CONTEXT_CHANGED");
        assertThat(body.path("message").asString()).isNotBlank();
        assertThat(body.path("errors").isNull()).isTrue();
        assertThat(response.body()).doesNotContain("jdbc:", ".mv.db", "stackTrace", "org.springframework", "scopeToken");
    }
}
