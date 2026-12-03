# H2 後端驗證紀錄

驗證日期：2026-11-27。本文件分別記錄本機與 GitHub Actions 的證據；骨架驗證不代表正式環境或產品功能已驗收。

> 這是骨架 commit `30bf530` 的歷史驗證快照，以下「本階段」／「尚未」指當時骨架範圍。後續操作以 [backend README／Swagger UI](../backend/README.md#用瀏覽器試跑)、HTTP 契約以執行中產生的 OpenAPI 為準，不能以本頁舊 CI 冒稱新修改已通過 hosted 驗證。

## 現行決策

從需求出發選用 **H2 embedded＋持久檔案**，不是以 H2 模擬其他 DB。不需要獨立資料庫服務、容器、Testcontainers、DB port 或雙資料庫 profile。先前尚未提交的 Oracle bootstrap 不是本版執行路徑，其舊驗證結果也不作為 H2／新版 Boot 的通過證據。

本階段僅本機使用，HTTP 監聽 `127.0.0.1:8081`；這是限制連入位址，不是 RestClient 自呼叫。沒有 Security／JWT、業務端點、產品 entity、通用 handler／exception／ErrorCode、Swagger、前端或 Playwright。下一個業務切片已規劃明示的本機開發身分、資源歸屬檢查與精簡客製 JSON 錯誤，但尚未實作；使用者要求先提交／推送骨架並實跑 CI，業務開發暫緩。

## 沿用來源與本次裁剪

- SpringBoot 固定來源 SHA：`6f6218cd7a5e87cf9a33abbf92d90e4e84b149c7`。
- Wrapper 兩個啟動腳本、JAR、properties 從固定 SHA 白名單取出，內容保留；原有 build/settings 的必要 plugin／toolchain／starter 寫法與標準 Boot 啟動方式作為起點。
- 目前 `build.gradle` 的 Boot 4.2.0 是這次切換前已在工作區的版本，本輪保留、不退回來源的 4.1.2，並重新驗證。
- H2 設定、V1、檔案持久性測試與無容器 CI 依本案需求調整。舊容器測試基底、測試 profile、Compose、DB 密碼範本、Oracle driver／Flyway Oracle 模組與 Testcontainers 依賴均已移除。
- 未帶入來源 domain、migration、testdata、loopback client、監控 infrastructure、發布 workflow、AGENTS 或秘密。Playwright 不取用任何檔案／案例，來源兩 repo 不修改。
- 交接三份 HTML 保留為來源背景，入口已明確說明工程選型被本輪 H2 決策取代；產品規則並未因換 DB 而改變。
- 固定來源未附根目錄 LICENSE／NOTICE；沿用紀錄不等於新授權宣告。

## 實際版本

| 項目 | 本輪實際解析／使用版本 |
| --- | --- |
| Java | Temurin 25.0.4 |
| Spring Boot | 4.2.0 |
| Gradle Wrapper | 9.6.1 |
| H2 | 2.5.252（Boot BOM 管理） |
| HikariCP | 7.1.0 |
| Flyway Core | 12.11.0 |
| 作業環境 | Windows／PowerShell 5.1 |

已檢查 `runtimeClasspath`／`testRuntimeClasspath`：H2 是 runtime 相依，沒有 Oracle JDBC／Flyway Oracle／Testcontainers。CI 不配置容器服務或 Docker API。

## 本機建置與測試

由 worktree 根目錄執行：

```powershell
.\backend\gradlew.bat -p backend clean check bootJar --rerun-tasks --no-build-cache --console=plain
```

結果：**BUILD SUCCESSFUL；1 個完整生命週期整合測試、0 failures、0 errors、0 skipped；7 tasks 實際執行。** 提交前以相同命令再完整重跑通過（21 秒）；沒有啟動 DB 容器，也沒有以空測試或快取代替驗證。

第一輪失敗在 Windows 8.3 短路徑與展開後長路徑的字串比較；兩者實際是同一個 DB。已改為 `Files.isSameFile` 比對實體檔案，再完整重新執行通過，而非略過路徑驗證。

### 測試的證據鏈

`backend/src/test/java/com/pxgo/H2BootstrapIntegrationTest.java` 以方法級 JUnit 暫存目錄，明確自管兩次 app context：

1. 高優先啟動參數指定唯一絕對 H2 file URL／隨機 HTTP port，不使用開發預設資料路徑。
2. JDBC metadata 為 H2，URL 為 `jdbc:h2:file:`，`DATABASE_PATH()` 對應預期實體 `.mv.db`。
3. V1 已成功套用，Flyway validate 通過且沒有 pending；JPA EntityManagerFactory 與 native query 能讀到 migration marker。
4. 程序內 DB health 為 UP、database=H2；實際 HTTP 200／UP，不含 components、details 或 JDBC／檔案資訊，允許框架另回 groups。
5. 寫入唯一 `persist-UUID` 並明確 commit。此值不是 migration 產生，不能由重建 DB 假裝讀回成功。
6. 完整關閉第一個 context：Hikari pool 已關、實體連線數為零，`.mv.db` 存在且可取得檔案鎖。
7. 相同路徑啟動第二個 context，讀回唯一值；Flyway V1 版本／checksum／安裝時間不變，validate 成功且無 pending。HTTP／DB health 仍正常。
8. 關閉第二個 context，再驗 pool 關閉、零連線與檔案鎖釋放，最後才清理暫存目錄。

這是資料庫接線與正常關閉／重開持久性驗證，不是產品模型、冪等、庫存競爭或所有 durability 情境的驗證。

## 應用實跑

本輪以 job 暫存目錄的隔離檔案 DB 執行 smoke，不使用或建立日常預設 DB。實跑命令等價於 backend README 的 bootRun／`java -jar`，僅以標準 datasource URL 覆寫至隔離路徑。

| 實跑項目 | 結果 |
| --- | --- |
| backend 工作目錄下執行 bootRun | HTTP 200，status=UP，沒有 components／details |
| 完整正常停止 bootRun | Spring web graceful shutdown、Hikari Shutdown completed；應用／Gradle 程序退出碼 0，檔案可重新取得鎖 |
| 停機後寫入唯一 smoke 資料並 commit | 成功；僅操作隔離 DB，重新開啟加 IFEXISTS=TRUE，避免誤建空 DB |
| 從不同的 job 暫存工作目錄執行打包 JAR | 使用相同指定絕對路徑，HTTP 200／UP，V1 已存在且無需重套 |
| 完整正常停止 JAR | 程序退出碼 0，web／pool 正常關閉；再用 IFEXISTS=TRUE 讀回先前 smoke 值，確認實體 DB 路徑相同及檔案釋放 |
| 最後資源狀態 | 本次應用均停止、8081 無 listener；沒有啟動或依賴資料庫容器，日常預設 DB 未被使用 |

Windows 自動化 smoke 只對本次子程序啟用 Boot admin MBean，透過本機 JDK Attach API 請求正常 context.close()；沒有新增 HTTP shutdown endpoint、遠端 JMX listener 或版控中的管理設定。第一次 smoke 工具把 JVM 結束前 JMX 回覆連線中斷誤判為失敗，應用其實已完成正常關閉；修正工具後，要求程序退出碼 0 與 web／pool 關閉紀錄，再重新驗證成功。未使用 taskkill /F 冒充正常停止。

測試／smoke helper 僅在 job 暫存目錄，不是產品新增功能。一般使用者依 backend README 執行並用 Ctrl+C 停止，不需這些 helper。

## 正常關閉設定的依據與界線

`DB_CLOSE_ON_EXIT=FALSE` 依 Spring Boot 對明確 embedded URL 的建議使用，目的是讓 Spring 控制資源關閉順序，不是讓檔案持久化。`DB_CLOSE_DELAY` 保持預設 0：Spring 關閉 Hikari 底層連線後，最後一條連線關閉使 H2 關庫；沒有新增自訂 shutdown hook 或 `DB_CLOSE_DELAY=-1`。

上面的零連線／檔案鎖／讀回斷言用來實證這條正常路徑。這不代表崩潰、強制終止、斷電、硬碟寫入保證、備份還原或升級相容性已通過。H2 檔案不是備份，未來有重要資料前仍須設計與驗證備份／復原。

## GitHub Actions 實跑

2026-11-27 已推送骨架 commit [`30bf53048fb5bad08913a74533aaad1c6e14aa95`](https://github.com/junechen7414/pxgo-clone/commit/30bf53048fb5bad08913a74533aaad1c6e14aa95)，由 push 事件觸發 [Backend CI run 45954251478](https://github.com/junechen7414/pxgo-clone/actions/runs/45954251478)，結論為 **success**。已核對 run 的 head SHA，並下載該次上傳的 XML 報告確認，不只依賴綠色圖示。

- Runner：Ubuntu 26.04.1；Temurin Java 25.0.5（本機為 25.0.4）；Gradle Wrapper 9.6.1。
- 執行 `bash ./gradlew check bootJar --no-daemon --console=plain`：**BUILD SUCCESSFUL in 45s，6 tasks 實際執行**。與本機 7 tasks 的差異是 CI 不額外執行 clean。
- XML：**1 test、0 failures、0 errors、0 skipped**；完整執行 H2 file DB 的兩次 context、migration／JPA／HTTP health、已提交資料重開與連線／檔案釋放斷言。
- `Test with embedded H2 and build` 與 `Upload test results` 兩步皆成功，`backend-test-results` artifact 已上傳，含 HTML 與 XML；沒有配置 DB service container 或 Testcontainers。
- 此 run 驗證的是上述骨架 commit。後續補入本節的 docs-only commit 不在 workflow 的 path filter 內，因此不會因本文件更新再次觸發 Backend CI；不將原 run 冒稱為後續文件 commit 的 CI。

CI 另有非失敗警告：現有四個 v4 actions 以 Node.js 20 為目標，runner 已強制改用 Node.js 24；`actions/setup-java@v4` 另被標示 deprecated，日誌也有 `punycode` deprecation。這次保留已實測的 workflow，不順便更換 actions major version；後續維護時須另行升級並重驗。這些警告與下列 Flyway／H2 版本警告都未使本次測試或打包失敗。

## 版本警告與未驗項目

- **Flyway 版本警告**：本輪 Flyway 12.11.0 顯示 H2 2.5.252 新於它宣告的已驗證版本 2.3.232。實測 V1 migrate／validate／重開均通過；這不等於 Flyway 已正式驗證整組版本。本輪遵循既定 Boot BOM，沒有為消除警告自行降版或混搭；後續升級或新增 migration 應持續跑實測。
- 無產品 entity，JPA validate 只驗初始化，不能稱產品 mapping／資料約束驗收。
- 未實作業務純邏輯／端點，因此沒有業務 unit／HTTP 錯誤契約測試。
- 未驗 Security／授權、業務交易競態、前端、Playwright、負載、多後端實例、崩潰復原或部署。
- 本機與 GitHub Actions 的骨架 build／整合測試皆通過，雲端證據見上節；這不擴大為業務驗收，也不代表 pull request 事件、部署或所有 CI failure 路徑已測過。

## 交付與本機資料

工作分支 `worktree-bootstrap-backend`，路徑為 repo 下 `.claude/worktrees/bootstrap-backend/`。使用者已另行授權先 commit／push 此 H2 骨架並驗證 hosted CI，之後才開始已核准的業務計畫；不合回原工作區、不推送或合併至 `main`。

日常 DB 預設是 JVM 使用者家目錄下 `.pxgo/data/pxgo.mv.db`，不在 repo／build／worktree；多份 checkout 預設共用它，不得同時開同檔。測試只用隔離暫存路徑。資料／trace／lock、IDE `bin/`、build、Gradle 快取與本機 `.env` 都已忽略，Wrapper jar 則保留交付。

先前本機 `.env` 與停止的 Oracle 容器／volume 不擅自刪除、不讀取其秘密；它們不是目前後端或 CI 的依賴，也不進版控。後續清理須另行確認。

操作方式見 [backend README](../backend/README.md)。骨架已提交／推送且 CI 實測通過；本次交付不順便開始送單受理與保留實作。

## 2026-12-03：Flyway／H2 驗證版本警告維護

這是骨架之後的獨立維護切片，base為PR #3合併提交 `34ddc7c`，工作區／分支為 `flyway-h2-compatibility`／`worktree-flyway-h2-compatibility`。上面的12.11.0警告仍是當時真實結果，不改寫歷史。

### 版本與範圍

- Boot4.2.0 BOM仍管理Flyway12.11.0／H2 2.5.252；2026-12-03核對官方Maven metadata，沒有較新12.x或Boot4.2.x修補版。Flyway13.13.0的H2驗證門檻已更新為2.5.252。
- 只透過現有dependency-management的 `ext['flyway.version'] = '13.13.0'` 覆寫版本。`runtimeClasspath`、`testRuntimeClasspath`及JAR均確認只有 `flyway-core-13.13.0.jar`，Boot整合／starter仍4.2.0、H2仍2.5.252，沒有12／13混用。
- 這是偏離Boot BOM的明確取捨，不等於Boot官方已驗整個組合。13.x的JSON／TOML工具拆分、結果timestamp與部分商用選項行為變動未被本案SQL migration使用；不加入utilities、proprietary、Flyway CLI或Gradle plugin。
- V1／V2、應用程式／SQL、logging、安全設定、前端相依與CI設定均未改；沒有靠關閉logger、降H2、clean／baseline／repair消除警告。

### 回歸與標準檢查

在既有 `H2BootstrapIntegrationTest` 加入OutputCapture，保留原兩次context的migration／checksum／安裝時間、提交資料、health、pool關閉與檔案鎖釋放斷言。新增正向「Successfully validated 2 migrations」及負向特定版本警告斷言，避免停掉日誌也假通過。

- **Red：** 舊12.11.0下定向實跑1項失敗，失敗點就是仍有目標警告；兩次啟動及原斷言均已執行，不是無法捕獲log或啟動失敗。
- **Green：** 改單一版本後同一測試通過（31s、4 tasks實際執行），validation正常且目標警告不存在。

```powershell
.\backend\gradlew.bat -p backend check bootJar javadoc --rerun-tasks --no-build-cache --no-daemon --console=plain
npm --prefix frontend ci --no-fund --no-audit
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run test:integration
```

完整後端 **BUILD SUCCESSFUL in 1m21s，7 tasks全實際執行；7 suites、26 tests，failures／errors／skipped均0**，Javadoc與JAR成功。全新worktree依原鎖檔安裝291 packages後，Angular **5 suites、47 tests、0 failures／errors／skipped**及strict production build通過、無budget警告；4個原生install-script允許清單提示仍保留，未自動批准。候選JAR的真HTTP／OpenAPI、201／重播200／GET200／scope409／一次保留通過，自有Spring／Hikari正常關閉、JVM exit0。未用測試成功冒稱已跑瀏覽器E2E。

### 真正跨Flyway版本的同檔驗證

既有V1→V2測試兩側用同一Flyway runtime，不足以證明12→13。因此先從未修改的 `34ddc7c` 建置12.11.0基準JAR並保留於job scratch，再以明確JAR參數的暫存driver執行下列流程。H2始終為2.5.252、同一個自有暫存絕對file URL，未連日常DB或複製使用者資料。

| 階段 | 實際結果 |
| --- | --- |
| 舊12.11.0 JAR | V1／V2建立成功、目標警告確實存在；HTTP建立含受理與四種正常排除的要求，保存原key／body／receipt |
| 正常停止後SELECT快照 | 核對DATABASE_PATH與實際檔案；完整有序schema history、bootstrap／fixture marker、buyer、stock、submission與items，包括SQL型別、null、文字與時間 |
| 新13.13.0 JAR接手同檔 | validation成功、schema up-to-date、無目標警告；原receipt GET200、原key／body重播200，答案相同，不重新保留或重灌fixture |
| 新13.13.0再重啟同檔 | 重複validation、GET／重播與全資料比較通過；保留原checksum／安裝時間、購買UUID／key／timestamp及中文名稱 |

三份完整UTF-8資料快照逐值相同，SHA-256皆為 `29abbcc491ae3267afd87a3946c1f66765559f6c213f9bdbe8f24d5fa89cc184`。其中仍只有1筆要求、5個逐項結果，白米book20／reserved4，其餘商品沒有新增保留，fixture安裝紀錄與history全欄位不變。刻意跨重啟重播省略可選scope header，沒有更換原key／內容；scope本來每次啟動就變。

三個自有JVM皆透過既有StopBackend helper核對PID／datasource URL後正常關閉，Spring graceful shutdown、Hikari關閉與exit0皆確認；每次停機後才做JDBC SELECT，並驗檔案鎖釋放。未強殺、未啟用正式shutdown端點。

第一輪driver的Java stdout編碼被Node誤以UTF-8解讀，快照中文有替代字元；該輪不足以證明文字完整保留。只修暫存helper為明確UTF-8輸出，增加無替代字元及包含真實中文名稱斷言，再以全新DB完整重跑通過。沒有改應用程式或放寬比較。

基準JAR SHA-256為 `296975ee1f84ae66f6082a9f6ae8e3c6c9ffd6121f4dce2d72c2d56131602608`；候選JAR為 `3091ac83dfe4c732ba28373a8e5fa16185524497514abecd11953bc262e759d8`。driver／JAR／DB／快照均只在job scratch，不提交或上傳。

本節是提交前本機證據；新head的hosted CI須另核，不借PR #3綠燈、不為記錄CI反覆追加文件提交。跨版driver為本次一次性驗證，不宣稱CI每輪會重做12→13；持續CI保留bootstrap警告回歸與既有測試。未驗降回12.x、崩潰／斷電、正式資料升級、其他DB或Boot組合；H2檔案仍不是備份。

依據：[Boot4.2.0 BOM](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.2.0/spring-boot-dependencies-4.2.0.pom)、[Boot版本覆寫](https://docs.spring.io/spring-boot/gradle-plugin/managing-dependencies.html)、[Flyway版本清單](https://repo.maven.apache.org/maven2/org/flywaydb/flyway-core/maven-metadata.xml)、[Flyway release notes](https://documentation.red-gate.com/fd/release-notes-for-flyway-engine-179732572.html)、[13.13.0 H2Database](https://github.com/flyway/flyway/blob/flyway-13.13.0/flyway-core/src/main/java/org/flywaydb/core/internal/database/h2/H2Database.java)。

## 官方依據

- [Spring Boot SQL databases](https://docs.spring.io/spring-boot/reference/data/sql.html)：embedded URL、資料來源、關閉順序。
- [H2 Features](https://h2database.com/html/features.html)：檔案 URL、embedded、DB_CLOSE_ON_EXIT／DB_CLOSE_DELAY 與多程序限制。
