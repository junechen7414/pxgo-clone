package com.pxgo;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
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

class StorePickingIntegrationTest {
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String QUEUE = "/api/store/picking-requests";
    private static final String RICE = "{\"items\":[{\"productId\":101,\"quantity\":2,\"agreedUnitPrice\":80}]}";

    @Test
    void listsOnlyReservedAcceptedLinesAcrossBuyersWithoutChangingBusinessData(@TempDir Path directory) throws Exception {
        try (var context = start(directory, true); var client = HttpClient.newHttpClient()) {
            var jdbc = jdbc(context);
            JsonNode empty = body(get(context, client, QUEUE), 200);
            assertThat(empty.path("items").size()).isZero();
            assertThat(empty.path("page").asInt()).isZero();
            assertThat(empty.path("size").asInt()).isEqualTo(20);
            assertThat(empty.path("hasNext").asBoolean()).isFalse();

            String key = UUID.randomUUID().toString();
            String mixed = """
                    {"items":[{"productId":104,"quantity":1,"agreedUnitPrice":90},
                              {"productId":102,"quantity":3,"agreedUnitPrice":60},
                              {"productId":101,"quantity":2,"agreedUnitPrice":80}]}
                    """;
            JsonNode receipt = body(post(context, client, key, mixed), 201);
            String id = receipt.path("id").asString();
            JsonNode excluded = body(post(context, client, UUID.randomUUID().toString(),
                    "{\"items\":[{\"productId\":999,\"quantity\":1,\"agreedUnitPrice\":1}]}"), 201);
            // A different buyer remains in the store view even after being disabled.
            UUID other = insertAccepted(jdbc, 2, 104, "second buyer snapshot", 90, "2026-01-01T00:00:00Z", 1);
            jdbc.update("UPDATE buyer SET enabled = FALSE WHERE id = 2");
            jdbc.update("UPDATE product_stock SET name = 'changed now', unit_price = 99, saleable = FALSE WHERE id IN (101,104)");
            JsonNode replay = body(post(context, client, key, mixed), 200);
            assertThat(replay).isEqualTo(receipt);
            Map<String, List<Map<String, Object>>> before = snapshot(jdbc);

            JsonNode list = body(get(context, client, QUEUE), 200);
            assertThat(list.size()).isEqualTo(4);
            assertThat(list.path("items").size()).isEqualTo(2);
            assertThat(list.path("items").get(0).path("id").asString()).isEqualTo(other.toString());
            assertThat(list.path("items").get(0).path("buyerId").asInt()).isEqualTo(2);
            assertThat(list.path("items").get(1).path("id").asString()).isEqualTo(id);
            assertThat(list.path("items").get(1).path("pendingItemCount").asLong()).isEqualTo(2);
            assertThat(list.toString()).doesNotContain("submissionKey", "scopeToken", "changed now");

            JsonNode detail = body(get(context, client, QUEUE + "/" + id), 200);
            assertThat(detail.size()).isEqualTo(4);
            assertThat(detail.path("buyerId").asInt()).isEqualTo(1);
            assertThat(detail.path("submittedAt")).isEqualTo(receipt.path("submittedAt"));
            assertThat(detail.path("items").size()).isEqualTo(2);
            assertThat(detail.path("items").get(0).path("productId").asInt()).isEqualTo(104);
            assertThat(detail.path("items").get(1).path("productId").asInt()).isEqualTo(101);
            assertThat(detail.path("items").get(1).size()).isEqualTo(5);
            assertThat(detail.path("items").get(1).path("acceptedName").asString()).isEqualTo("示範白米");
            assertThat(detail.path("items").get(1).path("acceptedUnitPrice").asInt()).isEqualTo(80);
            assertThat(detail.path("items").get(1).path("acceptedQuantity").asInt()).isEqualTo(2);
            assertThat(detail.path("items").get(1).path("reservedQuantity").asInt()).isEqualTo(2);
            assertThat(body(get(context, client, QUEUE + "/" + other), 200).path("buyerId").asInt()).isEqualTo(2);
            assertThat(body(get(context, client, QUEUE + "/" + excluded.path("id").asString()), 404)
                    .path("code").asString()).isEqualTo("PICKING_REQUEST_NOT_FOUND");
            assertThat(body(get(context, client, "/api/purchase-submissions/" + id), 200)).isEqualTo(receipt);
            body(get(context, client, QUEUE), 200);
            body(get(context, client, QUEUE + "/" + id), 200);
            assertThat(snapshot(jdbc)).isEqualTo(before);
        }
    }

