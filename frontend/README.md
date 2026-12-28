# Angular 商品查詢與數量試算

這是重新建立的最小 Angular 學習環境；原本的購買／門市 Angular 完整保存在 [frontend-legacy/](../frontend-legacy/README.md)，plain JS 完成品在 [frontend-plain/](../frontend-plain/README.md)。現在不需要再搬目錄或執行 `ng new`。

目前已接上 **按鈕 → HttpClient → 資料辨識 → signal → template**：手動 GET 商品、顯示名稱／整數單價／可用量，並區分載入中、成功、空清單與失敗。`firstValueFrom` 訂閱 HttpClient 的 Observable 並轉成 Promise，`await` 等待結果後沿用原本的辨識與收尾。開頁與 reload 不自動查詢，不做送單或儲存。

[Angular 商品查詢教材](../docs/learning/angular-products.md) 第 3～7 節保留最初 fetch 版本的學習順序，第 10 節對照已完成的 HttpClient 替換。**fetch 基準保存在提交 `629da4b`，目前應用已使用 HttpClient**；沒有加入自訂 service 或舊版 Flow。

[數量輸入與 computed 小計](../docs/learning/angular-quantity-subtotal.md) 已於2026-12-20套用；本輪依使用者新要求改採原生 `type="number"` 與 numeric 鍵盤提示，不加自訂加減鈕。每列初始0，事件直接讀瀏覽器的 `validity.valid`／`valueAsNumber`，signal保存顯示值與合法數量或null的普通快照，統一提示錯誤，computed只組合畫面列與表格下的一個試算小計；重查清空、reload不保存。瀏覽器可能阻擋或清空非法文字，不再保證保留任意非法原文。這是既有狀態驅動畫面的應用增量，不要求逐語法解鎖；不加入送單、儲存／恢復或新測試工具鏈；最新原生validity簡化版已獨立通過strict build與37項隔離Chromium檢查。

`number` 欄位使用 `min="0"`、對應該列可用量的 `max`、`step="1"` 與 `required`，提供原生鍵盤／spinner步進；這些屬性描述瀏覽器限制，不保證手動輸入永遠有效。合法性直接取原生 `validity.valid`，數值取 `valueAsNumber`，只補 `Number.isSafeInteger` 保護；不再重寫空白、非負、整數與上限分支，也不保存DOM元素。`2.0`、`2e1`若符合原生約束且為安全整數也可有效。不自動截值或補0；所有無效輸入採統一提示，詳見教材第16節。

## 現在看哪些檔案？

```text
frontend/
├── package.json / pnpm-lock.yaml    固定相依與操作指令
├── pnpm-workspace.yaml              pnpm設定：明確不批准依賴的install scripts
├── angular.json                     CLI 建置／本機代理設定
├── proxy.conf.json                  /api/** → 127.0.0.1:8081
└── src/
    ├── main.ts                      啟動 App
    ├── index.html                   放置 app-root
    ├── styles.css                   全域基本樣式
    └── app/
        ├── app.ts                   手動查詢、來源 signal、保存數量快照與 computed 小計
        ├── app.html                 載入、表格與試算顯示，數量格使用 app-quantity-field
        ├── app.css                  本頁排版
        ├── quantity-field.ts        數量欄位子元件：input／output 與原生驗證
        ├── quantity-field.html      數量 label／input／就地錯誤
        ├── quantity-field.css       數量欄位局部樣式
        └── app.config.ts            CLI 的全域錯誤監聽設定
```

standalone、strict TypeScript／strictTemplates、CSS 與 HttpClient；沒有 Router、SSR、Forms、自訂 service／Flow、effect 或狀態庫，也沒有 formatter／linter。未使用的 CLI 測試設定與 IDE 範本不保留。HttpClient 與 RxJS 使用現有相依，不為替換新增套件，資料辨識及畫面流程保持不變。

## 啟動：在這份工作區的 repo 根目錄

開啟的是**同時包含 `frontend/`、`frontend-legacy/`、`frontend-plain/` 與 `backend/` 的工作區**。主目錄或另一個 worktree 不會因名稱相同就自動擁有本輪修改。可先確認：

```powershell
Get-Location
Test-Path .\frontend\src\app\app.ts
Test-Path .\frontend-legacy\angular.json
Test-Path .\frontend-plain\app.js
```

需要 JDK25，以及相容的 Node與pnpm；沿用 Node24.22.3、Angular22.3.0，套件管理器為 `package.json` 的 `packageManager` 所固定的 pnpm12.6.0（可用 Corepack 或自行安裝該版）。重新 clone／換工作區後依鎖檔安裝：

```powershell
pnpm --dir frontend install --frozen-lockfile
```

`--frozen-lockfile` 不改 `pnpm-lock.yaml`，鎖檔與 manifest 不一致就失敗，等同先前的 `npm ci`。pnpm12 對有 install script 的依賴要求逐一決定，否則安裝失敗；`pnpm-workspace.yaml` 的 `allowBuilds` 把目前的4項（`@parcel/watcher`、`esbuild`、`lmdb`、`msgpackr-extract`）明確設為 `false`，與先前不批准 install scripts 的立場一致。

