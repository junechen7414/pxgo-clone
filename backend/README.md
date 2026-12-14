# pxgo-backend

Spring Boot **4.2.0**、Java **25**、Gradle Wrapper **9.6.1**；主資料庫為 **H2 embedded file**，使用 JPA／Flyway，不需要 DB 容器或獨立服務。

**只供本機合成資料使用，沒有真正認證，不得公開部署或放真實使用者資料。** 現在有商品讀取、送單受理與帳面保留、門市唯讀待揀清單／明細，以及[舊版購買／門市 Angular 畫面](../frontend-legacy/README.md)；門市尚不能認領、回報供應、取消／釋放或自動到期，不是可營運 MVP。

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

展開購買要求操作，按 **Try it out**；可選「一般購買」或「逐項混合驗證」具名範例。前者測正常購買，後者刻意送出超過初始可用量、異價、不可售及不存在商品，驗證後端逐項規則；不受前端選量防呆限制。先產生一個 UUID 填入必要 header，例如 PowerShell 執行 `[guid]::NewGuid().ToString()`。送出後可查看 HTTP 狀態、回應及 Location，再用回應 ID 試查詢；實際範例內容以產生的 OpenAPI 為準。

重試同一購買意圖時保留 **相同 key 與內容**，不要再次產生 UUID；改內容、切換範例或刻意再買才使用新 UUID。受理會保留庫存；同次啟動或明確沿用同一檔時不補貨，且本階段尚無取消／釋放。預設 local-dev 重啟會改用新的合成資料檔，不會清掉舊檔。試跑請用合成資料，不把受理結果當成供應保證。

Angular 會另外帶上本次啟動的本機 scope 防止換環境誤送；它不是認證，重啟即更換。Swagger 的這個 header 可省略，仍保留既有跨啟動重播能力；不要把新 scope 蓋到舊的未確認購買意圖。實際欄位／拒絕語意以產生的 OpenAPI 為準。

### 門市唯讀待揀

在 Swagger 的「門市待揀」先查清單，再用其中一個購買要求 ID 查明細；也可在 Angular 點「門市待揀」。沒有購買時是空清單；先透過購買畫面或 Swagger 送一筆受理要求才會出現，全部排除的要求不列入。

- 這是**所有測試買方**的本機視圖，不沿用固定買方篩選，也不接受 header 自稱店員；不是正式身分／角色授權。
- 只列仍有效保留的受理行；明細用受理時保存的名稱、單價及首次受理件數，另列目前有效保留件數。商品下架／改價、買方停用不藏起既有工作。
- 清單分頁按首次時間及 ID 排序，每次讀取是當下快照，不是認領或嚴格 FIFO。查不到待揀明細不代表原購買紀錄被刪除或取消；原買方 receipt 與重播不改變。
- 查詢只讀、不增減庫存或修改首次結果。沒有供應／取消／認領操作；不能把看見一筆待揀當成已備齊。

分頁限制、JSON 欄位與錯誤仍只看產生的 OpenAPI。[驗證紀錄](../docs/store-picking-verification.md)記錄跨買方、同檔重啟及 GET 不改資料的證據，不是第二份 HTTP 規格。預設重啟選新檔；要跨啟動繼續看原待揀，依下方說明明確指定同一份資料檔，不去清庫或複製開啟中的 DB。

### H2 Console：後端保持執行

Console 在同一後端 JVM 中，可以一邊送單一邊查看同一份 embedded DB，不用停止後端，也不需 TCP 或 AUTO_SERVER。

每次後端啟動後，開固定入口 **http://127.0.0.1:8081/h2-console**，原生登入頁會預選本輪 `local-dev` 連線，不必再複製貼上JDBC URL：

- Driver Class：自動帶入 `org.h2.Driver`
- JDBC URL：自動帶入**本次應用的同一個實際檔案**，含 `IFEXISTS=TRUE`
- User Name：自動帶入 `sa`
- Password：留空；仍須自行按 **Connect**，不會自動登入或執行SQL

請把固定入口設為書籤，不要保存 `login.jsp`／`test.do?jsessionid=…` 等H2內部session網址。後端重啟後完整重新開啟固定入口；重新送出舊表單可能仍攜帶上一輪setting，不承諾舊POST能自動修復。日誌的 `H2 Console JDBC URL:` 仍保留作核對／手動備援，不是日常必貼步驟。