    @Test
    void pagesRequestsWithStableTiesAndKeepsCurrentReservationSeparateFromAcceptance(@TempDir Path directory) throws Exception {
        try (var context = start(directory, true); var client = HttpClient.newHttpClient()) {
            var jdbc = jdbc(context);
            UUID first = UUID.fromString("00000000-0000-0000-0000-000000000001");
            UUID second = UUID.fromString("00000000-0000-0000-0000-000000000002");
            insertAccepted(jdbc, second, 1, 101, "second", 80, "2026-01-01T00:00:00Z", 2);
            insertAccepted(jdbc, first, 1, 101, "first", 80, "2026-01-01T00:00:00Z", 2);
            for (int page = 0; page < 2; page++) {
                JsonNode list = body(get(context, client, QUEUE + "?page=" + page + "&size=1"), 200);
                assertThat(list.path("page").asInt()).isEqualTo(page);
                assertThat(list.path("size").asInt()).isEqualTo(1);
                assertThat(list.path("items").size()).isEqualTo(1);
                assertThat(list.path("items").get(0).path("id").asString()).isEqualTo((page == 0 ? first : second).toString());
                assertThat(list.path("hasNext").asBoolean()).isEqualTo(page == 0);
            }
            JsonNode beyond = body(get(context, client, QUEUE + "?page=2&size=1"), 200);
            assertThat(beyond.path("items").size()).isZero();
            assertThat(beyond.path("hasNext").asBoolean()).isFalse();
            JsonNode maximumOffset = body(get(context, client, QUEUE + "?page=2147483647&size=1"), 200);
            assertThat(maximumOffset.path("items").size()).isZero();
            assertThat(maximumOffset.path("hasNext").asBoolean()).isFalse();
            // Prepare future-progress shapes only in this owned test DB; the feature itself has no write endpoint.
            jdbc.update("UPDATE purchase_submission_item SET reserved_quantity = 1 WHERE submission_id = ?", first);
            jdbc.update("UPDATE product_stock SET reserved_quantity = reserved_quantity - 1 WHERE id = 101");
            JsonNode detail = body(get(context, client, QUEUE + "/" + first), 200);
            assertThat(detail.path("items").get(0).path("acceptedQuantity").asInt()).isEqualTo(2);
            assertThat(detail.path("items").get(0).path("reservedQuantity").asInt()).isEqualTo(1);
            jdbc.update("UPDATE purchase_submission_item SET reserved_quantity = 0 WHERE submission_id = ?", first);
            jdbc.update("UPDATE product_stock SET reserved_quantity = reserved_quantity - 1 WHERE id = 101");
            assertThat(body(get(context, client, QUEUE), 200).path("items").size()).isEqualTo(1);
            assertThat(body(get(context, client, QUEUE + "/" + first), 404).path("code").asString())
                    .isEqualTo("PICKING_REQUEST_NOT_FOUND");
        }
    }

    @Test
    void rejectsMalformedPaginationAndIdsWithoutMutatingAnything(@TempDir Path directory) throws Exception {
        try (var context = start(directory, true); var client = HttpClient.newHttpClient()) {
            var jdbc = jdbc(context);
            Map<String, List<Map<String, Object>>> before = snapshot(jdbc);
            for (String query : List.of("page=-1", "page=abc", "page=", "page=2147483648", "size=0", "size=101",
                    "size=abc", "size=", "page=abc&size=0", "page=2147483647&size=100")) {
                JsonNode error = body(get(context, client, QUEUE + "?" + query), 400);
                assertThat(error.path("code").asString()).isEqualTo("INVALID_REQUEST");
                boolean bothFieldsInvalid = query.contains("&");
                assertThat(error.path("errors").size()).as(query).isEqualTo(bothFieldsInvalid ? 2 : 1);
                assertThat(error.path("errors").get(0).path("field").asString())
                        .as(query).isEqualTo(query.startsWith("size=") ? "size" : "page");
            }
            for (String id : List.of("not-a-uuid", "1-1-1-1-1")) {
                assertThat(body(get(context, client, QUEUE + "/" + id), 400).path("code").asString()).isEqualTo("INVALID_REQUEST");
            }
            assertThat(body(get(context, client, QUEUE + "/" + UUID.randomUUID()), 404).path("code").asString())
                    .isEqualTo("PICKING_REQUEST_NOT_FOUND");
            assertThat(snapshot(jdbc)).isEqualTo(before);
        }
    }

