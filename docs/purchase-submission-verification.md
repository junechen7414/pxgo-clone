# 送單受理與保留驗證

驗證日期：2026-11-27；本機網頁工具與可讀性整理更新於 2026-11-29。這是本機第一個業務切片的證據，不是完整人工訂單產品、正式環境或 hosted CI 驗收。本頁保留實際驗證證據，不作當前 HTTP 規格；唯一當前 HTTP 契約是產生的 OpenAPI，操作見 [backend README／Swagger UI](../backend/README.md#用瀏覽器試跑)。

## 變更與界線

- 新增 V2 與買方／商品庫存／購買要求及逐項結果；**V1 原檔未修改**。價格、數量為整數新臺幣／件數。
- `Purchasing` 的 interface 為送出一次意圖、讀自己的首次結果；implementation 直接以 JPA／EntityManager 在短交易完成去重、鎖定、核價、保留及保存。
- local-dev 明示啟用、固定測試買方與獨立假資料 DB；一般啟動沒有業務 HTTP routes 或假資料。
- 精簡客製 JSON 錯誤與逐項正常排除分開；不搬通用 exception／ErrorCode 架構、Security、Oracle、Testcontainers、loopback client 或完整觀測 infrastructure。
- 尚無人工揀貨、最後供應、門市取消、釋放、自動到期、前端、Playwright、真正認證或公開部署。受理後會持續占量，不能把此中間切片當可營運 MVP。

## 2026-11-30：手動試跑回饋

使用者已透過 Swagger 試跑。依回饋新增僅 local-dev 啟用的格式化 Hibernate SQL logger（DEBUG），不開重複的 show-sql 或參數值 TRACE；一般模式不額外輸出 SQL。此日誌範圍為 Hibernate，不冒稱涵蓋 Flyway、fixture 的 JdbcTemplate 或 Console 手動 SQL。

移除沒有當前用途的回應 `currency` 欄位及其 Javadoc／OpenAPI 定義；計價仍限定整數新臺幣，不增加多幣別模型，也不修改 V1／V2 或既有資料。錯誤 JSON 結構維持不變；兩層 code／message 與 items 上限／冪等重播屬試跑說明，不將提問誤當成更改契約的授權。

執行相同的 `check bootJar javadoc --rerun-tasks --no-build-cache --console=plain`：**BUILD SUCCESSFUL in 2m 6s，7 tasks 實際執行；19 tests 全通過，0 failures／errors／skipped，Javadoc 無警告。** 測試核對實際 HTTP／OpenAPI 皆沒有 currency，local-dev 的 SQL 確實分行排版、未開 show-sql，一般模式不出現 Hibernate SQL DEBUG 日誌。

本次另以新的隔離 file DB／空閒 port，依序實跑 bootRun 與 JAR：獨立 Edge 真正操作 Swagger 首次 POST201、原 key 重播200、GET200，HTTP 回應及產生的 OpenAPI 都沒有 currency；程序日誌確實使用 org.hibernate.SQL 並分行排版。H2 Console 在同 app 執行中查到1份送單、白米 book20／reserved2／available18；跨程序重啟後仍相同。兩個程序正常退出0，Console保持登入後停止也釋放檔案鎖，再以 IFEXISTS 唯讀重開核對一份紀錄、一次保留及單一安裝marker。未操作使用者日常或開發DB，也未停止使用者程序。本輪依然未commit／push，待使用者確認後才進後續提交與CI維護階段。

## 2026-11-29：本機網頁工具與整理驗證

最新完整命令（worktree 根目錄）：

```powershell
.\backend\gradlew.bat -p backend check bootJar javadoc --rerun-tasks --no-build-cache --console=plain
```

最新結果：**BUILD SUCCESSFUL in 46s；7 tasks 全部實際執行；19 tests，0 failures、0 errors、0 skipped。** Javadoc 使用 UTF-8，產生結果的中文、`@param`／`@return`／`@throws` 與方法連結已核對，此輪沒有 Javadoc 警告。沒有停用 doclint 來隱藏問題。

- 保留原有16項測試的交易／重播／並行／rollback／升級／隔離證據，新增2項OpenAPI與網頁工具profile測試、1項遠端Console拒絕測試；service直接重複商品也有斷言。
- 現在 package 為 controller／service／entity／dto／localdev；fixture內容移到專用SQL resource，在原本短交易中執行，V1／V2不改。
- 移除JSON驗證getter及Jackson inclusion裝飾，nullable選用欄位按預設回null；保留三項嚴格輸入設定，仍拒絕小數／數字字串／未知欄位。
- OpenAPI檢查兩個實際操作、首次201／重播200、Location、必要UUID header、整數範圍、items上下限、nullable欄位及無內部entity／getter。另發現 swagger-core 會為 nullable enum 加入 null type 卻未將實際 null 放進 enum；已加僅作用於受理原因欄位的小型 customizer，保留由 Java enum 產生的原因值並補 null，測試明確核對。一般模式的OpenAPI／Swagger／H2 Console均404，local-dev才開啟。
- 必要的輸入／用例錯誤仍為精簡JSON；405／415改由Spring正常回應，405驗Allow header，不再使用全域servlet路徑判斷。
- Spring banner已關閉，測試與程序日誌確認正常啟動、Flyway、Hikari與停止資訊仍在。

### 真瀏覽器與同 JVM Console

使用本機已存在的 Playwright-core 驅動及獨立 Edge browser context，不安裝或搬入原Playwright專案、不使用個人瀏覽器profile；DB／日誌／截圖／driver皆在job暫存目錄。已讀取實際截圖，不以HTTP200代替網頁操作。

| 實跑 | 結果 |
| --- | --- |
| bootRun的Swagger UI | Try it out真正POST201、相同key再送200、GET200，結果快照一致 |
| app執行中的H2 Console | 同JVM登入相同隔離file URL後執行SELECT，顯示1份送單、白米book20／reserved2／available18 |
| Console正常Logout後停止bootRun | web／Hikari正常關閉，應用／Gradle退出碼0 |
| 不同工作目錄執行JAR | Swagger以原key重播200、GET200；H2查詢仍為1份／保留2，不重灌或重複保留 |
| Console保持登入時停止JAR | 正常退出0；另以FileChannel取得鎖，再用IFEXISTS唯讀開同檔驗1份結果／保留2／單一安裝marker，確認連線釋放 |

第一次瀏覽器driver在Console登入後，因SQL編輯區有可見與隱藏的同名textarea而觸發strict locator錯誤，並未完成查詢；driver改定位可見form後，在新隔離DB完整重跑成功。失敗回合也以正常Spring shutdown收尾，沒有刪庫或強殺。這是驗證driver修正，不是把應用問題略過。

既有停止helper只對本次程序啟用本機Boot admin MBean，驗datasource URL後正常關context；正式設定沒有HTTP shutdown／遠端JMX。一般使用者直接啟動local-dev後開Swagger與Console即可，不需要這些helper。新工具不代表有正式認證；Console能任意SQL，不可用真資料或公開部署。

手寫HTTP契約文件已移除；唯一當前契約為執行中產生的OpenAPI，不另存規格snapshot。下方2026-11-27紀錄保留為先前已發生的測試證據，**其中舊的欄位省略或客製405／415形狀不再是現行規格**。

## 2026-11-27：初版本機建置（歷史紀錄）

由 worktree 根目錄執行：

```powershell
.\backend\gradlew.bat -p backend clean check bootJar --rerun-tasks --no-build-cache --console=plain
```

含 clean 的完整結果為 **BUILD SUCCESSFUL in 27s；7 tasks 全部實際執行；16 tests，0 failures、0 errors、0 skipped**。後續修正 Boot 4.2 錯誤屬性名稱後，另執行 `check bootJar --rerun-tasks --no-build-cache --console=plain`，最新結果為 **BUILD SUCCESSFUL in 49s；6 tasks 全部實際執行；相同 16 tests 全通過、零失敗／錯誤／跳過**（該次未額外 clean）。依 XML 核對：

| 測試類別 | 數量 | 驗證重點 |
| --- | --- | --- |
| H2BootstrapIntegrationTest | 1 | file 路徑、V1／V2 歷程、JPA／HTTP health、context／pool 關閉、唯一值重開、檔案釋放 |
| PurchaseSubmissionIntegrationTest | 3 | 完整／部分／零受理、原請求與快照、異價新價、重播／歸屬／資格、HTTP 格式、flush 後 rollback、業務資料跨 context 重啟 |
| PurchaseConcurrencyIntegrationTest | 4 | 真鎖等待、同 key 去重、跨買方競爭、鎖後新值、固定鎖序、逾時503與同 key恢復、保留對帳 |
| LocalDevelopmentIntegrationTest | 8 | 一般模式無假資料／routes、受保護路徑與檔案別名、非本機／非file／alternate datasource拒絕、初始化rollback、未知資料不修復、V1升級 |

環境：Windows／PowerShell 5.1、Temurin Java 25.0.4、Boot 4.2.0、Wrapper 9.6.1、H2 2.5.252、Flyway 12.11.0。每個測試使用自己 `@TempDir` 的真 H2 **file**，不以 `mem:`／快取／外部 DB 替代。

## 關鍵正確性證據

1. **原要求與首次結果**：相符足量商品全量受理；不足／不可售／異價／不存在各自整項排除，其他項照常。全數排除仍有可查紀錄。固定名稱／單價與異價時的新價保留，item 原始排列不變。
2. **重播**：改商品名稱／價格／可售、補足原本缺貨量、停用買方後，原 key 與相同（可重新排列）內容仍回同 ID／時間／逐項結果；不重算、不再次保留、不重試原先排除項。異內容409無額外寫入，其他買方不可讀，停用只阻擋新意圖。
3. **真並行**：測試先以獨立連線持有 buyer／product 鎖，透過 H2 `INFORMATION_SCHEMA.SESSIONS.BLOCKER_ID` 確認工作連線確實等待後才放行，不用固定 sleep 宣稱碰到競爭。同買方同 key 只有一份結果／一次保留；兩買方搶5件、各要4件，結果只能4與0，可用剩1。
4. **鎖序與鎖後值**：兩筆反序商品輸入都先等待小 ID 商品，另一連線仍能鎖住大 ID，證明沒有倒序先占大 ID；放行後均有界完成。外部交易改價／改量後解鎖，等待者看見更新，而不是事前 preload 的值。
5. **技術失敗**：持鎖到逾時，HTTP503＋穩定code、不回SQL／檔案資訊；無已提交送單或保留，解除鎖後原 key 可成功。測試外層交易在 module 真 flush 後拋錯，根／items／保留整體rollback，再用原 key能正常受理。沒有正式 fault-injection endpoint。
6. **數量對帳**：並行及 rollback 後檢查商品總保留＝逐項有效保留總和，且皆不超帳面量。資料庫 row check 只負責列內範圍，不冒稱能保證跨表加總。
7. **HTTP**：201＋Location、重播／GET200、409、403、404、405、415；小數／數字字串／溢位／null／未知欄位／重複／過多items／無效或缺key正確拒絕。偽造買方header不能換身分，body的buyerId不被接受。
8. **初始化與升級**：重啟保留修改後商品／庫存／受理，不重新灌假資料。無marker但有資料明確失敗、不自動修復；不存在的固定買方讓初始化與marker一起rollback。獨立V1舊檔加已提交值後升V2，V1 checksum／安裝時間及資料不變。受保護路徑測試只模擬暫存home，不操作真實日常DB。

## 實作途中失敗與修正

- 初次編譯用了舊 `EnvironmentPostProcessor` package；改為 Boot 4.2 的 `org.springframework.boot.EnvironmentPostProcessor` 與相同 spring.factories key，順序使用 ConfigData 的 ORDER 常數。
- 新加的415測試失敗：只按Controller類型限縮的advice接不到選Controller前的media-type錯誤。改為local-dev中的送單路徑判斷，涵蓋必要routing錯誤，其他路徑仍交回框架；重新完整驗證通過，不刪斷言。
- 使用者試跑前指出 IDE 的 deprecated property 提示。依實際 Boot 4.2 套件 metadata，四個 `server.error.include-*` 改為 `spring.web.error.include-*`，保留不洩漏內部資訊的值，不添加 properties migrator 相依；再重跑所有測試與打包通過。
- 其他首次／定向／完整測試結果不拿來替代上面的最新完整命令；新增邊界後皆重新執行。

## 實際應用啟動

使用 job 暫存的獨立 H2 檔案與自動選擇的空閒 HTTP port，先後實跑 bootRun／JAR，沒有操作日常或使用者的 local-dev DB，也沒有停止使用者 IDE。

| 實跑 | 核對結果 |
| --- | --- |
| backend 工作目錄執行 bootRun | 真正 POST 201、Location 正確；白米全量受理、雞蛋整項不足、牛奶異價並提供新價 |
| 同 key 重試／GET／異內容防線 | 200／200／409，完整首次結果一致 |
| 正常停止 bootRun | Spring web graceful shutdown、Hikari shutdown completed，應用／Gradle 程序退出碼 0 |
| 不同工作目錄執行打包 JAR，使用同一隔離檔案 | 原 key POST 200、GET 200，ID／時間／逐項首次結果與前一程序一致；異內容仍409 |
| 正常停止 JAR | 同樣有 web／pool 正常關閉紀錄，程序退出碼 0 |

本次只對 smoke 子程序啟用 Boot admin MBean，沿用 scratch 的 JDK Attach helper 驗證 datasource URL 後請求正常 context shutdown；JVM 提前關閉 JMX transport 時，仍要求外層核對退出碼與正常 shutdown 日誌。沒有新增正式管理 HTTP 端點、遠端 JMX listener 或版控中的管理設定，也沒用強殺冒充正常關閉。helper、smoke 資料／日誌只在 job 暫存目錄；日常使用者以 README 的啟動方式及 Ctrl+C／IDE Stop 操作，不需這些工具。

重播／GET 的 smoke 證明跨程序結果保存；保留量未重做與初始化未還原庫存的數值斷言，另由上述整合測試核對，不把只有回應一致冒稱所有庫存數值已驗。

## 2026-11-30：驗收後的提交前檢查

使用者已親自試跑，接受本階段先保留目前回應結構，並同意繼續後端提交／推送與 CI。回應結構及錯誤呈現留到最小前端流程共同檢視，不在提交或 CI 維護時順手修改。

提交前重新執行 `check bootJar javadoc --rerun-tasks --no-build-cache --console=plain`：**BUILD SUCCESSFUL in 1m 45s；7 tasks 實際執行；19 tests、0 failures／errors／skipped，Javadoc 無警告。** 另一次唯讀靜態檢查未發現已確認的交易／資料隔離缺陷或實際秘密；靜態檢查不取代測試，也不擴大成正式安全驗收。

## 2026-11-30：業務切片 hosted CI

後端功能提交 [`984c1c84123c13087c3a505f35db6a008ff0432d`](https://github.com/junechen7414/pxgo-clone/commit/984c1c84123c13087c3a505f35db6a008ff0432d) 已推送，對應 [Backend CI run 46347701017](https://github.com/junechen7414/pxgo-clone/actions/runs/46347701017) 為 **success**。核對 head SHA 一致，測試／打包與報告上傳均成功；下載 XML 彙總為 **5 suites、19 tests、0 failures／errors／skipped**。Runner 使用 Java 25.0.5.1，測試仍為隔離 H2 file DB，沒有 DB 容器。

此 run 使用升級前的 workflow 執行 `check bootJar`，**沒有執行 Javadoc task**；Javadoc 的證據是上述本機完整命令。接下來的 Actions／Javadoc CI 維護是獨立變更，不能把本 run 當成其驗證。

## 交付與未驗範圍

- 工作分支 `worktree-bootstrap-backend`，路徑 `.claude/worktrees/bootstrap-backend/`。業務切片已提交／推送並通過自己的 hosted CI；沒有合併 main，Actions 升級另作獨立變更。
- 先前 [骨架 CI](backend-bootstrap-verification.md) 只驗證 `30bf530`，本次業務證據以本節的 `984c1c8` 與其 run 為準。
- H2 2.5.252 新於 Flyway 宣告已驗證的2.3.232，警告仍在；本機migration／validate／upgrade通過不等於官方正式驗證整組版本。未自行pin／降版以隱藏警告。
- 尚未驗證負載容量、完整HTTP過載控制、所有5秒交易timeout路徑、崩潰／斷電復原、重要資料備份還原、多後端實例、正式認證／授權或人工作業競態。2秒鎖等待與5秒交易timeout設定不是端到端SLA。
- source兩repo／既有Oracle資源／ignored.env均未修改；三份歷史HTML及V1原檔保持不動。Actions升級與精簡提交規範已另以 `8bcbd9c` 完成，獨立CI證據見 [CI說明](ci.md#已驗證的維護提交)，沒有混改業務程式。

## 2026-12-03：H2 Console 本輪連線預填

使用者試跑指出每輪新file都必須貼JDBC URL。此切片從Flyway PR #4合併後的 `c8a93be` 另開 `worktree-h2-console-prefill`，不修改已驗證的Flyway提交、資料檔選擇或送單行為。

- 保留原生H2登入頁，以Boot既有 `h2Console` servlet registration的 `properties` 參數指向每context私有暫存目錄，只有本輪preset。driver／同檔URL／sa預填，密碼空白；仍須明確Connect，不自動登入或執行SQL。
- URL只讀取守門後固定的datasource設定，與啟動日誌共用加上 `IFEXISTS=TRUE` 的格式化方法，不重新產生DB路徑、不提早建立DataSource／fixture。JDK Properties與H2 preset兩層escaping分開處理；H2仍為runtime相依，不引入新套件。
- 普通profile仍沒有Console與此設定bean。使用者全域 `.h2.server.properties` 不讀寫，既有Saved Settings不刪除，但也不列在這個隔離Console。每context只清理自己的settings檔及空目錄，不刪DB；異常終止可能殘留，沒有宣稱崩潰也能清乾淨。
- 精確版H22.5.252不提供URL query預填；本實作使用原生properties支援，不複製登入頁或代理內部路由。Boot4.2.0的 `h2Console` bean-name是窄掛點，不是專用customizer API，由原生登入HTTP回歸保護。重啟後應完整開固定 `/h2-console`，不承諾舊 `test.do` POST／session網址自癒。

### 回歸過程

1. 先在隔離JVM home／temp實跑原生登入回歸，預期本輪中文空白file URL，實際 `jdbc:h2:~/test`，測試確實失敗；沒有動真使用者H2設定。
2. 加私有preset後，URL／driver／user／空password皆正確。測試曾把登入頁JavaScript中的 `h2query` 字串誤認成登入後frame，改驗真正frame標籤，未放寬欄位值斷言。
3. default兩context各自預填新URL、私有目錄不同、正常close清理，原檔購買及保留仍在。原先失敗清理測試只在ready後注入；獨立source檢查指出覆蓋不夠早，因此改在ContextRefreshedEvent確認設定檔已存在後拋錯，驗refresh失敗時settings清理且DB保留。
4. 不自動連線斷言曾受Hikari背景補連線9→10干擾。測試單一pool連線的修法又使Flyway無法完成初始化；改為test-only最大2條、檢查期間同步借滿後再比較H2 session數，應用預設pool不變。這些失敗不作完成證據，最終結果另列。

### 最終驗證

驗證環境為Temurin25.0.4、Node24.22.3、npm11.19.1。最終執行後端 `check bootJar javadoc --rerun-tasks --no-build-cache --no-daemon --console=plain`（透過job scratch init script將測試JVM home／temp指向自有隔離目錄）：**BUILD SUCCESSFUL in 1m3s，7 tasks全部實際執行；7 suites、28 tests，failures／errors／skipped皆0**，Javadoc無警告、JAR成功。新worktree依鎖檔npm ci後，Angular **5 suites、47 tests皆通過**，strict production build無budget警告；真HTTP／OpenAPI、201／重播200／GET200／scope409／一次保留及正常JVM退出0成功。未改套件、lockfile、YAML、migration或CI。

真Edge以同一獨立browser context、相同port、含中文與空白的自有JVM home／temp連續跑三次後端，**從未fill或script指定URL／driver／user／password**：

| 啟動 | 原生登入預填與實際Connect結果 |
| --- | --- |
| 第一輪預設新檔 | 開固定入口已選local-dev／同檔URL含IFEXISTS／org.h2.Driver／sa／空password；按Connect後DATABASE_PATH與app實體檔一致，購買1筆、白米reserved2 |
| 第二輪預設新檔 | 同一browser完整重開固定入口，自動換成本輪新UUID URL；DATABASE_PATH一致、購買0筆／reserved0；第一輪檔案仍在 |
| 明確重開第一輪URL | 仍自動帶入指定檔，不沿用第二輪；DATABASE_PATH一致、第一輪購買1筆／reserved2仍保留 |

三次都先停在登入頁、沒有frame或自動登入；只在按Connect後查詢。自有home的全域H2設定放入sentinel，未被列入隔離Console且SHA-256前後一致，沒有碰真使用者設定。每次刻意保持Console登入再正常停止，Spring／Hikari關閉、exit0、DB檔案鎖釋放與私有Console設定移除均確認。預填與SQL結果截圖已實際檢視，pageerror為空。

獨立source-only檢查未發現已驗證的新增correctness缺陷；它不替代上述執行證據。暫存driver／DB／設定與截圖不提交、不上傳，也不代表repo已有可重現browser E2E。未驗強制終止／斷電後的暫存清理、其他Boot／H2版本、任意H2內部session表單重送或所有使用者saved設定；日常操作以固定入口與明確Connect為準。

提交／push／PR的CI須核本切片最新head及下載XML，不能借Flyway PR #4綠燈，也不為保存CI證據反覆新增文件提交。
