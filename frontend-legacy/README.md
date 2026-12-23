# 舊版 Angular 購買與門市前端

Angular **22.3.0**、TypeScript **6.0.3**、Angular CLI，接真後端的購買流程與門市唯讀待揀畫面。選 Angular 是本專案的學習目標；使用 standalone components、signals、typed reactive forms、HttpClient／DI 與 CLI 的 Vitest 測試，不另加 router、全域 store、SSR、UI kit 或手管 Vite。

**只供本機合成資料；固定買方不是登入，受理不是供應保證。** 沒有取消、釋放、自動到期或完整訂單功能。

**這份 README 描述的是已保存在 `frontend-legacy/` 的舊版購買／門市 Angular。** 新起點在 [frontend/](../frontend/README.md)，教材為 [Angular 最小商品查詢](../docs/learning/angular-products.md)。舊版的應用、測試與 lockfile 均保留，這裡不是新畫面的入門前置條件。下方 repo 根目錄指令都明確使用 `--dir frontend-legacy`；與新版不要同時占用4200。

需要追讀舊系統時，再看 [舊版 Angular 閱讀教材](../docs/learning/angular-frontend.md)。以下是舊版的架構、操作與測試地圖。

## 架構與閱讀順序

先按 `purchase`／`store-picking` 功能集中，再依責任分類；不是照抄後端 Controller／Service／Repository，也不是 Angular 強制的三層框架。

```text
src/
├── main.ts                          # 啟動 Angular，使用 app.config.ts 的 providers
├── index.html / styles.css          # HTML 入口與全域樣式
└── app/
    ├── app.ts / app.html / app.css  # 本機導覽，保留兩個頁面實例，不是角色登入
    ├── app.config.ts / app.spec.ts
    ├── store-picking/
    │   ├── pages/store-picking-page.*
    │   ├── services/store-picking-flow.ts / store-picking-api.ts
    │   └── models/store-picking-types.ts
    └── purchase/
        ├── pages/
        │   ├── purchase-page.ts / .html / .css / .spec.ts
        │   └── purchase-presentation.ts / .spec.ts
        ├── services/
        │   ├── purchase-flow.ts / purchase-flow.spec.ts
        │   ├── purchase-api.ts / purchase-api.spec.ts
        │   └── intent-storage.ts / intent-storage.spec.ts
        └── models/
            └── purchase-types.ts
```

| 責任 | 檔案 | 做什麼／不做什麼 |
| --- | --- | --- |
| 呈現 | `pages/purchase-page.*` | typed form、畫面、輸入提示與本頁clipboard回饋；不直接發 HTTP、改流程通知或決定重試 |
| 純呈現 | `pages/purchase-presentation.ts` | 精確bigint金額、錯誤／欄位／排除文案與未知碼fallback；不改狀態或存取瀏覽器 |
| 應用流程 | `services/purchase-flow.ts` | 持有頁面 signals、固定購買意圖、協調保存／送出／恢復與明確開始新測試；不組 HTTP 或直接操作 storage |
| 資料存取 | `services/purchase-api.ts` | 封裝 HttpClient、辨識回應與技術失敗；不產生 key、不自行重試 |
| 資料存取 | `services/intent-storage.ts` | 讀寫本分頁原意圖、檢查還原資料；不送單 |
| 資料模型 | `models/purchase-types.ts` | 前端消費的型別及外部資料辨識函式；不是 JPA entity，也不取代後端規則 |
| 門市呈現 | `store-picking/pages/store-picking-page.*` | 唯讀清單、分頁、明細與錯誤；首次／重新啟用各觸發一次刷新，不改購買頁 |
| 門市查詢流程 | `store-picking/services/store-picking-flow.ts` | 本頁signals、選取與分頁、取消舊請求、清理訂閱；沒有storage或購買命令 |
| 門市資料存取／模型 | `store-picking-api.ts`／`store-picking-types.ts` | GET、15秒期限、清單／明細辨識、回應page／ID對應；decoder保持純TS供Node真HTTP檢查重用 |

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
| `package.json`／`pnpm-lock.yaml`／`pnpm-workspace.yaml` | 操作 scripts、相依與鎖定版本，以及明確不批准依賴 install scripts 的 `allowBuilds`；專案使用本地 CLI，不需全域安裝 |
| `angular.json` | CLI 的 build／serve／test targets、proxy 與建置設定 |
| `tsconfig.json` | 共用 TypeScript 嚴格規則與 Angular template 檢查 |
| `tsconfig.app.json` | 繼承共用規則，編譯應用程式並排除 `*.spec.ts` |
| `tsconfig.spec.json` | 繼承共用規則，編譯測試並加入 Vitest globals 型別 |

