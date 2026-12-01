package com.pxgo;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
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
            for (int index = 0; index < expectedIds.length; index++) {
                JsonNode item = items.get(index);
                assertThat(item.size()).isEqualTo(3);
                assertThat(item.path("productId").isIntegralNumber()).isTrue();
                assertThat(item.path("productId").asInt()).isEqualTo(expectedIds[index]);
                assertThat(item.path("name").isString()).isTrue();
                assertThat(item.path("unitPrice").isIntegralNumber()).isTrue();
            }
            assertThat(items.get(0).path("name").asString()).isEqualTo("fully reserved");
            assertThat(items.get(0).path("unitPrice").asInt()).isEqualTo(23);
            assertThat(items.get(4).path("name").asString()).isEqualTo("database only");
            assertThat(items.get(4).path("unitPrice").asInt()).isEqualTo(37);
            assertThat(first.body()).doesNotContain("bookQuantity", "reservedQuantity", "available", "stock", "saleable");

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
}
