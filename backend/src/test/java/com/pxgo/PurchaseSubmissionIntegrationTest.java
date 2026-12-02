package com.pxgo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import com.pxgo.dto.PurchaseReceipt;
import com.pxgo.dto.PurchaseRequest;
import com.pxgo.service.Purchasing;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import tools.jackson.databind.json.JsonMapper;

class PurchaseSubmissionIntegrationTest {
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Test
    void preservesOriginalAcceptanceReplaysAndOwnershipAcrossRestart(@TempDir Path directory) throws Exception {
        var url = url(directory);
        var key = UUID.randomUUID();
        var request = request(item(101, 4, 80), item(102, 3, 60), item(103, 1, 45),
                item(104, 1, 85), item(999, 1, 10));
        PurchaseReceipt receipt;
        try (var context = start(url)) {
            var purchasing = context.getBean(Purchasing.class);
            var jdbc = jdbc(context);
            assertThatThrownBy(() -> purchasing.submit(1, UUID.randomUUID(),
                    request(item(101, 1, 80), item(101, 2, 80))))
                    .isInstanceOf(Purchasing.Rejected.class).hasMessage("DUPLICATE_PRODUCT");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isZero();
            var first = purchasing.submit(1, key, request);
            assertThat(first.created()).isTrue();
            receipt = first.receipt();
            assertThat(receipt.items()).extracting(PurchaseReceipt.Item::acceptedQuantity)
                    .containsExactly(4, 0, 0, 0, 0);
            assertThat(receipt.items().subList(1, 5)).extracting(PurchaseReceipt.Item::reason)
                    .containsExactly(PurchaseReceipt.Reason.INSUFFICIENT_STOCK, PurchaseReceipt.Reason.NOT_SALEABLE,
                            PurchaseReceipt.Reason.PRICE_CHANGED, PurchaseReceipt.Reason.PRODUCT_NOT_FOUND);
            assertThat(receipt.items().get(0).acceptedName()).isEqualTo("示範白米");
            assertThat(receipt.items().get(0).acceptedUnitPrice()).isEqualTo(80);
            assertThat(receipt.items().get(3).observedUnitPrice()).isEqualTo(90);
            assertThat(jdbc.queryForObject("SELECT reserved_quantity FROM product_stock WHERE id = 101", Integer.class))
                    .isEqualTo(4);
            jdbc.update("UPDATE product_stock SET unit_price = 100, name = 'changed', saleable = FALSE WHERE id = 101");
            jdbc.update("UPDATE product_stock SET book_quantity = 100 WHERE id = 102");
            jdbc.update("UPDATE buyer SET enabled = FALSE WHERE id = 1");
            var reordered = request(request.items().reversed().toArray(PurchaseRequest.Item[]::new));
            var replay = purchasing.submit(1, key, reordered);
            assertThat(replay.created()).isFalse();
            assertThat(replay.receipt()).isEqualTo(receipt);
            assertThat(purchasing.get(1, receipt.id())).isEqualTo(receipt);
            assertThatThrownBy(() -> purchasing.get(2, receipt.id()))
                    .isInstanceOf(Purchasing.Rejected.class).hasMessage("SUBMISSION_NOT_FOUND");
            assertThatThrownBy(() -> purchasing.submit(1, UUID.randomUUID(), request))
                    .isInstanceOf(Purchasing.Rejected.class).hasMessage("BUYER_INELIGIBLE");
            assertThatThrownBy(() -> purchasing.submit(1, key, request(item(101, 1, 80))))
                    .isInstanceOf(Purchasing.Rejected.class).hasMessage("SUBMISSION_CONTENT_CONFLICT");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isEqualTo(1);
        }
        try (var context = start(url)) {
            var purchasing = context.getBean(Purchasing.class);
            assertThat(purchasing.submit(1, key, request).receipt()).isEqualTo(receipt);
            assertThat(purchasing.get(1, receipt.id())).isEqualTo(receipt);
            var jdbc = jdbc(context);
            assertThat(jdbc.queryForObject("SELECT unit_price FROM product_stock WHERE id = 101", Integer.class)).isEqualTo(100);
            assertThat(jdbc.queryForObject("SELECT reserved_quantity FROM product_stock WHERE id = 101", Integer.class))
                    .isEqualTo(4); // Fixtures did not replenish or reset it on restart.
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM local_fixture_installation", Integer.class)).isEqualTo(1);
        }
    }