| `tsconfig.e2e.json` | Playwright config／E2E的strict noEmit檢查與Node型別；由根solution references讓IDE找到 |

原CLI三份tsconfig是共用設定加app／unit兩種用途；E2E再用獨立config，不是四個應用程式。app的 `types: []`、unit的Vitest及E2E的Node型別各自隔離。`testing/`只加入spec project，放記憶體storage、獨立測試資料factory與TestBed頁面driver，不打包到app。CLI原先建立的 `public/` 已移除無用示範，真有靜態資產需求再加。

## 第一次啟動

需要 JDK25，以及符合 `package.json` engines 的 Node。建議與 CI 相同的 **Node24.22.3**，版本留在 `.node-version`；Node24.11.1 不符合 Angular22 的要求。專案不需要全域 Angular CLI。

從 repo 根目錄：

```powershell
node --version
pnpm --dir frontend-legacy install --frozen-lockfile
```

`package.json`／`pnpm-lock.yaml` 要保留在 Git；`node_modules` 不提交。換 worktree／重新 clone 後重新 `pnpm install --frozen-lockfile` 即可（鎖檔與 manifest 不一致會失敗，不會改鎖檔），不依賴別的 session 已下載的套件。套件管理器版本由 `package.json` 的 `packageManager` 固定為 pnpm12.6.0。第一次安裝及快取未命中需要網路。實作驗證使用的 job 可攜 Node 不是長期啟動路徑；日常環境請自行透過現有 Node 管理器選擇相容版本，不需照抄暫存目錄。

開兩個終端：

```powershell
# 終端一：repo 根目錄啟動後端；預設每次啟動使用新的合成資料檔
.\backend\gradlew.bat -p backend bootRun --args='--spring.profiles.active=local-dev'
```

```powershell
# 終端二：repo 根目錄啟動 Angular
pnpm --dir frontend-legacy start
```

瀏覽器開 **http://127.0.0.1:4200/**。前端只監聽本機，CLI 透過 `proxy.conf.json` 將 `/api/**` 轉給本機8081後端；沒有放寬 CORS、不需 `.env`。不要同時啟動另一份後端占用同一個DB／8081。port被占用時不要開第二個程序硬搶，先核對自己啟動的程序；正常停止用 Ctrl+C／IDE Stop。

若後端啟動在其他 port，調整該次開發 proxy 的 target 並重啟 Angular。這只是本機開發連線，不是 production 部署方案；`pnpm run build` 產生的靜態檔本身不會轉發 API。

後端的 Swagger／H2 Console 操作仍只維護於 [backend README](../backend/README.md)。**唯一當前 HTTP 契約仍為執行中產生的 OpenAPI**；前端只保留少量消費型別與必要回應辨識，沒有第二份 OpenAPI snapshot、型別產生器或 SDK。

## 試跑時看什麼

1. 開頁／重新整理時自動讀取商品現價與可用量；沒貨的商品一開始就標示「暫無庫存」並停用選取。有貨顯示目前最多可選件數，輸入超量會立即在欄位旁提示，不等離開欄位或按確認；保留輸入值、不彈窗、不默默縮量。修正後才能進入確認畫面，小計／要求總計仍按這次同意內容計算，此時尚未保留庫存。
2. 「確認並送出」才凍結原內容、建立意圖 key，先保存至本分頁，再發送一次。
3. 查看每項首次結果：全量受理或整項排除。全數排除也會保存，不是系統故障。
4. 結果已知後可向後端唯讀查詢。刻意「另買一次」時，會先重新讀取商品並核對環境，相同 scope 才清除舊紀錄、返回選擇；尚不產生新 key 或送單。若後端已重啟，則保留舊意圖、提示明確開始新一輪測試；不是重試鍵。