不用全域 Angular CLI，不必重跑生成指令，不搬用 legacy 的 node_modules 或 lockfile。Playwright 等瀏覽器測試工具僅在 legacy，沒有裝入新的學習應用。

### 終端一：既有後端

如果你的 local-dev 後端已在8081執行，可繼續使用，**不要再啟動第二份**。否則從工作區根目錄：

```powershell
.\backend\gradlew.bat -p backend bootRun --args='--spring.profiles.active=local-dev'
```

預設每次啟動選新的合成 H2 file，不清日常 DB 或舊 run 資料。Swagger／Console 的操作與限制仍見 [backend README](../backend/README.md)。

### 終端二：新版 Angular

```powershell
pnpm --dir frontend start
```

開 **http://127.0.0.1:4200/**。應看到商品查詢與「尚未載入商品」，不是完整購買／門市畫面。按「載入商品」才發一次 GET；等待時停用按鈕並清掉舊表格，完成後恢復。

- 改 App／template／CSS 並儲存，CLI 會重新編譯，不需重建後端。
- 網站在4200；`/api/products` 先到4200，再由 CLI 代理到8081。已接好 proxy，不需改 CORS 或在 JS 寫死後端主機。
- 直接開 **http://127.0.0.1:4200/api/products** 可以檢查代理 JSON；這是你手動讀 API，不代表起步 App 會自動 GET。
- 4200或8081已被占用時先確認既有程序。不要強殺別人的服務，也不要接受自動改埠後仍開舊網址；可先在自己啟動的終端正常 Ctrl+C。
- 兩個終端都用 Ctrl+C 正常停止。本輪驗證只停止驗證自己建立的程序，不會停止你已開的服務。

## 建置與測試的界線

```powershell
pnpm --dir frontend run build
```

這會以 strict TypeScript／template 編譯新起點並退出，產物在 `frontend/dist/pxgo-frontend/browser/`，**不是啟動網站或完成商品查詢驗收**。不要用它取代 `pnpm start`。

```powershell
pnpm --dir frontend test
```

2026-12-24 起新版有最小永久測試：`ng test`（`@angular/build:unit-test`，Vitest ＋ jsdom）執行 `src/app/products-api.spec.ts` 的12項 `ProductsApi` service 測試，用 `HttpTestingController` 的假回應，**不證明真後端格式**，也沒有元件或真瀏覽器測試。各工具與 `angular.json` 的逐項說明見 [測試工具與 angular.json 逐項說明](../docs/learning/angular-test-and-config.md)。舊版的161項 Angular、真 HTTP 與3項 Chromium 仍在 legacy，參見 [legacy 操作說明](../frontend-legacy/README.md)。CI 同時建置新版並保留舊版全部 gates；沒有因為換目錄而刪測試或 skip。

先前 fetch 基準（`629da4b`）通過 strict build，以及25項暫存 Chromium 檢查：初始零 GET、點擊一次真 GET、等待時停用／清舊結果、再次查詢不累加、空清單、必要欄位與重複 ID 拒絕、HTTP503／網路／JSON 失敗、失敗後可手動恢復、reload 不自動查詢，以及零可用量與商品名純文字呈現。桌面／手機截圖已檢視。

正常查詢經真 CLI proxy 連到自有 Spring Boot／暫存 H2；負向回應只攔截該獨立 browser context，沒有改 DB 或日常服務。自有 serve 與 JVM 均正常關閉，Spring／Hikari shutdown、exit0，DB 最後零購買要求、零保留。第一次檢查曾因缺少提示區而失敗，補回 template 的 `message()` 綁定後通過；不是忽略失敗或刪斷言。這些是本機暫存檢查，不是已加入 repo 的永久新版 E2E，也不能冒稱 hosted CI 已驗完整新版行為。

### 2026-12-17：HttpClient 對照收尾

使用者已試跑正常查詢；目前 HttpClient／firstValueFrom／await 版本另行通過 strict production build，以及與 fetch 基準相同的25項暫存 Chromium 檢查，桌面／手機截圖已檢視。沒有沿用 fetch 的舊結果充當這次驗收。

正常 GET 經真 Angular CLI proxy 連到自有 Spring Boot／暫存 H2，負向回應只攔截獨立 browser context。確認一次點擊只有一次 GET、等待時清舊結果／停用、空清單、格式錯誤、HTTP／網路／JSON 失敗、手動恢復與 reload 初始狀態均保留。自有 serve 正常關閉，JVM 經 PID／datasource 核對後正常 Spring／Hikari shutdown、exit0，DB 最後零購買／零保留；未動使用者服務或日常資料。

