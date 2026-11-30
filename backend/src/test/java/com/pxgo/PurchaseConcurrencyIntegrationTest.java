package com.pxgo;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.sql.Connection;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import com.pxgo.dto.PurchaseRequest;
import com.pxgo.service.Purchasing;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;

import tools.jackson.databind.json.JsonMapper;

class PurchaseConcurrencyIntegrationTest {
    @Test
    void overlappingSameBuyerRetriesProduceOneAcceptanceAndOneReservation(@TempDir Path directory) throws Exception {
        try (var context = start(directory); var workers = Executors.newFixedThreadPool(2);
                var blocker = context.getBean(DataSource.class).getConnection()) {
            var purchasing = context.getBean(Purchasing.class);
            var jdbc = jdbc(context);
            var key = UUID.randomUUID();
            var request = request(item(101, 4, 80));
            lock(blocker, "buyer", 1);
            var started = new CountDownLatch(2);
            Future<Purchasing.Submission> first = workers.submit(() -> {
                started.countDown();
                return purchasing.submit(1, key, request);
            });
            Future<Purchasing.Submission> second = workers.submit(() -> {
                started.countDown();
                return purchasing.submit(1, key, request);
            });
            assertThat(started.await(2, TimeUnit.SECONDS)).isTrue();
            awaitBlocked(jdbc, 2);
            blocker.commit();
            var results = List.of(first.get(8, TimeUnit.SECONDS), second.get(8, TimeUnit.SECONDS));
            assertThat(results).filteredOn(Purchasing.Submission::created).hasSize(1);
            assertThat(results.get(0).receipt()).isEqualTo(results.get(1).receipt());
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT reserved_quantity FROM product_stock WHERE id = 101", Integer.class))
                    .isEqualTo(4);
            assertReconciled(jdbc);
        }
    }

    @Test
    void differentBuyersCompeteForWholeQuantityWithoutOverselling(@TempDir Path directory) throws Exception {
        try (var context = start(directory); var workers = Executors.newFixedThreadPool(2);
                var blocker = context.getBean(DataSource.class).getConnection()) {
            var purchasing = context.getBean(Purchasing.class);
            var jdbc = jdbc(context);
            jdbc.update("UPDATE product_stock SET book_quantity = 5 WHERE id = 101");
            lock(blocker, "product_stock", 101);
            var key = UUID.randomUUID(); // Scope is buyer+key, not a global key.
            var first = workers.submit(() -> purchasing.submit(1, key, request(item(101, 4, 80))));
            var second = workers.submit(() -> purchasing.submit(2, key, request(item(101, 4, 80))));
            awaitBlocked(jdbc, 2);
            blocker.commit();
            var quantities = List.of(first.get(8, TimeUnit.SECONDS).receipt().items().getFirst().acceptedQuantity(),
                    second.get(8, TimeUnit.SECONDS).receipt().items().getFirst().acceptedQuantity());
            assertThat(quantities).containsExactlyInAnyOrder(4, 0);
            assertThat(jdbc.queryForObject("SELECT book_quantity - reserved_quantity FROM product_stock WHERE id = 101",
                    Integer.class)).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isEqualTo(2);
            assertThat(jdbc.queryForObject("""
                    SELECT COUNT(*) FROM purchase_submission_item WHERE reason = 'INSUFFICIENT_STOCK'
                    """, Integer.class)).isEqualTo(1);
            assertReconciled(jdbc);
        }
    }

    @Test
    void readsPriceAndStockAfterLockAcquisitionAndUsesDeterministicLockOrder(@TempDir Path directory) throws Exception {
        try (var context = start(directory); var workers = Executors.newFixedThreadPool(2);
                var blocker = context.getBean(DataSource.class).getConnection()) {
            var purchasing = context.getBean(Purchasing.class);
            var jdbc = jdbc(context);
            lock(blocker, "product_stock", 101);
            try (var statement = blocker.createStatement()) {
                statement.executeUpdate("UPDATE product_stock SET unit_price = 81 WHERE id = 101");
            }
            var waiting = workers.submit(() -> purchasing.submit(1, UUID.randomUUID(), request(item(101, 1, 80))));
            awaitBlocked(jdbc, 1);
            blocker.commit();
            var observed = waiting.get(8, TimeUnit.SECONDS).receipt().items().getFirst();
            assertThat(observed.acceptedQuantity()).isZero();
            assertThat(observed.observedUnitPrice()).isEqualTo(81);

            // Both requests must block on 101 before either takes 102, despite reversed input.
            lock(blocker, "product_stock", 101);
            var first = workers.submit(() -> purchasing.submit(1, UUID.randomUUID(),
                    request(item(102, 1, 60), item(101, 1, 81))));
            var second = workers.submit(() -> purchasing.submit(2, UUID.randomUUID(),
                    request(item(101, 1, 81), item(102, 1, 60))));
            awaitBlocked(jdbc, 2);
            try (var other = context.getBean(DataSource.class).getConnection()) {
                lock(other, "product_stock", 102); // Proves the reversed request did not take 102 first.
                other.rollback();
            }
            blocker.commit();
            assertThat(first.get(8, TimeUnit.SECONDS).receipt().items()).allSatisfy(item ->
                    assertThat(item.acceptedQuantity()).isEqualTo(1));
            assertThat(second.get(8, TimeUnit.SECONDS).receipt().items()).allSatisfy(item ->
                    assertThat(item.acceptedQuantity()).isEqualTo(1));
            assertReconciled(jdbc);

            lock(blocker, "product_stock", 101);
            try (var statement = blocker.createStatement()) {
                statement.executeUpdate("UPDATE product_stock SET book_quantity = reserved_quantity WHERE id = 101");
            }
            var stockWaiter = workers.submit(() -> purchasing.submit(1, UUID.randomUUID(), request(item(101, 1, 81))));
            awaitBlocked(jdbc, 1);
            blocker.commit();
            assertThat(stockWaiter.get(8, TimeUnit.SECONDS).receipt().items().getFirst().reason().name())
                    .isEqualTo("INSUFFICIENT_STOCK");
            assertReconciled(jdbc);
        }
    }