名稱／價格／可用量來自目前 DB，不是前端硬寫假資料。可用量是帳面量減有效保留量，只是讀取當下的選量上限；其他要求仍可能在送出前占量，後端會鎖定後重新檢查，仍可能整項排除。既有原意圖重播不受目前可用量限制，即使已被自己的保留用完也不會改量或重複保留。確認畫面的小計／總計只按這次凍結的同意價與件數計算，不是最終應付金額；送單仍可能部分或全部不受理。排除項的顯示名稱來自確認畫面，不冒充後端受理快照。異價的觀察值是第一次核價結果，不能當現在價格或自動同意新價。

### 門市待揀：只讀，不是登入

1. 點上方「門市待揀」才首次建立門市頁並讀取清單；每次重新切入或按「重新整理待揀清單」再查一次，不背景輪詢。購買頁保持同一個實例，切回仍保留選量、確認內容或待確認的原意圖。
2. 新合成 DB 沒有待揀要求。先在「買方購買」明確送單，受理且仍有有效保留的項目才會出現在門市清單；全排除不列入。清單是所有測試買方的視圖，不只是目前固定買方。
3. 點某筆「查看待揀明細」讀取受理時保存的名稱、單價、首次受理件數，以及目前有效保留件數；商品後續改名、改價或下架不會改寫快照。
4. 上一頁／下一頁以查詢時的結果切換，沒有全域總筆數；空清單、讀取失敗與尚在載入會分開顯示。較後頁變空仍可返回上一頁；明細查不到也不會清掉整個清單。

**門市沒有供應、取消或認領按鈕。** 查詢只發 GET，不讀寫購買的 sessionStorage、不換 key、不重複送單或增減保留。待揀不是已備齊，查不到待揀明細也不能推論原購買紀錄被刪除或取消。所有畫面都僅供本機合成資料，畫面切換不提供身分或權限保護。