    @Test
    void persistsPendingWorkAcrossExplicitSameFileRestart(@TempDir Path directory) throws Exception {
        JsonNode list;
        JsonNode detail;
        String id;
        try (var client = HttpClient.newHttpClient()) {
            try (var context = start(directory, true)) {
                id = body(post(context, client, UUID.randomUUID().toString(), RICE), 201).path("id").asString();
                list = body(get(context, client, QUEUE), 200);
                detail = body(get(context, client, QUEUE + "/" + id), 200);
            }
            try (var context = start(directory, true)) {
                assertThat(body(get(context, client, QUEUE), 200)).isEqualTo(list);
                assertThat(body(get(context, client, QUEUE + "/" + id), 200)).isEqualTo(detail);
            }
        }
    }

    @Test
    void keepsStoreRoutesUnavailableWithoutLocalDev(@TempDir Path directory) throws Exception {
        try (var context = start(directory, false); var client = HttpClient.newHttpClient()) {
            assertThat(get(context, client, QUEUE).statusCode()).isEqualTo(404);
            assertThat(get(context, client, QUEUE + "/" + UUID.randomUUID()).statusCode()).isEqualTo(404);
            assertThat(jdbc(context).queryForObject("SELECT COUNT(*) FROM local_fixture_installation", Integer.class)).isZero();
        }
    }

    private ConfigurableApplicationContext start(Path directory, boolean localDev) {
        String url = "jdbc:h2:file:" + directory.resolve("pxgo").toAbsolutePath().toString().replace('\\', '/')
                + ";DB_CLOSE_ON_EXIT=FALSE";
        var builder = new SpringApplicationBuilder(PxgoApplication.class);
        return localDev ? builder.run("--spring.profiles.active=local-dev", "--spring.datasource.url=" + url, "--server.port=0")
                : builder.run("--spring.datasource.url=" + url, "--server.port=0");
    }

    private JdbcTemplate jdbc(ConfigurableApplicationContext context) { return new JdbcTemplate(context.getBean(DataSource.class)); }

    private HttpResponse<String> get(ConfigurableApplicationContext context, HttpClient client, String path) throws Exception {
        return client.send(HttpRequest.newBuilder(base(context).resolve(path)).timeout(Duration.ofSeconds(10)).GET().build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> post(ConfigurableApplicationContext context, HttpClient client, String key, String payload) throws Exception {
        return client.send(HttpRequest.newBuilder(base(context).resolve("/api/purchase-submissions"))
                .timeout(Duration.ofSeconds(10)).header("Content-Type", "application/json").header("Idempotency-Key", key)
                .POST(HttpRequest.BodyPublishers.ofString(payload)).build(), HttpResponse.BodyHandlers.ofString());
    }

    private URI base(ConfigurableApplicationContext context) {
        return URI.create("http://127.0.0.1:" + context.getEnvironment().getRequiredProperty("local.server.port"));
    }

    private JsonNode body(HttpResponse<String> response, int status) {
        assertThat(response.statusCode()).as(response.body()).isEqualTo(status);
        assertThat(response.headers().firstValue("Cache-Control")).contains("no-store");
        return JSON.readTree(response.body());
    }

    private Map<String, List<Map<String, Object>>> snapshot(JdbcTemplate jdbc) {
        Map<String, List<Map<String, Object>>> result = new LinkedHashMap<>();
        for (String table : List.of("buyer", "product_stock", "purchase_submission", "purchase_submission_item")) {
            String order = table.equals("purchase_submission_item") ? "submission_id,line_number" : "id";
            result.put(table, jdbc.queryForList("SELECT * FROM " + table + " ORDER BY " + order));
        }
        return result;
    }

    private UUID insertAccepted(JdbcTemplate jdbc, int buyer, int product, String name, int price, String time, int quantity) {
        UUID id = UUID.randomUUID();
        insertAccepted(jdbc, id, buyer, product, name, price, time, quantity);
        return id;
    }

    private void insertAccepted(JdbcTemplate jdbc, UUID id, int buyer, int product, String name, int price, String time, int quantity) {
        jdbc.update("INSERT INTO purchase_submission (id,buyer_id,submission_key,submitted_at) VALUES (?,?,?,CAST(? AS TIMESTAMP WITH TIME ZONE))",
                id, buyer, UUID.randomUUID(), time);
        jdbc.update("""
                INSERT INTO purchase_submission_item (submission_id,line_number,product_id,requested_quantity,agreed_unit_price,
                    accepted_quantity,reserved_quantity,reason,accepted_name,accepted_unit_price,observed_unit_price)
                VALUES (?,0,?,?,?,?,?,NULL,?,?,NULL)
                """, id, product, quantity, price, quantity, quantity, name, price);
        jdbc.update("UPDATE product_stock SET reserved_quantity = reserved_quantity + ? WHERE id = ?", quantity, product);
    }
}
