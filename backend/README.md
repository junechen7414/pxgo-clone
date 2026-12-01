# pxgo-backend

Spring Boot **4.2.0**、Java **25**、Gradle Wrapper **9.6.1**；主資料庫為 **H2 embedded file**，使用 JPA／Flyway，不需要 DB 容器或獨立服務。

**只供本機合成資料使用，沒有真正認證，不得公開部署或放真實使用者資料。** 現在有商品讀取、送單受理與帳面保留，以及[本機 Angular 最小畫面](../frontend/README.md)；尚無揀貨、供應確認、取消／釋放或自動到期，不是可營運 MVP。

## 用瀏覽器試跑

從本 `backend/` 目錄啟動：

```powershell
.\gradlew.bat bootRun --args='--spring.profiles.active=local-dev'
```

或先建置，再跑 JAR：

```powershell
.\gradlew.bat bootJar
java -jar build/libs/pxgo-backend-0.0.1-SNAPSHOT.jar --spring.profiles.active=local-dev
```

IDE Run／Debug 可在該次啟動的程式參數加 `--spring.profiles.active=local-dev`。不要同時開 IDE、bootRun、JAR 使用同一資料檔／8081；Ctrl+C 或 IDE Stop 正常停止，不強殺。

`local-dev` 透過 `org.hibernate.SQL` 的 DEBUG logger 輸出排版後的 Hibernate SQL，參數仍顯示為 `?`；不另外開 `show-sql` 造成重複輸出，也不開參數值 TRACE。這不涵蓋 Flyway、fixture 的 JdbcTemplate SQL 或 Console 裡手動執行的查詢；一般模式不開這項開發日誌。

啟動後用瀏覽器開啟：

| 工具 | 位址 |
| --- | --- |
| Swagger UI／Try it out | http://127.0.0.1:8081/swagger-ui.html |
| 產生的 OpenAPI JSON／YAML | http://127.0.0.1:8081/v3/api-docs ／ http://127.0.0.1:8081/v3/api-docs.yaml |
| H2 Console | http://127.0.0.1:8081/h2-console |
| Health | http://127.0.0.1:8081/actuator/health |

**OpenAPI 是唯一的當前 HTTP 契約來源。** 欄位、狀態、錯誤、重試語意與範例以 Swagger 顯示的產生文件為準，不另外維護一份 Markdown／YAML 規格。

### Swagger UI

展開購買要求操作，按 **Try it out**；內附混合受理範例。先產生一個 UUID 填入必要 header，例如 PowerShell 執行 `[guid]::NewGuid().ToString()`。送出後可查看 HTTP 狀態、回應及 Location，再用回應 ID 試查詢。

重試同一購買意圖時保留 **相同 key 與內容**，不要再次產生 UUID；改內容或刻意再買才使用新 UUID。受理會保留庫存，重啟不補貨，且本階段尚無取消／釋放。試跑請用合成資料，不把受理結果當成供應保證。

Angular 會另外帶上本次啟動的本機 scope 防止換環境誤送；它不是認證，重啟即更換。Swagger 的這個 header 可省略，仍保留既有跨啟動重播能力；不要把新 scope 蓋到舊的未確認購買意圖。實際欄位／拒絕語意以產生的 OpenAPI 為準。

### H2 Console：後端保持執行

Console 在同一後端 JVM 中，可以一邊送單一邊查看同一份 embedded DB，不用停止後端，也不需 TCP 或 AUTO_SERVER。

登入欄位：

- Driver Class：`org.h2.Driver`
- JDBC URL：`jdbc:h2:file:~/.pxgo/local-dev/pxgo;IFEXISTS=TRUE;DB_CLOSE_ON_EXIT=FALSE`
- User Name：`sa`
- Password：留空

`~` 是執行後端 JVM 的使用者家目錄。若啟動時覆寫 datasource URL，Console 也要使用**同一個檔案的實際 URL**；保留 `IFEXISTS=TRUE`，避免路徑打錯時誤建空 DB。不要使用登入頁預設的 `jdbc:h2:mem:test`。

登入後，左側可展開 `PRODUCT_STOCK`、`PURCHASE_SUBMISSION`、`PURCHASE_SUBMISSION_ITEM`；可先執行：

```sql
SELECT id, name, unit_price, book_quantity, reserved_quantity,
       book_quantity - reserved_quantity AS available
FROM product_stock ORDER BY id;
```

帳面量包含保留量；送單受理只增加保留，不代表商品已售出。重播後不應多一份送單或多保留一次。