後端重啟預設選新檔，因此清單可能變空；要驗原待揀持久性，依 [backend README](../backend/README.md#local-dev-與資料) 明確沿用同一檔，不清日常 DB。HTTP 欄位與錯誤只維護產生的 OpenAPI；跨層驗收記於[待揀驗證](../docs/store-picking-verification.md)。

### 回應遺失或重新整理

- 網路中斷、等待15秒仍無回應、500／503或格式無法辨識，都顯示「結果待確認」，不能直接宣稱失敗後另買。停止等待不代表後端 rollback，也不是端到端SLA。
- 重新整理只還原畫面，**不自動 POST**；按「確認原購買意圖」才用原 key、原內容確認。
- 首次無法保存恢復資料就不發 POST。收到結果後若保存失敗，仍顯示已知結果，請記下紀錄 ID。
- `sessionStorage` 只保留同分頁最近一次意圖；不承諾關分頁／清除瀏覽器資料後找回。原 key 與後端紀錄 ID 不同；可展開／複製原意圖，但這不是可靠備份或匯入功能。
- 本機 scope 只偵測環境，不是認證。後端重啟／切買方／切 DB 後，舊意圖會標示為「上一輪的測試資料」，不自動套新 scope 或新 key，不自動 POST；即使同DB重啟也如此。只有 scope 確實不同、商品讀取成功且有完整原意圖，才提供「開始新一輪測試」；你明確按下後只清除本分頁恢復紀錄、回到未選取表單，不立即送單。
- 開始新測試**不會取消舊要求或釋放舊保留，也不能證明原要求沒成立**。預設 local-dev 每次後端啟動選新檔，舊檔不刪；若明確指定 datasource URL 沿用檔案，該檔可能仍有上一筆購買。需要核對舊結果時請先保存原 key／內容，勿把「新測試」當成業務取消；同scope衝突、損毀資料或儲存清除失敗仍停止。資料檔選擇及 Console 操作見 backend README；既有不帶 scope 的 Swagger 在同一份DB上的重播能力仍保留。

## 指令、測試與建置產物

**指令取決於目前所在目錄**，不要在 `frontend-legacy/` 裡再次加 `--dir frontend-legacy`：

| 用途 | worktree 根目錄執行 | 已在 `frontend-legacy/` 目錄執行 |
| --- | --- | --- |
| 依鎖檔安裝 | `pnpm --dir frontend-legacy install --frozen-lockfile` | `pnpm install --frozen-lockfile` |
| 開發伺服器 | `pnpm --dir frontend-legacy start` | `pnpm start` |
| 單元／畫面測試 | `pnpm --dir frontend-legacy test` | `pnpm test` |
| 正式建置 | `pnpm --dir frontend-legacy run build` | `pnpm run build` |
| 真後端 HTTP 檢查 | `pnpm --dir frontend-legacy run test:integration` | `pnpm run test:integration` |
| 安裝 E2E Chromium | `pnpm --dir frontend-legacy run e2e:install` | `pnpm run e2e:install` |
| 建置後真瀏覽器 E2E | `pnpm --dir frontend-legacy run test:e2e` | `pnpm run test:e2e` |
| 僅驗既有產物（CI） | `pnpm --dir frontend-legacy run test:e2e:run` | `pnpm run test:e2e:run` |
| E2E 型別檢查 | `pnpm --dir frontend-legacy run typecheck:e2e` | `pnpm run typecheck:e2e` |

- test 執行 `ng test --watch=false`：CLI 內建 Vitest／jsdom 與 TestBed／HttpTestingController；報告在此 legacy 目錄的 ignored `test-results/unit.xml`。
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
pnpm --dir frontend-legacy run test:integration
```

使用自己新建的暫存 H2 file／空閒port，核對實際 OpenAPI 與消費欄位、商品讀取、送單／重播／GET、scope拒絕、門市清單／明細／404與有限庫存一次保留；門市 GET 前後商品回應必須相同。只對該程序啟用本機 Boot admin MBean，JDK Attach helper 先核對資料庫URL再正常關閉；不新增正式 shutdown endpoint、不強殺其他程序。報告僅複製啟停日誌至 `test-results/`，不提交／上傳DB。

### 可重現的 Chromium E2E

先以 `pnpm install --frozen-lockfile` 安裝鎖定相依，再下載該版Playwright配套的Chromium；換clone／worktree不能假設已有node_modules或瀏覽器：

```powershell
# 第一次／鎖檔或Playwright版本變更時；repo根目錄
pnpm --dir frontend-legacy install --frozen-lockfile
pnpm --dir frontend-legacy run e2e:install

# 日常：自動建JAR與Angular，再驗型別並顯示Chromium執行案例
pnpm --dir frontend-legacy run test:e2e --headed
```

- `@playwright/test` 固定1.65.2，僅Chromium、單worker、零重試；不使用個人Edge、瀏覽器profile或全域driver。`e2e:install`會下載Chromium與其配套元件，瀏覽器不入Git。Playwright版本改變後須重跑安裝；使用自訂 `PLAYWRIGHT_BROWSERS_PATH` 時，安裝與執行須使用同一值。
- 預設 `test:e2e` 的順序是 `build:backend → build → test:e2e:run`；後者執行 `typecheck:e2e → playwright test`。可直接附 `--headed` 或 `--grep 關鍵字`（pnpm 會把額外參數接到腳本最後一個指令；**不要**像 npm 那樣再加 `--`，pnpm 會原樣傳給 Playwright 而被當成檔名過濾）；先前步驟失敗就不進下一步，不每輪安裝、下載或clean。Windows／Unix由 `scripts/build-backend.mjs` 選正確Wrapper執行方式。
- `bootJar`只產生可執行JAR，`ng build --configuration production`把TS／template／CSS編譯、打包與最佳化至 `dist/frontend/browser`；兩者完成後退出，**不是啟動服務，也不代表部署production**。E2E fixture才執行JAR、服務靜態檔、正常停止；production前端仍可對local-dev合成後端。
- `test:e2e:run`明確重用已建置產物，適合CI先前已build的步驟；**不判斷來源是否較新**。IDE直接點Playwright或 `pnpm exec playwright test`也繞過pnpm建置／型別檢查，可能用到舊產物；日常用預設入口避免此誤會。
- `playwright.config.ts` 管探索／期限／報告，`tsconfig.e2e.json`獨立strict noEmit檢查。Playwright本身只轉譯；root references補足IDE專案歸屬不等於取消CLI型別檢查。
- `e2e/fixtures/app.fixture.ts`依賴順序串接test-scoped backend、frontend、browser session與POM／traffic／API；實作各在 `runtime/`。每test獨立H2 file、JVM home／temp、隨機loopback port與browser context，不讀.env、不用8081／4200、不重用開發服務；依賴反向正常收尾。
- `e2e/purchase.spec.ts`保留兩條購買流程：明確確認後才真201受理；以及真後端先提交201後刻意丟失回應、同分頁reload零自動POST、手動以原key／scope／內容恢復200且不再次保留。`e2e/store-picking.spec.ts`另驗真送單後門市清單／明細、唯讀刷新與切回買方不丟結果或重複保留。沒有mock後端或捏造receipt，不改產品規則。
- 與HTTP runner一樣，使用 `integration/StopBackend.java` 核對自有PID／datasource URL後正常關context，要求Spring／Hikari關閉日誌及exit0；失敗保留自有暫存診斷並報錯，不用強殺冒充成功。強制終止測試runner無法保證fixture清理完成。
- DB／編譯helper／Console設定留在測試擁有的OS暫存目錄（本工作階段則用job tmp），不複製或上傳。JUnit在 `test-results/e2e/junit.xml`，每test backend日誌在其artifact目錄；失敗時另保存screenshot與trace，不清除既有unit XML或HTTP日誌。trace含合成要求／回應，仍應只用假資料。

#### E2E 閱讀順序與 selector 規則

```text
e2e/purchase.spec.ts            購買情境與HTTP／原意圖／一次保留斷言
e2e/store-picking.spec.ts       門市查詢與切回買方；不額外POST或改保留
├── pages/store-picking-page.ts 門市導覽、具名清單／明細與私有Locator
├── pages/purchase-page.ts      私有具名Locator與UI意圖；purchaseUi集中定位名稱
├── network/purchase-traffic.ts POST觀察、真201提交後丟交付、原意圖捕捉
├── api/purchase-api.ts         真GET與既有decoder，不是mock或通用SDK
└── fixtures/app.fixture.ts    typed依賴／try-finally；不含server與瀏覽器底層實作
    └── runtime/               owned-backend、frontend-server、browser-session
```

| 順位 | Locator | 適用情境 |
| --- | --- | --- |
| 1 | `getByRole()` | region／button／checkbox／spinbutton等語意元素，配accessible name與scope |
| 2 | `getByLabel()` | role不適合或不足以辨識的表單欄位 |
| 3 | `getByText()` | 使用者可見的非互動文字 |
| 4 | `getByTestId()` | 缺少穩定語意或需明確識別的區塊，須說明理由 |

這不是執行時依序試selector的fallback機制。商品使用真fieldset／legend群組，POM先按商品名稱／ID找group，再用checkbox與spinbutton名稱操作；按鈕依具名region縮限。結果文字及供應限制不依賴class／tag鏈；spec不暴露raw Page／Locator、不用first／nth掩蓋多匹配。POM的定位名稱集中，但購買斷言不匯入被測應用文案或計算而自證。

Angular TestBed沒有Playwright Page，`testing/purchase-page-driver.ts`使用集中、scoped的DOM查找／事件，並非另造locator引擎。data-testid可繼續供這類測試使用，不代表E2E應越過更好的role定位。

#### 先理解測試中的幾個詞

- **test case（案例）**是一個 `it(...)`／`test(...)` 所驗證的情境；**test suite（測試群組）**把相關案例放在 `describe(...)` 裡。`it.each(...)` 的每筆資料會各跑一個案例，不能只數程式裡有幾個 `it` 就當實際測試數。
- 一個案例通常分成 **Arrange（準備狀態）→ Act（觸發動作）→ Assert（檢查結果）**。例如先放入損毀的分頁資料，再初始化流程，最後驗「保留資料、停止送單、沒有POST」；不只是驗程式沒拋錯。
- **fixture**提供案例需要的物件／資料／資源，並可配對準備與清理。本案 backend／frontend／browser fixtures 都是每案例各自一份，不與上一個案例共用DB或分頁。
- **beforeEach**是群組內每個案例前執行的共同步驟，不代表共用同一份狀態。E2E的確認頁前置用本檔describe內的beforeEach；先建立traffic觀察器，才開頁／選商品／確認總計160與零POST。若把它放beforeAll而共用已送過單的頁面，案例就會互相污染。
- **helper**是具名的重用操作，不會自己在每個案例前執行。Flow測試的 `submitConfirmedPurchase()`回傳尚未回覆的測試HTTP要求，各案例仍自行決定回成功、錯誤或斷線；`restoreFlow(catalog)`代表同分頁重新整理後還原，刻意保留GET未完成的案例不使用它。
- **traffic**在本案是瀏覽器與後端之間的HTTP請求／回應觀察，不是壓力測試或吞吐量。`postCount`數瀏覽器實際發出的購買POST；`observeSubmission`先開始觀察再按鈕；`loseCommittedResponse`先收到真後端201，再刻意丟掉回瀏覽器的交付；它不會自己另建一筆購買。
- **載入前**要指出時點：本測試通常指 `PurchaseFlow.initialize()`開始讀sessionStorage與GET商品之前，不是npm安裝或build之前。**商品載入完成前**則是GET已發出、回應尚未處理；兩者不同，前者要先準備舊分頁資料，後者要測等待時不能清掉原意圖。
- **test double（測試替身）**以可控制的代替品隔離外部系統。`MemoryStorage`是假儲存物件；`HttpTestingController`攔下Angular HTTP，由測試用 `flush`提供指定回應，沒有打真Spring。E2E回應遺失的route則真的轉送後端，與捏造成功回應不同。
- **POM（Page Object Model）**把「頁面怎麼操作」與locators集中；案例只描述買什麼與預期結果。它不是資料庫的entity，也不負責啟動後端。
- **scope**是這次本機後端啟動的環境識別，不是登入。**原意圖key**綁定同一份購買內容，**receipt ID**是後端保存結果的識別；測試會分別驗它們，避免斷線後偷偷換key另買。

#### 目前測試地圖：哪裡是真的，哪裡是替身

以下是現有範圍，不是「所有邊界都已涵蓋」或程式碼coverage百分比。161項前端測試包含純函式、隔離服務及Angular component整合，不能全部當作狹義單元測試；後端33項是啟動真Spring／H2的整合測試，沒有另外一批同數量的純Java單元測試。

| 層次 | 真實元件／替身 | 可以抓什麼／不能證明什麼 |
| --- | --- | --- |
| 前端純函式／服務 | 真decoder／格式化／服務；服務外部使用可控制的HTTP或storage替身 | 快速驗邊界、錯誤與資料保全；不能證明真後端回應符合契約或瀏覽器排版 |
| Angular component／流程整合 | 真TestBed、template、typed form、Flow／API／storage；jsdom與假HTTP／MemoryStorage | 表單互動、畫面更新、狀態轉移、讀取／儲存順序；不是Chromium、沒有真DB |
| 後端整合（33項） | 真Spring Boot、Flyway／JPA／H2暫存檔；HTTP案例走真loopback埠 | 交易、資料持久化、鎖競爭、端點及本機安全護欄；不是正式認證、瀏覽器或負載測試 |
| 獨立HTTP gate | Node腳本啟動真JAR／H2，用真HTTP與前端decoder | 執行中OpenAPI／JSON是否能被實際前端辨識，201／200／GET／scope拒絕與一次保留；不操作Angular畫面，不另算固定JUnit案例數 |
| Chromium E2E（3項） | 真瀏覽器＋production Angular＋真JAR／H2；回應遺失案例在真201之後才丟交付 | UI到DB的購買／恢復／門市唯讀查詢流程；不代表所有單元測試錯誤分支都有真瀏覽器驗過 |

**前端161項／11個spec檔**（含表格測試展開後的數量；此數目是Angular測試，不含E2E）：

| Spec | 項數 | 現有保護重點 |
| --- | --- | --- |
| `purchase-types.spec.ts` | 18 | 1～100項、正整數／int32、重複商品、未知JSON、合法原意圖、受理／排除形狀與未知reason、receipt按商品而非排列對應 |
| `purchase-presentation.spec.ts` | 13 | 已知／未知錯誤文案、原型名稱安全fallback、欄位路徑、bigint精確金額 |
| `intent-storage.spec.ts` | 8 | 讀取受阻、JSON損毀、版本／origin不符、原意圖損毀、寫入／清除失敗不丟舊資料 |
| `purchase-api.spec.ts` | 14 | 不能辨識的成功回應、非契約錯誤、異價觀察值、GET不同receipt拒絕、15秒逾時不自動重試、無效商品回應 |
| `purchase-flow.spec.ts` | 26 | 保存後才POST、雙擊一次key、斷線／500／503原意圖保留、首次拒絕與未知結果分開、scope防護、另買先fresh GET、原意圖可用量0仍可恢復 |
| `purchase-page.spec.ts` | 11 | 真表單確認後才送、確認金額不跟後續讀價變動、超量即時提示且不截量、缺貨停用、切換測試重建表單、group／label、clipboard回饋及大整數顯示 |
| `app.spec.ts` | 4 | 原入口、門市首次選用才讀取；切換後保留同一購買頁的editing／confirming／uncertain、表單與原意圖，不讀寫storage或自動POST |
| `store-picking-types.spec.ts` | 39 | 清單／明細unknown JSON、UUID／時間、正整數、分頁／offset／hasNext、唯一值、受理與有效保留關係 |
| `store-picking-api.spec.ts` | 12 | GET分頁、回應page／size／ID對應、404與讀取錯誤分開、15秒逾時不重試、不帶購買key／scope |
| `store-picking-flow.spec.ts` | 10 | 明確啟用、刷新／分頁／選取、較後空頁可返回、取消舊請求與銷毀清理、明細404不抹清單、不輪詢／POST |
| `store-picking-page.spec.ts` | 6 | 載入／空／錯誤、手動重讀、固定快照與較少保留、404與錯誤文案、分頁、active生命週期與唯讀限制 |

**後端33項／8個整合測試類別**（`backend/src/test/java/com/pxgo/`）：

| 類別 | 項數 | 現有保護重點 |
| --- | --- | --- |
| `H2BootstrapIntegrationTest` | 1 | 真file DB／migration／JPA／health、已提交資料重啟保留、正常釋放檔案 |
| `LocalDevelopmentIntegrationTest` | 11 | 預設新檔／舊檔保全、受保護位置／別名／不安全連線與綁定拒絕、fixture回滾與拒絕異常資料、既有migration升級、Console暫存清理 |
| `LocalDevelopmentScopeIntegrationTest` | 3 | 錯scope在保存前拒絕、正確原意圖不重複保留、重啟scope與不帶header重播相容 |
| `LocalWebToolsIntegrationTest` | 3 | 生成OpenAPI與本機工具入口、Console預填同檔且不建立連線、非local-dev不開工具 |
| `ProductListIntegrationTest` | 3 | 可售清單含零庫存、available為book減reserved、原意圖重播不受0限制、非local-dev不載假資料 |
| `PurchaseConcurrencyIntegrationTest` | 4 | 同買方重疊重播一次保留、不同買方競爭不超賣、鎖定後再判價格與可用量、鎖逾時可沿原key確認 |
| `PurchaseSubmissionIntegrationTest` | 3 | 受理／全部排除皆保存、真正flush後可回滾、首次／重播／GET及輸入錯誤、買方歸屬、跨重啟結果不變 |
| `StorePickingIntegrationTest` | 5 | 跨買方、下架／改價後固定快照、混合／全排除、排序與分頁／錯誤、重播不重複、同檔重啟、非local-dev與成功／失敗GET不改資料 |

**永久E2E共三條：**確認頁總計160且零POST後明確建立白米2件、真201／available18；真201提交後遺失交付、同分頁reload零自動POST、手動原key／scope／body真200／同receipt，available仍18而不是16；另驗門市先空清單、真送單後查清單／固定明細、刷新與切回買方後原receipt／原意圖保持、仍只有一次POST與一次保留。實際結果見[待揀驗證](../docs/store-picking-verification.md)，未跑完不能只憑新增spec稱已驗。單元／整合層定位細節，E2E只保留高價值全路徑，兩者互補。

**建置／型別檢查、CI與臨時探針另看：** `tsc`／strictTemplates／Javadoc／bootJar檢查可編譯與可打包，不等於實際業務行為測試。CI只是自動執行已定義的gates，沒被path filters觸發的job不能算通過。此前IDE projectInfo、缺產物重建、四種故障清理與桌面／手機截圖是已記錄的實作驗證；暫時probe已移除，**不是每次CI都重新跑的永久回歸矩陣**。

**目前界線與缺口：**沒有正式登入／權限安全測試（固定買方與門市畫面都不是登入）、付款、門市認領／供應回報、取消／釋放／到期等尚未實作功能。待揀只有唯讀清單與明細。沒有壓力／效能、跨裝置／多分頁競爭或多瀏覽器完整矩陣；少量受控並行測試不等於高負載保證。手機排版與工具登入的人工／scratch證據不等於永久E2E；三個永久案例也沒有逐一驗storage封鎖、所有錯誤畫面、跨後端啟動恢復或主機當機／斷電。測試數不代表分支覆蓋率，未產生並審閱coverage報告就不宣稱完整覆蓋。

設計新測試時，從「正常／邊界輸入、舊狀態／錯環境、相依失敗、等待中重按、先提交後斷線、同時競爭、重啟」逐一問：**會不會產生錯誤購買、重複保留或丟掉恢復材料？** 再在能可靠製造該狀態的最小測試層驗行為，不把每一種失敗都硬塞成慢E2E。

#### 本機修改與 CI 驗證對照

| 修改 | 最小相關檢查 |
| --- | --- |
| 一般Markdown | 差異、連結、命令；不重跑應用湊數 |
| 後端src/main或相依 | `gradlew check bootJar javadoc`，影響購買／HTTP再跑integration／E2E |
| 前端應用／template／CSS | Angular `test`、strict `build`；購買操作另跑一鍵E2E |
| 單元測試 | 對應Angular或後端測試 |
| E2E POM／runtime／fixture | `typecheck:e2e`與三個真E2E，生命週期改動另驗失敗正常清理 |
| 相依／lockfile | `pnpm install --frozen-lockfile`與受影響gates；Playwright換版另裝配套Chromium |
| CI workflow | 定義檢查及exact head的hosted結果，不借舊綠燈 |

[Frontend CI](../.github/workflows/frontend-ci.yml)保留鎖檔安裝、Angular測試、strict build與HTTP gate，再安裝Chromium／Linux系統相依，以 `test:e2e:run` 驗既有產物；報告沿用既有artifact。Backend CI獨立驗後端測試／Javadoc／JAR，沒有觸及path filters則記不適用。真正通過的head／執行證據與未驗範圍見 [Angular驗證](../docs/angular-verification.md)，不能只因workflow有步驟就宣稱browser CI已通過。
