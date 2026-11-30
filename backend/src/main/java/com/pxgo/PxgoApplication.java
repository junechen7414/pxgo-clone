package com.pxgo;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** 後端啟動入口；本機試跑工具僅在明確啟用 local-dev 時開放。 */
@SpringBootApplication
public class PxgoApplication {
    /** 供 Spring 建立根設定；執行應用請使用 {@link #main(String[])}。 */
    public PxgoApplication() {
    }


    /**
     * 啟動 Spring 管理的 HTTP 與資料庫生命週期。
     *
     * @param args Spring Boot 啟動參數，不應放入真實個資或秘密
     */
    public static void main(String[] args) {
        SpringApplication.run(PxgoApplication.class, args);
    }
}