**Console 可執行任意 SQL，會繞過業務規則。** 僅限本機假資料；不要改正式／日常 DB、不要執行 SQL SHUTDOWN 或用刪檔處理錯誤。看完可 Logout；正常停止後端會關閉 Console。開發模式沒有登入安全保證，也不允許遠端 Console。

## local-dev 與資料

`local-dev` 不是每次啟動就重灌的資料腳本，而是明確選用的本機設定與 bean 集合：

1. 先檢查本機監聽與隔離 file DB。
2. Flyway 初始化／升級 schema，Hibernate validate。
3. 每個 context 啟動檢查安裝 marker；只有第一次且業務表空白才載入 `localdev/fixtures.sql`。
4. 資料、marker 與買方驗證同交易完成；已有 marker 不補貨、不改價、不覆寫紀錄。

`@DependsOnDatabaseInitialization` 只指定 bean 建立順序，不自行執行 SQL，也不會每個 HTTP 請求執行。

| 模式 | 預設資料檔（JVM 使用者家目錄下） |
| --- | --- |
| 一般啟動 | `.pxgo/data/pxgo.mv.db`；不開購買端點、Swagger 或 Console，不填假資料 |
| local-dev | `.pxgo/local-dev/pxgo.mv.db`；啟用固定買方、合成資料與網頁工具 |

固定買方預設為 1；啟動參數 `--pxgo.local-dev.buyer-id=2` 可改為另一位測試買方，需重啟。HTTP 呼叫不能自行切換；這不是正式認證。買方 1／2 啟用、3 停用。

### 首次合成資料

| 商品 ID | 名稱 | 單價 TWD | 初始帳面量 | 可售 |
| --- | --- | --- | --- | --- |
| 101 | 示範白米 | 80 | 20 | 是 |
| 102 | 示範雞蛋 | 60 | 2 | 是 |
| 103 | 示範肥皂 | 45 | 10 | 否 |
| 104 | 示範牛奶 | 90 | 20 | 是 |

這不是每次啟動的剩餘庫存保證。沒有 marker 卻有業務資料時明確失敗，不自動修復／清庫；設定買方不存在則初始化整體 rollback。

固定 home 路徑不隨工作目錄或 Gradle clean 改變，但同使用者的不同 checkout／worktree 預設仍共用該模式的 DB。需要平行試驗時，使用標準 `spring.datasource.url` 指向新的絕對檔案路徑，並指定不同 HTTP port；不要覆蓋既有資料。

## 建置、Javadoc 與驗證

```powershell
.\gradlew.bat check bootJar javadoc --rerun-tasks --no-build-cache --console=plain
```

Linux／macOS：`bash ./gradlew check bootJar javadoc --no-daemon --console=plain`。只需 JDK 25，不用另裝 Gradle。

- JAR：`build/libs/pxgo-backend-0.0.1-SNAPSHOT.jar`
- 測試報告：`build/reports/tests/test/index.html`
- Javadoc：`build/docs/javadoc/index.html`；Java 呼叫契約也可在 IDE hover 閱讀。
- [送單與工具驗證紀錄](../docs/purchase-submission-verification.md)、[骨架歷史 CI 證據](../docs/backend-bootstrap-verification.md)。

所有自動化測試使用隔離暫存 **file DB**，不碰日常或手動開發 DB。舊骨架的 CI 綠燈不代表新業務修改已通過 hosted CI。

## 資料保護與後續

H2 只有一個 JVM 能直接開同一份檔案；Console 例外在於它就在同 JVM，不是取消檔案鎖。`sa`／空密碼不提供認證或加密。DB、trace、lock、build、IDE bin 與 .env 不納入 git。

`DB_CLOSE_ON_EXIT=FALSE` 讓 Spring 管理關閉順序，不是持久化開關。`DB_CLOSE_DELAY` 維持預設 0；pool 及 Console 連線關閉後 H2 才關庫。資料檔不是備份，不在 DB 開著時直接複製作可靠備份。

V1／V2 已存在資料不重設；以新 migration 演進，不改已套用檔、不 clean／baseline／刪 DB。後續仍需備份還原、正式認證及人工作業設計。

CI 測試、打包與產生 Javadoc，不發布 image、dispatch 或改其他 repo；快取責任與 Actions 升級取捨只維護於 [CI 說明](../docs/ci.md)。開發與提交見 [CONTRIBUTING](../CONTRIBUTING.md)，跨階段待辦見 [roadmap](../docs/roadmap.md)。
