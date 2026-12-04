# Angular 最小前端

Angular **22.3.0**、TypeScript **6.0.3**、Angular CLI，只有一頁接真後端的購買流程。選 Angular 是本專案的學習目標；使用 standalone components、signals、typed reactive forms、HttpClient／DI 與 CLI 的 Vitest 測試，不另加 router、全域 store、SSR、UI kit 或手管 Vite。

**只供本機合成資料；固定買方不是登入，受理不是供應保證。** 沒有取消、釋放、自動到期或完整訂單功能。

## 架構與閱讀順序

先按 `purchase` 功能集中，再依責任分類；不是照抄後端 Controller／Service／Repository，也不是 Angular 強制的三層框架。

```text
src/
├── main.ts                          # 啟動 Angular，使用 app.config.ts 的 providers
├── index.html / styles.css          # HTML 入口與全域樣式
└── app/
    ├── app.ts / app.html            # 根 component，組合購買頁
    ├── app.config.ts / app.spec.ts
    └── purchase/
        ├── pages/
        │   └── purchase-page.ts / .html / .css / .spec.ts
        ├── services/
        │   ├── purchase-flow.ts / purchase-flow.spec.ts
        │   ├── purchase-api.ts / purchase-api.spec.ts
        │   └── intent-storage.ts / intent-storage.spec.ts
        └── models/
            └── purchase-types.ts
```

| 責任 | 檔案 | 做什麼／不做什麼 |
| --- | --- | --- |
| 呈現 | `pages/purchase-page.*` | 表單、畫面、輸入提示與顯示用金額；不直接發 HTTP 或決定重試 |
| 應用流程 | `services/purchase-flow.ts` | 持有頁面 signals、固定購買意圖、協調保存／送出／恢復與明確開始新測試；不組 HTTP 或直接操作 storage |
| 資料存取 | `services/purchase-api.ts` | 封裝 HttpClient、辨識回應與技術失敗；不產生 key、不自行重試 |
| 資料存取 | `services/intent-storage.ts` | 讀寫本分頁原意圖、檢查還原資料；不送單 |
| 資料模型 | `models/purchase-types.ts` | 前端消費的型別及外部資料辨識函式；不是 JPA entity，也不取代後端規則 |

建議依 `PurchasePage → PurchaseFlow → PurchaseApi／IntentStorage` 閱讀；需要理解資料形狀時再查 models。`*.spec.ts` 是對應行為的測試，與被測檔放一起，不是額外的應用層，也不打包進正式程式。

```text
使用者／template → PurchasePage → PurchaseFlow
                                  ├→ PurchaseApi → HttpClient → Spring Boot
                                  └→ IntentStorage → sessionStorage
回應 → PurchaseFlow 更新 signals → template 呈現
```

### DI 與訂閱的責任

- `PurchaseFlow` 使用 `@Injectable()`，由頁面的 `providers: [PurchaseFlow]` 提供，每個頁面實例各有自己的流程；頁面銷毀時該流程也隨之清理。它不是全域 store。
- `PurchaseApi`／`IntentStorage` 使用 `@Injectable({ providedIn: 'root' })`，在同一個應用實例內共用操作能力。`inject(...)` 向 Angular 取得依賴；DI 範圍不等於架構層。
- HttpClient 回傳的 Observable 在訂閱時才發請求；每次訂閱都可能再發一次。`PurchaseApi` 回傳操作，`PurchaseFlow` 在明確命令中訂閱一次並處理結果，不讓 template／effect 自動送單。
- `takeUntilDestroyed` 在所屬實例銷毀時清理訂閱；取消請求／逾時不代表後端 rollback。簡單唯讀顯示可使用 `async` pipe，但本頁已有 signals 管流程，不另維護第二條資料來源。
- `Observable<ApiResult<PurchaseReceipt>>` 是完整回傳型別：Observable 發出的值是成功帶 receipt、或失敗帶資訊的 ApiResult。泛型只做編譯期檢查，不自動驗證 JSON，所以仍有回應辨識函式。

