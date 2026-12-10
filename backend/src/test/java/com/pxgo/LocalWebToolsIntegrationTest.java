package com.pxgo;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.sql.Connection;
import java.time.Duration;
import java.util.regex.Pattern;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.web.util.HtmlUtils;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@ExtendWith(OutputCaptureExtension.class)
class LocalWebToolsIntegrationTest {
    private static final JsonMapper JSON = JsonMapper.builder().build();

    @Test
    void generatesTheActualPurchaseContractAndServesLocalWebTools(@TempDir Path directory,
            CapturedOutput output) throws Exception {
        try (var context = start(directory, true); var client = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NORMAL).build()) {
            HttpResponse<String> response = get(context, client, "/v3/api-docs");
            assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
            JsonNode document = JSON.readTree(response.body());
            JsonNode paths = document.path("paths");
            assertThat(paths.size()).isEqualTo(5);
            JsonNode pickingList = paths.path("/api/store/picking-requests").path("get");
            JsonNode pickingDetail = paths.path("/api/store/picking-requests/{id}").path("get");
            assertThat(pickingList.path("responses").path("200").path("content").path("application/json")
                    .path("schema").path("$ref").asString()).endsWith("/StorePickingList");
            assertThat(pickingDetail.path("responses").path("200").path("content").path("application/json")
                    .path("schema").path("$ref").asString()).endsWith("/StorePickingDetail");
            assertThat(pickingList.path("responses").has("400")).isTrue();
            assertThat(pickingDetail.path("responses").has("404")).isTrue();
            assertThat(pickingList.path("responses").path("200").path("headers").has("Cache-Control")).isTrue();
            JsonNode post = paths.path("/api/purchase-submissions").path("post");
            JsonNode lookup = paths.path("/api/purchase-submissions/{id}").path("get");
            JsonNode products = paths.path("/api/products").path("get");
            assertThat(post.isMissingNode()).isFalse();
            assertThat(lookup.isMissingNode()).isFalse();
            assertThat(products.isMissingNode()).isFalse();
            assertThat(products.path("responses").path("200").path("content").path("application/json")
                    .path("schema").path("$ref").asString()).endsWith("/ProductList");
            assertThat(products.path("responses").path("200").path("headers").has("Cache-Control")).isTrue();
            assertThat(post.path("responses").path("201").path("headers").has("Location")).isTrue();
            for (String status : new String[] { "200", "201" }) {
                assertThat(post.path("responses").path(status).path("content").path("application/json")
                        .path("schema").path("$ref").asString()).endsWith("/PurchaseReceipt");
            }
            assertThat(lookup.path("responses").path("200").path("content").path("application/json")
                    .path("schema").path("$ref").asString()).endsWith("/PurchaseReceipt");
            assertThat(lookup.path("responses").has("404")).isTrue();
            JsonNode key = post.path("parameters").get(0);
            assertThat(key.path("name").asString()).isEqualTo("Idempotency-Key");
            assertThat(key.path("in").asString()).isEqualTo("header");
            assertThat(key.path("required").asBoolean()).isTrue();
            assertThat(key.path("schema").path("format").asString()).isEqualTo("uuid");
            assertThat(key.path("schema").path("pattern").asString()).isNotBlank();
            assertThat(post.path("parameters").size()).isEqualTo(2);
            JsonNode scope = post.path("parameters").get(1);
            assertThat(scope.path("name").asString()).isEqualTo("Local-Development-Scope");
            assertThat(scope.path("in").asString()).isEqualTo("header");
            assertThat(scope.path("required").asBoolean(true)).isFalse();
            assertThat(scope.path("schema").path("format").asString()).isEqualTo("uuid");
            assertThat(scope.path("schema").path("pattern").asString()).isNotBlank();
            assertThat(post.path("responses").path("409").path("description").asString())
                    .contains("SUBMISSION_CONTENT_CONFLICT", "LOCAL_DEVELOPMENT_CONTEXT_CHANGED");
            JsonNode schemas = document.path("components").path("schemas");
            JsonNode productList = schemas.path("ProductList");
            assertThat(productList.path("properties").size()).isEqualTo(2);
            assertThat(productList.path("properties").path("context").path("$ref").asString())
                    .endsWith("/ProductListContext");
            assertThat(productList.path("properties").path("items").path("items").path("$ref").asString())
                    .endsWith("/ProductListItem");
            assertThat(productList.path("required").toString()).contains("\"context\"", "\"items\"");
            JsonNode productContext = schemas.path("ProductListContext");
            assertThat(productContext.path("properties").size()).isEqualTo(2);
            assertThat(productContext.path("properties").path("buyerId").path("type").asString()).isEqualTo("integer");
            assertThat(productContext.path("properties").path("scopeToken").path("format").asString()).isEqualTo("uuid");
            assertThat(productContext.path("required").toString()).contains("\"buyerId\"", "\"scopeToken\"");
            JsonNode productItem = schemas.path("ProductListItem");
            assertThat(productItem.path("properties").size()).isEqualTo(4); // availableQuantity is the only stock-derived field.
            assertThat(productItem.path("properties").path("productId").path("type").asString()).isEqualTo("integer");
            assertThat(productItem.path("properties").path("name").path("type").asString()).isEqualTo("string");
            assertThat(productItem.path("properties").path("unitPrice").path("type").asString()).isEqualTo("integer");
            JsonNode availableQuantity = productItem.path("properties").path("availableQuantity");
            assertThat(availableQuantity.path("type").asString()).isEqualTo("integer");
            assertThat(availableQuantity.has("minimum")).isTrue();
            assertThat(availableQuantity.path("minimum").asInt()).isZero();
            assertThat(availableQuantity.path("maximum").asInt()).isEqualTo(Integer.MAX_VALUE);
            assertThat(productItem.path("required").toString())
                    .contains("\"productId\"", "\"name\"", "\"unitPrice\"", "\"availableQuantity\"");
            JsonNode examples = post.path("requestBody").path("content").path("application/json").path("examples");
            assertThat(examples.size()).isEqualTo(2);
            JsonNode ordinary = examples.path("ordinaryPurchase");
            assertThat(ordinary.path("description").asString()).contains("新的 UUID");
            assertThat(ordinary.path("value").path("items").toString()).isEqualTo(
                    "[{\"productId\":101,\"quantity\":2,\"agreedUnitPrice\":80},"
                            + "{\"productId\":102,\"quantity\":1,\"agreedUnitPrice\":60}]");
            JsonNode mixed = examples.path("mixedValidation");
            assertThat(mixed.path("description").asString()).contains("新的 UUID", "INSUFFICIENT_STOCK", "NOT_SALEABLE",
                    "PRICE_CHANGED", "PRODUCT_NOT_FOUND");
            assertThat(mixed.path("value").path("items").toString()).isEqualTo(
                    "[{\"productId\":101,\"quantity\":2,\"agreedUnitPrice\":80},"
                            + "{\"productId\":102,\"quantity\":3,\"agreedUnitPrice\":60},"
                            + "{\"productId\":103,\"quantity\":1,\"agreedUnitPrice\":45},"
                            + "{\"productId\":104,\"quantity\":1,\"agreedUnitPrice\":85},"
                            + "{\"productId\":999,\"quantity\":1,\"agreedUnitPrice\":1}]");
            JsonNode request = schemas.path("PurchaseRequest");
            assertThat(request.path("additionalProperties").asBoolean(true)).isFalse();
            assertThat(request.path("properties").size()).isEqualTo(1);
            JsonNode items = request.path("properties").path("items");
            assertThat(items.path("minItems").asInt()).isEqualTo(1);
            assertThat(items.path("maxItems").asInt()).isEqualTo(100);
            JsonNode input = schemas.path("PurchaseRequestItem");
            assertThat(input.path("properties").size()).isEqualTo(3);
            for (String field : new String[] { "productId", "quantity", "agreedUnitPrice" }) {
                JsonNode property = input.path("properties").path(field);
                assertThat(property.path("type").asString()).isEqualTo("integer");
                assertThat(property.path("minimum").asInt()).isEqualTo(1);
                assertThat(property.path("maximum").asInt()).isEqualTo(Integer.MAX_VALUE);
                assertThat(input.path("required").toString()).contains("\"" + field + "\"");
            }
            JsonNode receipt = schemas.path("PurchaseReceipt").path("properties");
            assertThat(receipt.has("currency")).isFalse();
            assertThat(receipt.size()).isEqualTo(3);
            JsonNode receiptItem = schemas.path("PurchaseReceiptItem").path("properties");
            assertThat(receiptItem.has("reservedQuantity")).isFalse();
            assertThat(receiptItem.path("acceptedName").path("type").toString()).contains("null");
            JsonNode reason = receiptItem.path("reason");
            assertThat(reason.path("type").toString()).contains("\"null\"");
            JsonNode allowedReasons = reason.path("enum");
            assertThat(allowedReasons.size()).isEqualTo(5); // Four generated reasons and actual JSON null.
            assertThat(allowedReasons.get(allowedReasons.size() - 1).isNull()).isTrue();
            assertThat(allowedReasons.toString()).contains("PRODUCT_NOT_FOUND", "NOT_SALEABLE", "PRICE_CHANGED", "INSUFFICIENT_STOCK");
            assertThat(schemas.has("ApiError")).isTrue();
            assertThat(schemas.path("ApiError").path("properties").path("code").path("enum").toString())
                    .contains("LOCAL_DEVELOPMENT_CONTEXT_CHANGED", "PICKING_REQUEST_NOT_FOUND");
            assertThat(response.body()).doesNotContain("productsUnique", "ProductStock", "PurchaseSubmission\"", "\"currency\"");
            assertThat(post.path("requestBody").toString()).doesNotContain("\"currency\"");
            assertThat(post.path("responses").toString()).doesNotContain("\"currency\"");
            assertThat(lookup.toString()).doesNotContain("\"currency\"");
            HttpResponse<String> yaml = get(context, client, "/v3/api-docs.yaml");
            assertThat(yaml.statusCode()).isEqualTo(200);
            assertThat(yaml.body()).doesNotContainPattern("(?im)^\\s*currency\\s*:");
            HttpResponse<String> ui = get(context, client, "/swagger-ui.html");
            assertThat(ui.statusCode()).isEqualTo(200);
            assertThat(ui.body()).contains("swagger-ui");
            HttpResponse<String> console = get(context, client, "/h2-console/");
            assertThat(console.statusCode()).as(console.body()).isEqualTo(200);
            assertThat(console.body()).containsIgnoringCase("H2 Console");
            HttpResponse<String> missing = get(context, client,
                    "/api/purchase-submissions/" + java.util.UUID.randomUUID());
            assertThat(missing.statusCode()).isEqualTo(404);
            assertThat(output.getOut()).doesNotContain(":: Spring Boot ::");
            assertThat(output.getOut()).contains("HikariPool-", "Started", "org.hibernate.SQL");
            assertThat(output.getOut()).containsPattern("(?m)^[ \\t]+select[ \\t]*\\R[ \\t]+");
            assertThat(context.getEnvironment().getProperty("spring.jpa.show-sql", Boolean.class, false)).isFalse();
        }
    }

    @Test
    void prefillsTheNativeLoginWithTheCurrentExplicitFileWithoutConnecting(@TempDir Path directory) throws Exception {
        Path database = directory.resolve("中文 console space/pxgo").toAbsolutePath();
        String configuredUrl = "jdbc:h2:file:" + database.toString().replace('\\', '/') + ";DB_CLOSE_ON_EXIT=FALSE";
        try (var context = new SpringApplicationBuilder(PxgoApplication.class).run(
                "--spring.profiles.active=local-dev", "--spring.datasource.url=" + configuredUrl,
                "--server.port=0", "--spring.datasource.hikari.maximum-pool-size=2");
                var client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
                        .followRedirects(HttpClient.Redirect.NORMAL).build();
                var first = context.getBean(DataSource.class).getConnection();
                var second = context.getBean(DataSource.class).getConnection()) {
            // Hold the full test-only pool, so background pool growth cannot masquerade as a Console connection.
            int sessionsBefore = sessionCount(first);
            assertThat(sessionsBefore).as("Both bounded pool connections exist before opening Console").isEqualTo(2);
            HttpResponse<String> entry = get(context, client, "/h2-console");
            assertThat(entry.statusCode()).as(entry.body()).isEqualTo(200);
            var redirect = Pattern.compile("location\\.href = '([^']+)'").matcher(entry.body());
            assertThat(redirect.find()).as("H2 native JavaScript redirect to login").isTrue();
            HttpResponse<String> login = client.send(HttpRequest.newBuilder(entry.uri().resolve(redirect.group(1)))
                    .timeout(Duration.ofSeconds(10)).GET().build(), HttpResponse.BodyHandlers.ofString());
            assertThat(login.statusCode()).as(login.body()).isEqualTo(200);
            String appUrl = context.getEnvironment().getRequiredProperty("spring.datasource.url");
            String expected = appUrl.substring(0, appUrl.indexOf(';')) + ";IFEXISTS=TRUE;DB_CLOSE_ON_EXIT=FALSE";
            assertThat(inputValue(login.body(), "url")).isEqualTo(expected);
            assertThat(inputValue(login.body(), "driver")).isEqualTo("org.h2.Driver");
            assertThat(inputValue(login.body(), "user")).isEqualTo("sa");
            assertThat(inputValue(login.body(), "password")).isEmpty();
            assertThat(login.body()).contains("name=\"login\"").doesNotContainPattern("(?i)<(?:frame|frameset)\\b");
            assertThat(sessionCount(first))
                    .as("Opening the login form does not add a Console connection").isEqualTo(sessionsBefore);
        }
    }

    @Test
    void leavesBrowserToolsUnavailableWithoutExplicitLocalDev(@TempDir Path directory, CapturedOutput output) throws Exception {
        try (var context = start(directory, false); var client = HttpClient.newHttpClient()) {
            for (String route : new String[] { "/swagger-ui.html", "/swagger-ui/index.html", "/v3/api-docs",
                    "/v3/api-docs.yaml", "/h2-console/" }) {
                assertThat(get(context, client, route).statusCode()).as(route).isEqualTo(404);
            }
            assertThat(context.containsBean("localH2Console")).isFalse();
            assertThat(context.getEnvironment().getProperty("logging.level.org.hibernate.SQL")).isNull();
            assertThat(output.getOut()).doesNotContain("org.hibernate.SQL");
        }
    }

    private int sessionCount(Connection connection) throws Exception {
        try (var statement = connection.createStatement();
                var rows = statement.executeQuery("SELECT COUNT(*) FROM information_schema.sessions")) {
            assertThat(rows.next()).isTrue();
            return rows.getInt(1);
        }
    }

    private String inputValue(String html, String name) {
        var input = Pattern.compile("<input\\b[^>]*\\bname=\"" + Pattern.quote(name)
                + "\"[^>]*\\bvalue=\"([^\"]*)\"").matcher(html);
        assertThat(input.find()).as("Native login input: %s", name).isTrue();
        return HtmlUtils.htmlUnescape(input.group(1));
    }

    private ConfigurableApplicationContext start(Path directory, boolean localDev) {
        String url = "jdbc:h2:file:" + directory.resolve("pxgo").toAbsolutePath().toString().replace('\\', '/')
                + ";DB_CLOSE_ON_EXIT=FALSE";
        var builder = new SpringApplicationBuilder(PxgoApplication.class);
        return localDev
                ? builder.run("--spring.profiles.active=local-dev", "--spring.datasource.url=" + url, "--server.port=0")
                : builder.run("--spring.datasource.url=" + url, "--server.port=0");
    }

    private HttpResponse<String> get(ConfigurableApplicationContext context, HttpClient client, String route)
            throws Exception {
        String port = context.getEnvironment().getRequiredProperty("local.server.port");
        return client.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + route)).GET().build(),
                HttpResponse.BodyHandlers.ofString());
    }
}