這一站到此收尾：元件保存狀態與方法、template 綁定事件與 DOM 呈現、HttpClient 的訂閱透過 firstValueFrom 轉成 Promise，再以 await 接續；資料辨識與 catch／finally 不變。沒有新增套件、service、Flow 或永久測試工程，後續學習不由這次收尾自動開始。

### 2026-12-20：數量與小計增量

以下是**先前文字輸入版的歷史證據，不是本輪 number 版驗收**：先完成輸入／驗證，再接 computed 小計與重查清空，兩個增量各自通過 `npm --prefix frontend run build`。該版實際 production build 在隔離 Chromium 通過34項暫存瀏覽器檢查，涵蓋有效加總、原文保留／就地錯誤、全0、超量、安全整數、重查等待／清空、失敗／空清單、reload與零自動請求；桌面／手機截圖已檢視。API使用該browser context內的合成替身，17個請求全是明確的商品GET，編輯不發HTTP／POST；沒有啟動Spring、重驗CLI proxy或操作DB。

該輪首測因太早讀取狀態文字而失敗，改為等待預期狀態後完整重跑全過，未刪斷言或改應用湊綠燈。沿用legacy既有Playwright，沒有新增套件／永久測試target，manifest／lockfile未改；沒有重跑legacy或hosted CI。完整範圍與限制見 [教材第14節](../docs/learning/angular-quantity-subtotal.md#14-2026-12-20文字版套入與歷史驗證)。使用者已試跑文字版並確認階段切法合理，之後明確要求改用 number 欄位，不再保證保留任意非法原文。

number版另行通過 `npm --prefix frontend run build` 與34項隔離Chromium檢查，含原生上下步進、min／動態max／step／required、空白、未完成數字、字母阻擋、數值寫法、手動小數／負數／超量、原有重查／失敗／reload流程。17個請求全是明確商品GET，沒有POST或未捕捉頁面例外；桌面1280與375寬度截圖已檢視。API仍為browser替身，不是本機真後端／proxy或實體手機驗收；首輪修正對原生錯誤旗標的過窄假設後完整重跑全過，詳見 [教材第15節](../docs/learning/angular-quantity-subtotal.md#15-2026-12-20改用原生-number-與發布)。

後續原生validity簡化版另通過strict build與37項隔離Chromium檢查，含暫改min／max／step以確認原生定義確實決定試算；採統一提示，沒有重複手寫範圍分支，詳見 [教材第16節](../docs/learning/angular-quantity-subtotal.md#16-2026-12-20讓原生約束真正接手驗證)。

PR #10已由使用者合併為 `8b0b6e7`；其確切合併後CI與清理狀態見 [roadmap](../docs/roadmap.md)。本機main已同步，使用者已停止舊服務；舊本機／遠端分支及worktree登記皆不存在，僅Windows拒刪的空目錄待正常釋放。未強停程序、強刪或重試鎖定目錄。

### 第四站：父子元件的資料與事件

完整教材見 [Angular父子元件](../docs/learning/angular-components.md)。2026-12-21已依使用者要求把數量欄位抽成 `QuantityField` 子元件並接進正式App：狀態仍由App持有，子層以 `input()` 接值、以 `output()` 回報普通 `{ raw, quantity, error }`。沒有新增套件、service、effect或測試工具，manifest／lockfile未改。

驗證：`npm --prefix frontend run build` 通過，並由使用者手動確認行為與抽取前一致。這不是新的自動化瀏覽器回歸；教材第10節的38項是抽取前的隔離原型檢查，也不能當成hosted CI、真後端／proxy或實體手機證據。

PR #11已合併為 `fe8a2e7`，最終功能head為 `f3f8a0e`；本輪已核對main確實有QuantityField接線，使用者也確認第4站及其worktree清理完成。此處不冒稱本輪另外重跑第4站的hosted CI或自動化回歸。

### 第五站先讀：商品查詢service與DI

[第5站完整教材](../docs/learning/angular-products-service.md) 將以一個 `ProductsApi` 封裝HTTP與回傳辨識，App只保有畫面與選量／小計狀態；不把root service變成商品快取或全域store。2026-12-23已正式實作：**App改注入ProductsApi，不再直接使用HttpClient**（`src/app/products-api.ts`）。新工作區 `angular-service-learning` 依自己的lockfile安裝相依，接線後strict build通過、使用者瀏覽器載入確認正確；教材階段的14項替身契約檢查不是瀏覽器或真HTTP驗收。重查、空清單、格式錯誤、HTTP失敗與選量／小計已另以Chrome headless＋假API做21項回歸全過（見教材第11節），不沿用舊案例；不是真後端或跨瀏覽器驗收。

## 這輪不加入什麼？

只做已確認的手動商品 GET、每列數量與瀏覽器試算。沒有送單、門市切換、儲存／恢復、跨分頁同步、輪詢、重試或自訂逾時。試算不保留庫存、不確認價格或供應。業務功能仍暫停，這個環境不是可營運版本，不得公開部署或放真實資料。
