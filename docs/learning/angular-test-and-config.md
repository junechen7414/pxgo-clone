# 測試工具與 angular.json 逐項說明

這份接在 [主線教材第三章（測試）](angular-mainline-topics.md#第三章測試) 之後，回答三個問題：**vitest、jsdom 這些名字各是什麼？`angular.json` 每個欄位在設定什麼？測試裡的「假回應」算不算 Mock？**

> **狀態（2026-12-24）：** 本文對應的測試設施已實際加入 `frontend/`，並**實際執行過**：`pnpm --dir frontend test` 12 項通過、`pnpm --dir frontend run build` 通過；另外故意讓 `load()` 在 HTTP 失敗時回 `[]`，確認「HTTP 500 拒絕」那項測試會變紅，之後已還原。
> 這只證明 `ProductsApi` 在**測試自己寫的假回應**下行為正確，不證明真後端的回應格式（見第 2 節）。

---

## 1. vitest、jsdom 與 Angular CLI：誰負責什麼

先用 Java 世界對照：

| 名字 | 是什麼 | Java／Spring 對照 | 在本專案的角色 |
| --- | --- | --- | --- |
| **Vitest** | 測試框架：提供 `describe`／`it`／`expect`、執行測試、回報結果 | JUnit ＋ AssertJ | 真正「跑測試、判斷過不過」的東西 |
| **jsdom** | 用純 JavaScript 在 Node 裡**模擬瀏覽器的 DOM**（`document`、元素、事件），沒有真的畫面 | 沒有直接對照；像是「不開瀏覽器的假瀏覽器環境」 | 讓需要 `document` 的程式能在 Node 裡跑 |
| **`@angular/build:unit-test`** | Angular CLI 的測試 builder：先用跟 `ng build` 同一套工具把 TypeScript／Angular 編譯好，再交給 Vitest 跑 | Gradle 的 `test` task：負責編譯再呼叫 JUnit | `ng test` 實際呼叫的東西 |
| **`TestBed`** | Angular 提供的測試用 DI 容器：可以建立一個「小型 Angular 環境」，替換 provider | `@SpringBootTest` ＋ `@MockBean` 的味道 | 在測試裡取得 `ProductsApi`、換掉真 HTTP |
| **`HttpTestingController`** | 取代真正的 HTTP 傳輸，讓測試**手動決定**請求有沒有回、回什麼 | `MockRestServiceServer` | 假後端 |

它們的關係：

```text
pnpm --dir frontend test
  → ng test --watch=false
     → angular.json 的 "test" target → @angular/build:unit-test
         1. 編譯：讀 tsconfig.spec.json，把 *.spec.ts 與被測程式編譯好
         2. 執行：交給 Vitest（預設 runner）
         3. 環境：沒指定瀏覽器 → 在 Node 裡跑，DOM 由 jsdom 提供
```

### 為什麼 `ProductsApi` 的測試也需要 jsdom？

`ProductsApi` 本身沒有碰 DOM，但 `TestBed` 要初始化 Angular 的瀏覽器測試平台，那需要 `document`。所以 jsdom 是「環境前提」，不是「這個測試在驗 DOM」。**等到第一個元件測試（驗 template、事件）才會真的用到 DOM 行為。**

官方 schema 對此的說法是：沒設定 `browsers` 時，Vitest runner 在 Node 環境執行，若有安裝 `happy-dom` 就用它，否則用 `jsdom`。本專案只裝 jsdom，所以是 jsdom。

### jsdom 不是真瀏覽器

| 問題 | jsdom | 真瀏覽器（Playwright／Chromium） |
| --- | --- | --- |
| 速度 | 很快 | 慢 |
| 排版、CSS、真實鍵盤與 `<input type=number>` 行為 | **不可靠或不存在** | 真實 |
| 適合 | service、元件的綁定與事件邏輯 | 端到端行為 |

注意：[`QuantityField`](../../frontend/src/app/quantity-field.ts) 依賴原生 `validity`（數字欄位的瀏覽器約束）與真實的輸入行為（spinner、鍵盤阻擋非法字元）。jsdom 是模擬，**不保證與真瀏覽器一致**。所以未來測 `QuantityField` 時，jsdom 通過不等於真瀏覽器通過，這一塊需要真瀏覽器（legacy 用 Playwright）。這是你之後遇到元件測試時要記得的界線。

### 新增的檔案與設定

| 檔案 | 變更 | 為什麼 |
| --- | --- | --- |
| [`package.json`](../../frontend/package.json) | devDependencies 加 `vitest 5.1.2`、`jsdom 31.0.0`（與 legacy 同版、釘死版本）；scripts 加 `"test": "ng test --watch=false"` | `--watch=false`：跑一次就結束，才適合 CI |
| [`angular.json`](../../frontend/angular.json) | 加 `test` target，builder 為 `@angular/build:unit-test` | 讓 `ng test` 知道怎麼測 |
| [`tsconfig.spec.json`](../../frontend/tsconfig.spec.json) | 新增，`types: ["vitest/globals"]`，只包含 `*.spec.ts` | 測試檔需要 `describe`／`it`／`expect` 的型別；一般 app 不該看到這些 |
| [`products-api.spec.ts`](../../frontend/src/app/products-api.spec.ts) | 新增，12 項 | 對應第三章 3.4 的五項契約 |
| [`frontend-ci.yml`](../../.github/workflows/frontend-ci.yml) | 在 build 之後加一個 test 步驟 | 讓測試在 CI 重跑 |

`tsconfig.app.json` 原本就有 `"exclude": ["src/**/*.spec.ts"]` 與 `"types": []`，所以測試檔不會被打包進產品，也不會污染 app 的型別。

---

## 2. 「Mock」：你的理解對不對？

你問的是：整份測試看不到 Mock，是不是因為 `HttpTestingController` 的回應是測試自己寫的？

**對，而且那個東西其實就是一種替身（test double），只是 Angular 不叫它 Mock。**

看測試裡的這兩行：

```ts
const result = api.load();                                       // ① 真的呼叫 ProductsApi
http.expectOne('/api/products').flush({ items: [validItem] });   // ② 測試自己「扮演後端」
```

- ① 是**真的** `ProductsApi`，真的 `HttpClient`、真的 `readProducts` 辨識邏輯。
- ② 的 `flush(...)` 是**測試寫的假回應**。沒有網路、沒有 Spring。`expectOne` 同時確認「確實發出一個 GET `/api/products`」。

所以：

| 被驗證的 | 沒被驗證的 |
| --- | --- |
| 前端對「這份假回應」的處理是否正確 | 真後端是否真的回這個格式 |
| 前端有沒有發出預期的請求 | 後端欄位改名時，前端會不會跟著壞 |

這就是第三章 3.5 說的重點。比喻：**這像是你自己出考題、自己答、自己改**：能抓到前端邏輯寫錯，抓不到「出題者（後端）改了題目」。

### 為什麼沒出現 `vi.mock`／`vi.fn`？

Vitest 有自己的 Mock 工具（`vi.fn()` 做假函式、`vi.mock()` 換掉整個模組）。這份測試**沒用到**，因為：

1. 我們要測的 `ProductsApi` 唯一的外部依賴是 HTTP，而 Angular 已提供專門的替身（`provideHttpClientTesting()`），比自己 mock `HttpClient` 更貼近真實行為（請求、回應、錯誤狀態都走真的 `HttpClient` 流程）。
2. 能用「換掉 provider」就不要「改寫模組」：前者是 Angular 鼓勵的 DI 做法，這也是第 5 站教 DI 的原因之一。

之後測元件時，如果元件注入 `ProductsApi`，那時才會在 `TestBed` 用一個**假的 `ProductsApi`** 取代它，那才是你印象中的 Mock。

### 「真後端」的證據要從哪裡來

legacy 的 `test:integration` 是起真的 Spring Boot，用真 HTTP 打，驗證前端辨識能吃真回應。新版目前沒有這一層；因此**新版測試全綠，也不能說「已確認與後端一致」**。

---

## 3. `angular.json` 逐項說明

`angular.json` 是 Angular **工作區（workspace）設定檔**：告訴 CLI「有哪些專案、每個專案能做哪些事（build／serve／test）、各用什麼工具、帶什麼參數」。對照 Gradle：它同時像 `settings.gradle`（有哪些專案）加 `build.gradle` 裡的 task 設定。

下面是目前**完整內容**，逐一說明。

### 3.1 最上層

```json
"$schema": "./node_modules/@angular/cli/lib/config/schema.json",
"version": 1,
"cli": { "analytics": false, "packageManager": "pnpm" },
"newProjectRoot": "projects",
```

| 欄位 | 意思 |
| --- | --- |
| `$schema` | 指向欄位定義檔，讓編輯器能自動補完與檢查。**不影響執行。** |
| `version` | 設定檔格式版本，目前固定 `1`。 |
| `cli.analytics` | `false`：不向 Google 回報 CLI 使用統計。CI 另設 `NG_CLI_ANALYTICS=false`。 |
| `cli.packageManager` | `pnpm`：CLI 需要安裝套件（例如 `ng add`）時用 pnpm。 |
| `newProjectRoot` | `projects`：如果用 `ng generate application` 再加專案，預設放這個資料夾。**目前只有一個專案，所以沒有作用。** |

### 3.2 專案層

```json
"projects": { "pxgo-frontend": {
  "projectType": "application",
  "root": "",
  "sourceRoot": "src",
  "prefix": "app",
  "architect": { ... }
}}
```

| 欄位 | 意思 |
| --- | --- |
| `projects.pxgo-frontend` | 專案名稱。後面 `buildTarget` 會用 `pxgo-frontend:build:production` 的格式引用它。 |
| `projectType` | `application`（可執行的網站）；另一種是 `library`（給別人用的套件）。 |
| `root` | 專案根目錄，`""` 表示就是 `angular.json` 所在處。 |
| `sourceRoot` | 原始碼根目錄 `src`。 |
| `prefix` | 用 CLI 產生元件時，預設的選擇器前綴（`app-xxx`）。你的 `app-quantity-field` 就是這個前綴。**只影響「產生」與 lint 建議，不影響已寫好的元件。** |
| `architect` | 這個專案能做的事（target）清單。名稱來自 Angular 早期的設計，可以讀成「tasks」。 |

### 3.3 `build` target：`ng build`

```json
"build": {
  "builder": "@angular/build:application",
  "options": { "browser": "src/main.ts", "tsConfig": "tsconfig.app.json", "styles": ["src/styles.css"] },
  "configurations": { "production": {...}, "development": {...} },
  "defaultConfiguration": "production"
}
```

| 欄位 | 意思 |
| --- | --- |
| `builder` | 負責這件事的工具：`@angular/build:application`，底層是 esbuild（快速打包器），它會做 TypeScript／Angular 編譯與打包。`@angular/build` 在 devDependencies。 |
| `options.browser` | **瀏覽器端入口檔**：`src/main.ts`（呼叫 `bootstrapApplication` 的地方）。從這裡沿著 import 找出所有要打包的程式。 |
| `options.tsConfig` | 使用哪份 TypeScript 設定：`tsconfig.app.json`（排除測試檔）。 |
| `options.styles` | **全域樣式**：`src/styles.css` 會被加入每一頁。元件自己的 `.css` 不在這裡，它們跟著元件。 |
| `configurations` | 具名的設定組合，會**覆蓋／補充** `options`。 |
| `defaultConfiguration` | 沒指定 `--configuration` 時用哪一組：`production`。 |

沒寫的欄位（`index`、`outputPath`、`assets`、`polyfills` 等）使用 builder 的預設。實測 `ng build` 能成功，輸出在 `frontend/dist/pxgo-frontend/browser/`。`polyfills` 沒寫，代表沒有額外載入 zone.js。

#### `production` 組合

| 欄位 | 意思 |
| --- | --- |
| `budgets` | **體積預算**：超過就警告或建置失敗。 |
| ↳ `type: initial`，警告 `500kB`、錯誤 `1MB` | 首次載入的 JS＋CSS 總量。目前 production 建置的 Initial total 約 145 kB（預估傳輸約 43 kB），距離警告線很遠。 |
| ↳ `type: anyComponentStyle`，警告 `4kB`、錯誤 `8kB` | **任何單一元件**的樣式大小。 |
| `outputHashing: all` | 輸出檔名帶內容雜湊（如 `styles-RNQEEPLU.css`）。內容變檔名就變，瀏覽器不會誤用舊快取。 |

production 沒寫 `optimization`，所以用預設 `true`（壓縮、tree-shaking 等）。

#### `development` 組合

| 欄位 | 意思 |
| --- | --- |
| `optimization: false` | 不壓縮，方便除錯、編譯較快。 |
| `extractLicenses: false` | 不另外產生授權清單檔（預設 `true`）。 |
| `sourceMap: true` | 產生 source map，讓瀏覽器開發者工具能對應回 TypeScript 原始碼（預設 `false`）。 |

### 3.4 `serve` target：`ng serve`（`pnpm start`）

```json
"serve": {
  "builder": "@angular/build:dev-server",
  "options": { "proxyConfig": "proxy.conf.json" },
  "configurations": {
    "production":  { "buildTarget": "pxgo-frontend:build:production" },
    "development": { "buildTarget": "pxgo-frontend:build:development" }
  },
  "defaultConfiguration": "development"
}
```

| 欄位 | 意思 |
| --- | --- |
| `builder` | `@angular/build:dev-server`：本機開發伺服器，存檔後自動重編譯並更新瀏覽器。 |
| `options.proxyConfig` | 代理設定檔 [`proxy.conf.json`](../../frontend/proxy.conf.json)：`/api/**` 轉給 `http://127.0.0.1:8081`（Spring Boot）。瀏覽器看到的是同一個來源（4200），所以不需要 CORS。 |
| `configurations.*.buildTarget` | **serve 自己不編譯，而是借用 build target 的設定**。`development` 就是「用 `build` 的 `development` 組合來編譯」。 |
| `defaultConfiguration` | 預設用 `development`（`pnpm start` 因而有 source map、不壓縮）。 |

`host` 與 `port` 沒寫在這裡，而是寫在 `package.json` 的 `start` script：`ng serve --host 127.0.0.1 --port 4200`。

### 3.5 `test` target：`ng test`（這次新增）

```json
"test": { "builder": "@angular/build:unit-test" }
```

只有一行 builder，其餘全用預設。這些預設值（依 `@angular/build` 22.3.0 的官方 schema）值得知道：

| 項目 | 預設 | 意思 |
| --- | --- | --- |
| `runner` | `vitest` | 用 Vitest 執行。 |
| `buildTarget` | 目前專案的 `build:development` | 用 development 組合編譯測試，所以測試能有 source map。 |
| `tsConfig` | 專案根的 `tsconfig.spec.json`（存在才用） | 這就是為什麼要新增那個檔。 |
| `include` | `**/*.spec.ts`、`**/*.test.ts`（相對 `sourceRoot`） | 只要檔名是 `*.spec.ts`，放在 `src/` 底下就會被找到。 |
| `browsers` | 未設 | Node ＋ jsdom；要真瀏覽器需另外設定並安裝 provider。 |
| `watch` | TTY 預設 `true` | 所以 script 明確加 `--watch=false`。 |

legacy 的 test target 另外設了 `reporters`（輸出 junit XML 給 CI 診斷用）。**新版沒有照搬**：目前沒有需要，也避免多一個產物目錄。

### 3.6 `angular.json` 之外還有哪些設定一起作用

| 檔案 | 作用 |
| --- | --- |
| [`tsconfig.json`](../../frontend/tsconfig.json) | TypeScript 與 Angular 編譯器共用設定。`strict`、`strictTemplates` 等嚴格檢查在這裡；`target: ES2022`。 |
| [`tsconfig.app.json`](../../frontend/tsconfig.app.json) | app 編譯：只含 `src/**/*.ts`、排除 `*.spec.ts`、`types: []`。 |
| [`tsconfig.spec.json`](../../frontend/tsconfig.spec.json) | 測試編譯：只含 `*.spec.ts` 與 `.d.ts`，加上 `vitest/globals` 型別。 |
| [`proxy.conf.json`](../../frontend/proxy.conf.json) | dev server 代理。 |
| [`app.config.ts`](../../frontend/src/app/app.config.ts) | **執行期**設定（provider），與 `angular.json` 的**建置期**設定不同。 |
| [`package.json`](../../frontend/package.json) | 套件版本與指令捷徑。 |
| [`pnpm-workspace.yaml`](../../frontend/pnpm-workspace.yaml) | pnpm 設定（install scripts 不批准）。加入 vitest／jsdom 後沒有新增需要決定的項目。 |

一句話區分：**`angular.json` 管「怎麼建置、服務、測試」；`tsconfig*.json` 管「怎麼編譯」；`app.config.ts` 管「程式跑起來後有哪些服務」。**

---

## 4. 測試怎麼寫：看一個案例

```ts
it('空清單是成功，不是錯誤', async () => {
  const result = api.load();                                  // Arrange/Act：呼叫（得到 Promise）
  http.expectOne('/api/products').flush({ items: [] });       // 假後端回應
  expect(await result).toEqual([]);                           // Assert：成功、且是空陣列
});
```

- `async`／`await`：`load()` 回 Promise，所以測試要等它。
- **先呼叫、後 flush、再 await**：`flush` 之前請求還沒回，`await` 放在 `flush` 之後，否則會一直等。
- `afterEach(() => http.verify())`：每個案例結束時，確認沒有多出沒被處理的請求。
- 拒絕的案例用 `await expect(result).rejects.toThrow()`：驗證 Promise **拒絕**。這正是第 5 站「失敗要讓 Promise 拒絕、不回 `[]`」的契約。

### 如何確認「測試真的有在檢查」

綠燈不代表測試有用：如果測試根本沒驗到東西，也是綠的。做法是**故意破壞被測行為，確認測試會變紅**。這次的做法：

1. 暫時把 `load()` 改成「HTTP 失敗時回 `[]`」。
2. 結果：「HTTP 500 拒絕，不回傳空清單」變紅（`promise resolved "[]" instead of rejecting`），其餘 11 項仍通過。
3. 還原後再跑，12 項全過。

---

## 5. 這次沒做、也不代表完成的事

- **沒有元件測試**（`App`、`QuantityField`）。
- **沒有真瀏覽器測試**，也沒有真後端整合檢查。
- **沒有 CI 實跑證據**：CI 步驟已加，但我只在本機跑過，沒有看到 hosted CI 的結果。
- 競態、狀態合成等重構（第一、四章）**尚未開始**；現在有 service 層的安全網，但 `App` 的行為還沒有永久測試保護。

## 官方參考

- [Angular：Testing 總覽](https://angular.dev/guide/testing)
- [Angular：Workspace 設定（angular.json）](https://angular.dev/reference/configs/workspace-config)
- [Angular：Testing HTTP 請求](https://angular.dev/guide/http/testing)
- [Vitest 文件](https://vitest.dev/)
- [jsdom](https://github.com/jsdom/jsdom)