    @Test
    void commitsFullAndAllExcludedResultsAndRollsBackAfterARealFlush(@TempDir Path directory) {
        try (var context = start(url(directory))) {
            var purchasing = context.getBean(Purchasing.class);
            var jdbc = jdbc(context);
            var transactions = new TransactionTemplate(context.getBean(PlatformTransactionManager.class));
            var key = UUID.randomUUID();
            var request = request(item(101, 2, 80), item(102, 1, 60));
            assertThatThrownBy(() -> transactions.executeWithoutResult(status -> {
                purchasing.submit(1, key, request); // module flushes SQL, but outer transaction has not committed.
                assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isEqualTo(1);
                assertThat(jdbc.queryForObject("SELECT reserved_quantity FROM product_stock WHERE id = 101", Integer.class))
                        .isEqualTo(2);
                throw new IllegalStateException("test rollback after flush");
            })).isInstanceOf(IllegalStateException.class).hasMessage("test rollback after flush");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isZero();
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission_item", Integer.class)).isZero();
            assertThat(jdbc.queryForObject("SELECT SUM(reserved_quantity) FROM product_stock", Integer.class)).isZero();
            var receipt = purchasing.submit(1, key, request).receipt();
            assertThat(receipt.items()).extracting(PurchaseReceipt.Item::acceptedQuantity).containsExactly(2, 1);
            var excluded = purchasing.submit(1, UUID.randomUUID(), request(item(999, 1, 10))).receipt();
            assertThat(excluded.items().getFirst().reason()).isEqualTo(PurchaseReceipt.Reason.PRODUCT_NOT_FOUND);
            assertThat(purchasing.get(1, excluded.id())).isEqualTo(excluded);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isEqualTo(2);
        }
    }