本機Console每個context使用獨立暫存設定，只預選本輪連線；不載入或改寫使用者家目錄的 `.h2.server.properties`，原本全域自訂的Saved Settings不會被刪除，但不會出現在這個隔離Console。正常關閉會清掉自有Console暫存設定；強制終止可能殘留，不影響已保存的DB。

預設每次啟動的file URL不同，明確指定datasource URL時也會跟隨指定檔。保留 `IFEXISTS=TRUE`，避免打錯路徑誤建空DB；這個選項只用於Console登入，app首次建庫的URL不加。可用 `SELECT DATABASE_PATH();` 唯讀核對目前連到哪份檔案。

登入後，左側可展開 `PRODUCT_STOCK`、`PURCHASE_SUBMISSION`、`PURCHASE_SUBMISSION_ITEM`；可先執行：

```sql
SELECT id, name, unit_price, book_quantity, reserved_quantity,
       book_quantity - reserved_quantity AS available
FROM product_stock ORDER BY id;
```

帳面量包含保留量；送單受理只增加保留，不代表商品已售出。重播後不應多一份送單或多保留一次。

**Console 可執行任意 SQL，會繞過業務規則。** 僅限本機假資料；不要改正式／日常 DB、不要執行 SQL SHUTDOWN 或用刪檔處理錯誤。看完可 Logout；正常停止後端會關閉 Console。開發模式沒有登入安全保證，也不允許遠端 Console。

## local-dev 與資料

`local-dev` 是明確選用的本機設定與bean集合。**預設每次後端context啟動選一個新的H2 file**，提供初始商品與零購買紀錄；不是在舊DB清庫或補貨：

1. 在資料來源建立前，將預設空白URL選成一次固定的run UUID／絕對file URL，再檢查本機監聽與隔離目的地；明確指定URL則沿用該檔。
2. Flyway 初始化／升級schema，Hibernate validate。
3. 每個context檢查安裝marker；只有第一次且業務表空白才載入 `localdev/fixtures.sql`。預設新檔是第一次；沿用已安裝檔則不重灌。
4. 資料、marker與買方驗證同交易完成；已有marker不補貨、不改價、不覆寫紀錄。對日常DB、舊local-dev檔與舊run檔不執行DELETE／TRUNCATE／clean／baseline或刪檔。

`@DependsOnDatabaseInitialization` 只指定 bean 建立順序，不自行執行 SQL，也不會每個 HTTP 請求執行。

| 模式 | 預設資料檔（JVM 使用者家目錄下） |
| --- | --- |
| 一般啟動 | `.pxgo/data/pxgo.mv.db`；不開購買端點、Swagger 或 Console，不填假資料 |
| local-dev | `.pxgo/local-dev/runs/<每次啟動的新UUID>/pxgo.mv.db`；每輪新合成資料、固定買方與網頁工具 |

固定買方預設為 1；啟動參數 `--pxgo.local-dev.buyer-id=2` 可改為另一位測試買方，需重啟。HTTP 呼叫不能自行切換；這不是正式認證。買方 1／2 啟用、3 停用。

### 首次合成資料

| 商品 ID | 名稱 | 單價 TWD | 初始帳面量 | 可售 |
| --- | --- | --- | --- | --- |
| 101 | 示範白米 | 80 | 20 | 是 |
| 102 | 示範雞蛋 | 60 | 2 | 是 |
| 103 | 示範肥皂 | 45 | 10 | 否 |
| 104 | 示範牛奶 | 90 | 20 | 是 |

這是每個**新合成資料檔**的初始狀態，不是同輪送單後的剩餘量保證。沒有marker卻有資料時仍明確失敗，不自動修復／清庫；設定買方不存在則fixture與marker整體rollback。

舊 `.pxgo/local-dev/pxgo.mv.db` 與各run檔均不刪除；預設新啟動不再自動連舊固定檔，run檔會累積，不提供自動清理。要驗同一份file的跨啟動持久性／冪等，可明確指定標準 `spring.datasource.url` 為先前日誌中的絕對app URL（去掉Console用的IFEXISTS）。這代表沿用既有資料，不是乾淨啟動；啟動時會再次印出對應Console URL。

同一檔仍只有一個JVM可直接開啟；平行試驗選不同檔與HTTP port。資料檔不隨工作目錄或Gradle clean改變，也不因前端重新整理而重設。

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