入門依據：[Angular services／DI](https://angular.dev/guide/di/creating-and-using-services)、[HTTP 與訂閱](https://angular.dev/guide/http/making-requests)、[AsyncPipe](https://angular.dev/api/common/AsyncPipe)。

## CLI 骨架與設定檔

專案起點由固定版 Angular CLI22.3.0 的 `ng new` 產生，選 standalone、strict、CSS、無 routing／SSR、npm、skip-git。CLI 建立入口、設定與測試骨架；`purchase` 購買頁、流程與資料存取是後續實作，**不是生成指令自動寫好的業務**。日常開發不用重跑 `ng new`。

| 設定 | 用途 |
| --- | --- |
| `package.json`／`package-lock.json` | 操作 scripts、相依與鎖定版本；專案使用本地 CLI，不需全域安裝 |
| `angular.json` | CLI 的 build／serve／test targets、proxy 與建置設定 |
| `tsconfig.json` | 共用 TypeScript 嚴格規則與 Angular template 檢查 |
| `tsconfig.app.json` | 繼承共用規則，編譯應用程式並排除 `*.spec.ts` |
| `tsconfig.spec.json` | 繼承共用規則，編譯測試並加入 Vitest globals 型別 |

三份 tsconfig 是共用設定加兩種編譯用途，不是三個應用程式；分開能避免測試型別混入正式程式。CLI 原先建立的 `public/` 放不經程式匯入處理、直接複製的靜態資產；移除示範 favicon 後已無用途，因此不保留空目錄或 assets 設定，未來有真實資產再加。

## 第一次啟動

需要 JDK25，以及符合 `package.json` engines 的 Node。建議與 CI 相同的 **Node24.22.3**，版本留在 `.node-version`；Node24.11.1 不符合 Angular22 的要求。專案不需要全域 Angular CLI。

從 repo 根目錄：

```powershell
node --version
npm --prefix frontend ci
```

`package.json`／`package-lock.json` 要保留在 Git；`node_modules` 不提交。換 worktree／重新 clone 後重新 `npm ci` 即可，不依賴別的 session 已下載的套件。第一次安裝及快取未命中需要網路。實作驗證使用的 job 可攜 Node 不是長期啟動路徑；日常環境請自行透過現有 Node 管理器選擇相容版本，不需照抄暫存目錄。

開兩個終端：

```powershell
# 終端一：repo 根目錄啟動後端；預設每次啟動使用新的合成資料檔
.\backend\gradlew.bat -p backend bootRun --args='--spring.profiles.active=local-dev'
```

```powershell
# 終端二：repo 根目錄啟動 Angular
npm --prefix frontend start
```

瀏覽器開 **http://127.0.0.1:4200/**。前端只監聽本機，CLI 透過 `proxy.conf.json` 將 `/api/**` 轉給本機8081後端；沒有放寬 CORS、不需 `.env`。不要同時啟動另一份後端占用同一個DB／8081。port被占用時不要開第二個程序硬搶，先核對自己啟動的程序；正常停止用 Ctrl+C／IDE Stop。

若後端啟動在其他 port，調整該次開發 proxy 的 target 並重啟 Angular。這只是本機開發連線，不是 production 部署方案；`npm run build` 產生的靜態檔本身不會轉發 API。

後端的 Swagger／H2 Console 操作仍只維護於 [backend README](../backend/README.md)。**唯一當前 HTTP 契約仍為執行中產生的 OpenAPI**；前端只保留少量消費型別與必要回應辨識，沒有第二份 OpenAPI snapshot、型別產生器或 SDK。

## 試跑時看什麼

1. 開頁／重新整理時自動讀取商品現價與可用量；沒貨的商品一開始就標示「暫無庫存」並停用選取。有貨顯示目前最多可選件數，輸入超量會立即在欄位旁提示，不等離開欄位或按確認；保留輸入值、不彈窗、不默默縮量。修正後才能進入確認畫面，小計／要求總計仍按這次同意內容計算，此時尚未保留庫存。
2. 「確認並送出」才凍結原內容、建立意圖 key，先保存至本分頁，再發送一次。
3. 查看每項首次結果：全量受理或整項排除。全數排除也會保存，不是系統故障。
4. 結果已知後可向後端唯讀查詢。刻意「另買一次」時，會先重新讀取商品並核對環境，相同 scope 才清除舊紀錄、返回選擇；尚不產生新 key 或送單。若後端已重啟，則保留舊意圖、提示明確開始新一輪測試；不是重試鍵。

名稱／價格／可用量來自目前 DB，不是前端硬寫假資料。可用量是帳面量減有效保留量，只是讀取當下的選量上限；其他要求仍可能在送出前占量，後端會鎖定後重新檢查，仍可能整項排除。既有原意圖重播不受目前可用量限制，即使已被自己的保留用完也不會改量或重複保留。確認畫面的小計／總計只按這次凍結的同意價與件數計算，不是最終應付金額；送單仍可能部分或全部不受理。排除項的顯示名稱來自確認畫面，不冒充後端受理快照。異價的觀察值是第一次核價結果，不能當現在價格或自動同意新價。

### 回應遺失或重新整理

- 網路中斷、等待15秒仍無回應、500／503或格式無法辨識，都顯示「結果待確認」，不能直接宣稱失敗後另買。停止等待不代表後端 rollback，也不是端到端SLA。
- 重新整理只還原畫面，**不自動 POST**；按「確認原購買意圖」才用原 key、原內容確認。
- 首次無法保存恢復資料就不發 POST。收到結果後若保存失敗，仍顯示已知結果，請記下紀錄 ID。
- `sessionStorage` 只保留同分頁最近一次意圖；不承諾關分頁／清除瀏覽器資料後找回。原 key 與後端紀錄 ID 不同；可展開／複製原意圖，但這不是可靠備份或匯入功能。
- 本機 scope 只偵測環境，不是認證。後端重啟／切買方／切 DB 後，舊意圖會標示為「上一輪的測試資料」，不自動套新 scope 或新 key，不自動 POST；即使同DB重啟也如此。只有 scope 確實不同、商品讀取成功且有完整原意圖，才提供「開始新一輪測試」；你明確按下後只清除本分頁恢復紀錄、回到未選取表單，不立即送單。
- 開始新測試**不會取消舊要求或釋放舊保留，也不能證明原要求沒成立**。預設 local-dev 每次後端啟動選新檔，舊檔不刪；若明確指定 datasource URL 沿用檔案，該檔可能仍有上一筆購買。需要核對舊結果時請先保存原 key／內容，勿把「新測試」當成業務取消；同scope衝突、損毀資料或儲存清除失敗仍停止。資料檔選擇及 Console 操作見 backend README；既有不帶 scope 的 Swagger 在同一份DB上的重播能力仍保留。

## 指令、測試與建置產物

**指令取決於目前所在目錄**，不要在 `frontend/` 裡再次加 `--prefix frontend`：

| 用途 | worktree 根目錄執行 | 已在 `frontend/` 目錄執行 |
| --- | --- | --- |
| 依鎖檔安裝 | `npm --prefix frontend ci` | `npm ci` |
| 開發伺服器 | `npm --prefix frontend start` | `npm start` |
| 單元／畫面測試 | `npm --prefix frontend test` | `npm test` |
| 正式建置 | `npm --prefix frontend run build` | `npm run build` |
| 真後端 HTTP 檢查 | `npm --prefix frontend run test:integration` | `npm run test:integration` |
| 安裝 E2E Chromium | `npm --prefix frontend run e2e:install` | `npm run e2e:install` |
| 真瀏覽器 E2E | `npm --prefix frontend run test:e2e` | `npm run test:e2e` |

- test 執行 `ng test --watch=false`：CLI 內建 Vitest／jsdom 與 TestBed／HttpTestingController；報告在 ignored `test-results/unit.xml`。
- build 執行 `ng build --configuration production`：Angular AOT、strict TypeScript 與 strictTemplates；編譯現有原始碼，不會重新產生或改寫 `src/` 的業務目錄。

```text
dist/frontend/
├── 3rdpartylicenses.txt       # 第三方授權資訊
└── browser/
    ├── index.html            # 引用編譯後的 JS／CSS
    ├── main-<hash>.js         # 編譯、打包後的程式
    └── styles-<hash>.css      # 全域樣式
```

檔名 hash 隨內容改變，之後也可能產生更多 JS chunks，並非固定只有這些檔案。`node_modules/` 是安裝產物、`.angular/` 是工具快取、`dist/` 是建置產物、`test-results/` 是驗證報告；都可重新產生、不提交 Git，不是必須手工維護的架構層。

另有不增加套件的真後端 HTTP 整合檢查：

```powershell
.\backend\gradlew.bat -p backend bootJar
npm --prefix frontend run test:integration
```

使用自己新建的暫存 H2 file／空閒port，核對實際 OpenAPI 與消費欄位、商品讀取、送單／重播／GET、scope拒絕與有限庫存一次保留。只對該程序啟用本機 Boot admin MBean，JDK Attach helper 先核對資料庫URL再正常關閉；不新增正式 shutdown endpoint、不強殺其他程序。報告僅複製啟停日誌至 `test-results/`，不提交／上傳DB。

### 可重現的 Chromium E2E

先以 `npm ci` 安裝鎖定相依，再下載該版Playwright配套的Chromium；換clone／worktree不能假設已有node_modules或瀏覽器：

```powershell
# repo 根目錄；不需先啟動自己的後端或 Angular
npm --prefix frontend ci
npm --prefix frontend run e2e:install
.\backend\gradlew.bat -p backend bootJar
npm --prefix frontend run build
npm --prefix frontend run test:e2e
```

- `@playwright/test` 固定1.65.2，僅Chromium、單worker、零重試；不使用個人Edge、瀏覽器profile或全域driver。`e2e:install`會下載Chromium與其配套元件，瀏覽器不入Git。Playwright版本改變後須重跑安裝；使用自訂 `PLAYWRIGHT_BROWSERS_PATH` 時，安裝與執行須使用同一值。
- `playwright.config.ts` 管E2E探索／期限／報告；`tsconfig.e2e.json`只給config與 `e2e/` 做獨立strict noEmit檢查，不變動Angular三份tsconfig。Playwright本身只轉譯，所以 `test:e2e` 會先跑TypeScript檢查。
- `e2e/app.fixture.ts` 為每個test建立自己的H2 file、JVM home／temp、隨機port的真後端、production靜態檔與同源API代理、獨立browser context。服務僅loopback、不讀.env、不使用8081／4200，也不重用已執行的開發服務；測試結束先關browser，再正常停止自己的服務。
- `e2e/purchase.spec.ts`只驗兩條核心流程：明確確認後才真201受理；以及真後端先提交201後刻意丟失回應、同分頁reload零自動POST、手動以原key／scope／內容恢復200且不再次保留。沒有mock後端或捏造receipt，不改產品規則。
- 與HTTP runner一樣，使用 `integration/StopBackend.java` 核對自有PID／datasource URL後正常關context，要求Spring／Hikari關閉日誌及exit0；失敗保留自有暫存診斷並報錯，不用強殺冒充成功。強制終止測試runner無法保證fixture清理完成。
- DB／編譯helper／Console設定留在測試擁有的OS暫存目錄（本工作階段則用job tmp），不複製或上傳。JUnit在 `test-results/e2e/junit.xml`，每test backend日誌在其artifact目錄；失敗時另保存screenshot與trace，不清除既有unit XML或HTTP日誌。trace含合成要求／回應，仍應只用假資料。

[Frontend CI](../.github/workflows/frontend-ci.yml)保留鎖檔安裝、Angular測試、strict build與HTTP gate，再安裝Chromium／Linux系統相依、執行獨立E2E；報告沿用既有artifact設定。真正通過的head／執行證據與未驗範圍見 [Angular驗證](../docs/angular-verification.md)，不能只因workflow有步驟就宣稱browser CI已通過。