    @Test
    void exposesCreateReplayGetAndStrictCustomHttpErrors(@TempDir Path directory) throws Exception {
        try (var context = start(url(directory)); var client = HttpClient.newHttpClient()) {
            String key = "413123e6-0f2c-4ebe-9cd7-fca07bea43bb";
            var payload = """
                    {"items":[{"productId":101,"quantity":2,"agreedUnitPrice":80}]}
                    """;
            var created = post(context, client, key, payload);
            assertThat(created.statusCode()).isEqualTo(201);
            var receipt = JSON.readTree(created.body());
            assertThat(created.body()).doesNotContain("\"currency\"");
            assertThat(receipt.has("currency")).isFalse();
            assertThat(receipt.size()).isEqualTo(3); // Only id, submittedAt and items.
            assertThat(receipt.path("items").get(0).path("acceptedQuantity").asInt()).isEqualTo(2);
            assertThat(created.headers().firstValue("Location")).contains("/api/purchase-submissions/" + receipt.path("id").asString());
            UUID receiptId = UUID.fromString(receipt.path("id").asString());
            assertThat(receiptId).isNotEqualTo(UUID.fromString(key));
            assertThat(jdbc(context).queryForObject("""
                    SELECT submission_key FROM purchase_submission WHERE id = ? AND buyer_id = 1
                    """, UUID.class, receiptId)).isEqualTo(UUID.fromString(key));
            var replay = post(context, client, key, payload);
            assertThat(replay.statusCode()).isEqualTo(200);
            assertThat(replay.body()).doesNotContain("\"currency\"");
            assertThat(JSON.readTree(replay.body())).isEqualTo(receipt);
            var get = client.send(HttpRequest.newBuilder(URI.create(base(context) + "/" + receipt.path("id").asString()))
                    .header("Buyer-Id", "2").GET().build(), HttpResponse.BodyHandlers.ofString());
            assertThat(get.statusCode()).isEqualTo(200); // A forged buyer header cannot switch the configured identity.
            assertThat(get.body()).doesNotContain("\"currency\"");
            assertThat(JSON.readTree(get.body())).isEqualTo(receipt);
            assertThat(jdbc(context).queryForObject("SELECT reserved_quantity FROM product_stock WHERE id = 101",
                    Integer.class)).isEqualTo(2);
            assertThat(jdbc(context).queryForObject("SELECT submission_key FROM purchase_submission WHERE id = ?",
                    UUID.class, receiptId)).isEqualTo(UUID.fromString(key));
            var conflict = post(context, client, key, payload.replace("\"quantity\":2", "\"quantity\":1"));
            assertError(conflict, 409, "SUBMISSION_CONTENT_CONFLICT");
            for (var invalid : List.of(payload.replace("\"quantity\":2", "\"quantity\":1.5"),
                    payload.replace("\"quantity\":2", "\"quantity\":\"2\""),
                    payload.replace("\"quantity\":2", "\"quantity\":2147483648"),
                    payload.replace("\"quantity\":2", "\"quantity\":0"),
                    payload.replace("\"quantity\":2", "\"quantity\":null"),
                    payload.replace("80", "80.0"), payload.replace("{\"items\"", "{\"productsUnique\":true,\"items\""),
                    payload.replace("{\"items\"", "{\"buyerId\":2,\"items\""),
                    "{\"items\":[]}", "{\"items\":[null]}", "{}")) {
                assertError(post(context, client, UUID.randomUUID().toString(), invalid), 400, "INVALID_REQUEST");
            }
            assertError(post(context, client, "not-a-uuid", payload), 400, "INVALID_REQUEST");
            assertError(post(context, client, UUID.randomUUID().toString(),
                    "{\"items\":[{\"productId\":101,\"quantity\":1,\"agreedUnitPrice\":80},"
                            + "{\"productId\":101,\"quantity\":1,\"agreedUnitPrice\":80}]}"), 400, "INVALID_REQUEST");
            var missing = client.send(HttpRequest.newBuilder(URI.create(base(context) + "/" + UUID.randomUUID())).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            assertError(missing, 404, "SUBMISSION_NOT_FOUND");
            var missingHeader = client.send(HttpRequest.newBuilder(URI.create(base(context)))
                    .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(payload)).build(),
                    HttpResponse.BodyHandlers.ofString());
            assertError(missingHeader, 400, "INVALID_REQUEST");
            var unsupported = client.send(HttpRequest.newBuilder(URI.create(base(context)))
                    .header("Content-Type", "text/plain").header("Idempotency-Key", UUID.randomUUID().toString())
                    .POST(HttpRequest.BodyPublishers.ofString(payload)).build(), HttpResponse.BodyHandlers.ofString());
            assertThat(unsupported.statusCode()).isEqualTo(415);
            var method = client.send(HttpRequest.newBuilder(URI.create(base(context)))
                    .DELETE().build(), HttpResponse.BodyHandlers.ofString());
            assertThat(method.statusCode()).isEqualTo(405);
            assertThat(method.headers().firstValue("Allow")).hasValueSatisfying(allow -> assertThat(allow).contains("POST"));
            var oversized = new PurchaseRequest(java.util.stream.IntStream.rangeClosed(1, 101)
                    .mapToObj(id -> item(id, 1, 80)).toList());
            assertError(post(context, client, UUID.randomUUID().toString(), JSON.writeValueAsString(oversized)),
                    400, "INVALID_REQUEST");
            assertThat(jdbc(context).queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isEqualTo(1);
            var someoneElses = context.getBean(Purchasing.class).submit(2, UUID.randomUUID(), request(item(102, 1, 60)));
            var forbiddenReceipt = client.send(HttpRequest.newBuilder(URI.create(base(context) + "/"
                    + someoneElses.receipt().id())).GET().build(), HttpResponse.BodyHandlers.ofString());
            assertError(forbiddenReceipt, 404, "SUBMISSION_NOT_FOUND");
            jdbc(context).update("UPDATE buyer SET enabled = FALSE WHERE id = 1");
            assertError(post(context, client, UUID.randomUUID().toString(), payload), 403, "BUYER_INELIGIBLE");
            var disabledReplay = post(context, client, key, payload);
            assertThat(disabledReplay.statusCode()).isEqualTo(200);
            assertThat(JSON.readTree(disabledReplay.body())).isEqualTo(receipt);
        }
    }

    private ConfigurableApplicationContext start(String jdbcUrl) {
        return new SpringApplicationBuilder(PxgoApplication.class).run("--spring.profiles.active=local-dev",
                "--spring.datasource.url=" + jdbcUrl, "--server.port=0");
    }

    private String url(Path directory) {
        return "jdbc:h2:file:" + directory.resolve("pxgo").toAbsolutePath().toString().replace('\\', '/')
                + ";DB_CLOSE_ON_EXIT=FALSE";
    }

    private JdbcTemplate jdbc(ConfigurableApplicationContext context) {
        return new JdbcTemplate(context.getBean(DataSource.class));
    }

    private PurchaseRequest request(PurchaseRequest.Item... items) {
        return new PurchaseRequest(List.of(items));
    }

    private PurchaseRequest.Item item(int product, int quantity, int price) {
        return new PurchaseRequest.Item(product, quantity, price);
    }

    private String base(ConfigurableApplicationContext context) {
        return "http://127.0.0.1:" + context.getEnvironment().getRequiredProperty("local.server.port")
                + "/api/purchase-submissions";
    }

    private HttpResponse<String> post(ConfigurableApplicationContext context, HttpClient client, String key, String body)
            throws Exception {
        return client.send(HttpRequest.newBuilder(URI.create(base(context))).header("Content-Type", "application/json")
                .header("Idempotency-Key", key).POST(HttpRequest.BodyPublishers.ofString(body)).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private void assertError(HttpResponse<String> response, int status, String code) {
        assertThat(response.statusCode()).as(response.body()).isEqualTo(status);
        var body = JSON.readTree(response.body());
        assertThat(body.path("code").asString()).isEqualTo(code);
        assertThat(body.has("message")).isTrue();
        assertThat(response.body()).doesNotContain("jdbc:", ".mv.db", "stackTrace", "org.springframework");
    }
}
