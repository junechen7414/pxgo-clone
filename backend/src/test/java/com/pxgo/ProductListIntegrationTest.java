package com.pxgo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.entry;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class ProductListIntegrationTest {
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Test
    void listsCurrentSaleableDatabaseProductsIncludingEmptyStockWithoutExposingStock(@TempDir Path directory)
            throws Exception {
        try (var context = start(directory, true); var client = HttpClient.newHttpClient()) {
            var jdbc = new JdbcTemplate(context.getBean(DataSource.class));
            jdbc.update("""
                    INSERT INTO product_stock (id, name, saleable, unit_price, book_quantity, reserved_quantity)
                    VALUES (205, 'database only', TRUE, 37, 0, 0),
                           (99, 'fully reserved', TRUE, 23, 4, 4),
                           (98, 'not saleable', FALSE, 19, 5, 0)
                    """);
            HttpResponse<String> first = get(context, client);
            assertThat(first.statusCode()).as(first.body()).isEqualTo(200);
            assertThat(first.headers().firstValue("Cache-Control")).contains("no-store");
            assertThat(first.headers().firstValue("Content-Type")).hasValueSatisfying(type ->
                    assertThat(type).startsWith("application/json"));
            JsonNode body = JSON.readTree(first.body());
            assertThat(body.size()).isEqualTo(2);
            JsonNode localContext = body.path("context");
            assertThat(localContext.size()).isEqualTo(2);
            assertThat(localContext.path("buyerId").asInt()).isEqualTo(2);
            String scope = localContext.path("scopeToken").asString();
            assertThat(UUID.fromString(scope).toString()).isEqualTo(scope);
            JsonNode items = body.path("items");
            assertThat(items.isArray()).isTrue();
            assertThat(items.size()).isEqualTo(5);
            int[] expectedIds = { 99, 101, 102, 104, 205 };
            int[] expectedAvailable = { 0, 20, 2, 20, 0 };
            for (int index = 0; index < expectedIds.length; index++) {
                JsonNode item = items.get(index);
                assertThat(item.size()).isEqualTo(4);
                assertThat(item.path("productId").isIntegralNumber()).isTrue();
                assertThat(item.path("productId").asInt()).isEqualTo(expectedIds[index]);
                assertThat(item.path("name").isString()).isTrue();
                assertThat(item.path("unitPrice").isIntegralNumber()).isTrue();
                assertThat(item.path("availableQuantity").isIntegralNumber()).isTrue();
                assertThat(item.path("availableQuantity").asInt()).isEqualTo(expectedAvailable[index]);
            }
            assertThat(items.get(0).path("name").asString()).isEqualTo("fully reserved");
            assertThat(items.get(0).path("unitPrice").asInt()).isEqualTo(23);
            assertThat(items.get(4).path("name").asString()).isEqualTo("database only");
            assertThat(items.get(4).path("unitPrice").asInt()).isEqualTo(37);
            // Only the available quantity is public; neither of its two components nor the saleable flag is.
            assertThat(first.body()).doesNotContain("bookQuantity", "reservedQuantity", "stock", "saleable");

            jdbc.update("UPDATE product_stock SET unit_price = 41, name = 'new database name' WHERE id = 205");
            HttpResponse<String> changed = get(context, client);
            assertThat(changed.statusCode()).as(changed.body()).isEqualTo(200);
            assertThat(changed.headers().firstValue("Cache-Control")).contains("no-store");
            JsonNode updated = JSON.readTree(changed.body());
            assertThat(updated.path("context")).isEqualTo(localContext);
            assertThat(updated.path("items").get(4).path("name").asString()).isEqualTo("new database name");
            assertThat(updated.path("items").get(4).path("unitPrice").asInt()).isEqualTo(41);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isZero();
            assertThat(jdbc.queryForObject("SELECT SUM(reserved_quantity) FROM product_stock", Integer.class)).isEqualTo(4);
            assertThat(jdbc.queryForObject("SELECT book_quantity FROM product_stock WHERE id = 205", Integer.class)).isZero();
        }
    }

    @Test
    void followsBookMinusReservedKeepsZeroListedAndDoesNotBlockTheOriginalReplay(@TempDir Path directory)
            throws Exception {
        try (var context = start(directory, true); var client = HttpClient.newHttpClient()) {
            var jdbc = new JdbcTemplate(context.getBean(DataSource.class));
            jdbc.update("""
                    INSERT INTO product_stock (id, name, saleable, unit_price, book_quantity, reserved_quantity)
                    VALUES (300, 'largest book quantity', TRUE, 5, 2147483647, 0)
                    """);
            assertThat(available(context, client)).containsExactly(entry(101, 20), entry(102, 2), entry(104, 20),
                    entry(300, Integer.MAX_VALUE)); // 103 is not saleable and stays unlisted.

            String key = UUID.randomUUID().toString();
            String all = purchase(102, 2, 60);
            HttpResponse<String> created = post(context, client, key, all);
            assertThat(created.statusCode()).as(created.body()).isEqualTo(201);
            assertThat(available(context, client)).containsEntry(102, 0).containsEntry(101, 20); // Zero stays listed.

            HttpResponse<String> replay = post(context, client, key, all);
            assertThat(replay.statusCode()).as(replay.body()).isEqualTo(200); // Not blocked by today's zero.
            assertThat(JSON.readTree(replay.body())).isEqualTo(JSON.readTree(created.body()));
            assertThat(available(context, client)).containsEntry(102, 0);
            assertThat(jdbc.queryForObject("SELECT reserved_quantity FROM product_stock WHERE id = 102", Integer.class))
                    .isEqualTo(2);

            jdbc.update("UPDATE product_stock SET book_quantity = 7 WHERE id = 102");
            assertThat(available(context, client)).containsEntry(102, 5);
            HttpResponse<String> more = post(context, client, UUID.randomUUID().toString(), purchase(102, 3, 60));
            assertThat(more.statusCode()).as(more.body()).isEqualTo(201);
            assertThat(available(context, client)).containsEntry(102, 2);
            assertThat(jdbc.queryForObject("SELECT book_quantity FROM product_stock WHERE id = 102", Integer.class))
                    .isEqualTo(7); // The purchase reserved only; the book quantity is untouched.
        }
    }

    @Test
    void keepsProductsUnavailableWithoutLocalDevAndDoesNotInstallFixtures(@TempDir Path directory) throws Exception {
        try (var context = start(directory, false); var client = HttpClient.newHttpClient()) {
            assertThat(get(context, client).statusCode()).isEqualTo(404);
            var jdbc = new JdbcTemplate(context.getBean(DataSource.class));
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM product_stock", Integer.class)).isZero();
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM local_fixture_installation", Integer.class)).isZero();
        }
    }

    private ConfigurableApplicationContext start(Path directory, boolean localDev) {
        String url = "jdbc:h2:file:" + directory.resolve("pxgo").toAbsolutePath().toString().replace('\\', '/')
                + ";DB_CLOSE_ON_EXIT=FALSE";
        var builder = new SpringApplicationBuilder(PxgoApplication.class);
        return localDev
                ? builder.run("--spring.profiles.active=local-dev", "--spring.datasource.url=" + url,
                        "--pxgo.local-dev.buyer-id=2", "--server.port=0")
                : builder.run("--spring.datasource.url=" + url, "--server.port=0");
    }

    private HttpResponse<String> get(ConfigurableApplicationContext context, HttpClient client) throws Exception {
        String port = context.getEnvironment().getRequiredProperty("local.server.port");
        return client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/products"))
                .GET().build(), HttpResponse.BodyHandlers.ofString());
    }

    /** Product ID to the listed available quantity, in the order returned (ascending ID). */
    private Map<Integer, Integer> available(ConfigurableApplicationContext context, HttpClient client) throws Exception {
        HttpResponse<String> response = get(context, client);
        assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
        Map<Integer, Integer> result = new LinkedHashMap<>();
        for (JsonNode item : JSON.readTree(response.body()).path("items")) {
            result.put(item.path("productId").asInt(), item.path("availableQuantity").asInt());
        }
        return result;
    }

    private String purchase(int productId, int quantity, int price) {
        return "{\"items\":[{\"productId\":" + productId + ",\"quantity\":" + quantity + ",\"agreedUnitPrice\":" + price
                + "}]}";
    }

    private HttpResponse<String> post(ConfigurableApplicationContext context, HttpClient client, String key, String body)
            throws Exception {
        String port = context.getEnvironment().getRequiredProperty("local.server.port");
        return client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/purchase-submissions"))
                .header("Content-Type", "application/json").header("Idempotency-Key", key)
                .POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
    }
}
