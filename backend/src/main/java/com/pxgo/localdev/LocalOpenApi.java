package com.pxgo.localdev;

import java.util.ArrayList;
import java.util.List;

import io.swagger.v3.oas.models.media.Schema;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * 修正目前 swagger-core 對 nullable enum 的產生結果，不改變實際 JSON 或另存規格。
 * JSON Schema 的 enum 即使 type 允許 null，仍必須將 null 列為合法值。
 */
@Configuration(proxyBeanMethods = false)
@Profile("local-dev")
class LocalOpenApi {
    /**
     * 保留從 Java enum 產生的原因清單，只補受理成功時實際回傳的 null。
     * 不重複手寫原因值，避免 enum 新增項目後文件失去同步。
     *
     * @return 只作用於首次受理原因欄位的小型文件修正
     */
    @Bean
    OpenApiCustomizer nullableAcceptanceReason() {
        return document -> {
            Schema<?> item = document.getComponents().getSchemas().get("PurchaseReceiptItem");
            Schema<?> reason = item.getProperties().get("reason");
            includeNull(reason);
        };
    }

    private <T> void includeNull(Schema<T> schema) {
        List<T> values = new ArrayList<>(schema.getEnum());
        if (!values.contains(null)) {
            values.add(null);
        }
        schema.setEnum(values);
    }
}