    @Test
    void reportsLockTimeoutAsRetryableHttpFailureThenRecoversWithSameKey(@TempDir Path directory) throws Exception {
        try (var context = start(directory); var client = HttpClient.newHttpClient();
                var blocker = context.getBean(DataSource.class).getConnection()) {
            var jdbc = jdbc(context);
            var key = UUID.randomUUID().toString();
            var port = context.getEnvironment().getRequiredProperty("local.server.port");
            var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/purchase-submissions"))
                    .timeout(Duration.ofSeconds(10)).header("Content-Type", "application/json")
                    .header("Idempotency-Key", key).POST(HttpRequest.BodyPublishers.ofString("""
                            {"items":[{"productId":101,"quantity":1,"agreedUnitPrice":80}]}
                            """)).build();
            lock(blocker, "product_stock", 101);
            long before = System.nanoTime();
            var waiting = client.sendAsync(request, HttpResponse.BodyHandlers.ofString());
            awaitBlocked(jdbc, 1);
            var failed = waiting.get(8, TimeUnit.SECONDS);
            var elapsed = Duration.ofNanos(System.nanoTime() - before);
            assertThat(elapsed).isLessThan(Duration.ofSeconds(8));
            assertThat(failed.statusCode()).as(failed.body()).isEqualTo(503);
            assertThat(JsonMapper.builder().build().readTree(failed.body()).path("code").asString())
                    .isEqualTo("PURCHASING_TEMPORARILY_UNAVAILABLE");
            assertThat(failed.body()).doesNotContain("jdbc:", ".mv.db", "SELECT", "org.hibernate");
            blocker.rollback();
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM purchase_submission", Integer.class)).isZero();
            assertThat(jdbc.queryForObject("SELECT SUM(reserved_quantity) FROM product_stock", Integer.class)).isZero();
            var recovered = client.send(request, HttpResponse.BodyHandlers.ofString());
            assertThat(recovered.statusCode()).as(recovered.body()).isEqualTo(201);
            assertReconciled(jdbc);
        }
    }

    private ConfigurableApplicationContext start(Path directory) {
        var url = "jdbc:h2:file:" + directory.resolve("pxgo").toAbsolutePath().toString().replace('\\', '/')
                + ";DB_CLOSE_ON_EXIT=FALSE";
        return new SpringApplicationBuilder(PxgoApplication.class).run("--spring.profiles.active=local-dev",
                "--spring.datasource.url=" + url, "--server.port=0");
    }

    private JdbcTemplate jdbc(ConfigurableApplicationContext context) {
        return new JdbcTemplate(context.getBean(DataSource.class));
    }

    private void lock(Connection connection, String table, int id) throws Exception {
        connection.setAutoCommit(false);
        try (var statement = connection.prepareStatement("SELECT id FROM " + table + " WHERE id = ? FOR UPDATE")) {
            statement.setInt(1, id);
            try (var rows = statement.executeQuery()) {
                assertThat(rows.next()).isTrue();
            }
        }
    }

    private void awaitBlocked(JdbcTemplate observer, int expected) {
        long deadline = System.nanoTime() + Duration.ofMillis(1500).toNanos();
        int count;
        do {
            count = observer.queryForObject("""
                    SELECT COUNT(*) FROM INFORMATION_SCHEMA.SESSIONS
                    WHERE BLOCKER_ID IS NOT NULL AND BLOCKER_ID <> 0
                    """, Integer.class);
            if (count >= expected) {
                return;
            }
            Thread.yield();
        } while (System.nanoTime() < deadline);
        assertThat(count).as("actual blocked DB sessions before releasing the test lock").isGreaterThanOrEqualTo(expected);
    }

    private void assertReconciled(JdbcTemplate jdbc) {
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM product_stock p
                WHERE p.reserved_quantity <> (SELECT COALESCE(SUM(i.reserved_quantity), 0)
                    FROM purchase_submission_item i WHERE i.product_id = p.id)
                OR p.reserved_quantity < 0 OR p.reserved_quantity > p.book_quantity
                """, Integer.class)).isZero();
    }

    private PurchaseRequest request(PurchaseRequest.Item... items) {
        return new PurchaseRequest(List.of(items));
    }

    private PurchaseRequest.Item item(int product, int quantity, int price) {
        return new PurchaseRequest.Item(product, quantity, price);
    }
}
