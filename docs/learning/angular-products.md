# 從 plain JavaScript 開始的 Angular 商品查詢

這是第二站的**起步教材**，不是舊購買系統的架構閱讀文件。第一站的 [plain JavaScript 商品查詢](../../frontend-plain/README.md) 已完成，這一站只把**同一個小畫面**換成 Angular：先看框架接手哪些 DOM 工作，不增加業務功能。

可以連續閱讀，不必每節在對話中回覆。理解原理後使用 AI 寫實作細節沒有問題；目標是讀得懂、能指出各段責任，不是閉卷默寫。

## 0. 先分清楚：什麼已經存在，什麼還沒建立

**本輪只新增教材，沒有改名、生成新專案、安裝套件或改寫應用。** 目前的 `frontend/` 仍然是舊 Angular；在那裡執行原本的 `npm start`，啟動的仍是舊購買／門市畫面，不是本教材的新起點。

| 現在的目錄／文件 | 是什麼 | 這一站怎麼使用 |
| --- | --- | --- |
| `frontend-plain/` | 已完成的純 JS 商品查詢 | 保持不動，拿來對照 |
| `frontend/` | 已有購買、恢復、門市的舊 Angular | 不把它當空白，不直接覆寫 |
| 本文件 | 最小 Angular 的環境步驟與概念對照 | 從這裡開始 |
| [舊版 Angular 教材](angular-frontend.md) | 解釋舊版 Page／Flow／DI／恢復 | 先不需要讀完 |

實際準備新 Angular 環境時，才依已討論的方向調整為：

```text
frontend-legacy/   原本那份 Angular，保留參考
frontend/          新建立的最小 Angular
frontend-plain/    第一站完成品，保留參考
```

**「準備新骨架」和「做完商品查詢」分開。** 第 2 節列出環境準備步驟，但這份文件不代表那些操作已經執行或驗證成功；不需要自己摸索搬目錄，也可以明確請 AI 只準備空白骨架與啟動方式。

## 1. 這次仍只做同一件事

- 開頁顯示「尚未載入商品」，不自動 GET。
- 點按鈕查既有 `/api/products`。
- 等待中清掉舊資料、顯示載入中、停用按鈕。
- 成功顯示名稱、整數單價及可用件數；合法空清單與失敗分開。
- HTTP／網路／JSON／必要欄位失敗，整次失敗，不部分顯示壞資料。
- 結束後恢復按鈕，允許手動再查。
- reload 後回到尚未載入，不保存、不同步。

仍不做選量、送單、門市、搜尋、排序、儲存、恢復、輪詢、自動重試、自訂逾時或取消。

### 一次只換主要的理解對象

**第一個 Angular 對照先保留原生 `fetch`。** Angular 可以呼叫瀏覽器 API，不是用了 Angular 就必須立刻改 HttpClient。

這樣先比較的是：

| 已理解的 plain JS | Angular 版本要理解的替代方式 |
| --- | --- |
| 取得元素後 `addEventListener` | template 的 `(click)` |
| 普通變數加上明確 DOM 修改 | component 裡的 signal，加 template 綁定 |
| `.disabled`、`.hidden`、`.textContent` | `[disabled]`、`@if`、`{{ ... }}` |
| `createElement`／`appendChild` | `@for` 依資料產生列 |
| 原生 fetch／await／try-catch | 暫時維持相同機制 |

**這不是要求同時學 Flow、service、DI 層級、RxJS、computed 或 effect。** 待畫面更新方式能對照後，再單獨比較 HttpClient；不把換 HTTP 操作也偷偷放進第一步。

## 2. 空白 Angular 環境要怎麼開始？

這一節是**尚未執行的環境準備流程**。目前直接跑舊 `frontend/` 的指令仍會啟動舊版。不要把下面的改名／生成指令當成閱讀教材就必須立刻執行的功課。

### 2.1 先找對工作區，保留未保存內容

在包含新版教材與 `frontend-plain/` 的工作區根目錄開終端；不是只看視窗名稱，也不要在 `frontend/` 裡執行整份流程。

以下 PowerShell 只檢查，不改檔：

```powershell
Get-Location
git status --short --branch --untracked-files=all
Test-Path .\frontend-plain\app.js
Test-Path .\frontend\angular.json
Test-Path .\frontend-legacy
node --version
npm --version
```

準備改名之前，應知道哪些是自己的未提交修改，以及是否有 IDE、開發服務或其他工作階段正在使用 `frontend/`。有未保存內容、目錄已存在或 Windows 占用，先停下處理，不用 `--force`、`git reset`、`git clean` 或強殺解決。

目前專案使用 Node **24.22.3**、npm **11.19.1**、Angular CLI **22.3.0**；教材先沿用這條已選的版本線，不順便升級工具。仍須在真正生成時核對該 CLI 的輸出和新相依清單，不能把固定 CLI 版本當成所有遞移相依都已固定。

### 2.2 先讓原版有清楚位置，再生成新目錄

下面只是已討論命名方向的操作範本。**只有確認正確工作區、內容已保存、相關程序已正常離開後，才執行。** 若要由 AI 準備環境，可交由 AI 逐項核對，不需要自己猜哪些檔案要刪。

```powershell
& {
    $ErrorActionPreference = 'Stop'
    if (-not (Test-Path -LiteralPath '.\backend\gradlew.bat' -PathType Leaf) -or
        -not (Test-Path -LiteralPath '.\frontend-plain\app.js' -PathType Leaf)) {
        throw '請先到同時包含 backend 與 frontend-plain 的工作區根目錄。'
    }
    if (-not (Test-Path -LiteralPath '.\frontend\angular.json' -PathType Leaf)) {
        throw '目前 frontend 不是預期的舊 Angular；不要猜測或覆寫。'
    }
    if (Test-Path -LiteralPath '.\frontend-legacy') {
        throw 'frontend-legacy 已存在，先確認內容，不要覆寫。'
    }
    $changes = @(git status --porcelain --untracked-files=all)
    if ($LASTEXITCODE -ne 0 -or $changes.Count -gt 0) {
        throw '有未保存的 Git 差異；先比較與保存，不自動 reset 或 stash。'
    }
    Move-Item -LiteralPath '.\frontend' -Destination '.\frontend-legacy'
}
```

接著才是空白專案生成。這會下載並執行固定版本 CLI，所以不是無網路、無執行成本的純文字操作：

```powershell
& {
    $ErrorActionPreference = 'Stop'
    if (-not (Test-Path -LiteralPath '.\backend\gradlew.bat' -PathType Leaf) -or
        -not (Test-Path -LiteralPath '.\frontend-legacy\angular.json' -PathType Leaf) -or
        (Test-Path -LiteralPath '.\frontend')) {
        throw '請先確認正確工作區、舊版已安全改名，而且新的 frontend 尚不存在。'
    }
    npm exec --yes --package="@angular/cli@22.3.0" -- ng new pxgo-frontend --directory=frontend --standalone --strict --routing=false --ssr=false --style=css --file-name-style-guide=2025 --package-manager=npm --skip-git --skip-install --skip-tests --interactive=false
    if ($LASTEXITCODE -ne 0) {
        throw '空白專案生成失敗，先查看輸出，不自動重跑或覆寫。'
    }
}
```

這個指令的目的與限制：

- `--directory=frontend`：輸出到新的 `frontend/`，前提是舊目錄已安全改名，不對現有專案強制生成。
- `--standalone`：使用獨立元件，不新增 NgModule 學習路徑。
- `--strict`：保留型別／template 檢查，不靠放寬檢查讓範例過關。
- `--routing=false`、`--ssr=false`：這次沒有多頁路由或伺服器端渲染需求。
- `--style=css`：使用已有基礎的 CSS。
- `--file-name-style-guide=2025`：採 `app.ts` 這類檔名；若 CLI 產出不同，先核對版本，不憑記憶更名。
- `--skip-git`：沿用外層 repo，不建立巢狀 Git。
- `--skip-install`：先生成、檢查檔案與 `package.json`，不順便裝完所有相依。
- `--skip-tests`：先不產生測試案例檔；**不是已通過測試，也不代表可以刪掉舊版測試。** CLI 仍可能產生標準測試 target／相依，準備環境時按實際輸出說明，不再另搭測試框架。

如果改名成功、生成失敗，**先停止，不要自動覆蓋、重跑或把目錄亂搬回去**。原版仍在 legacy，可以檢查失敗原因；不要把這一步變成不可回復的大搬家。

### 2.3 第一次安裝與後續安裝不同

生成後先查看 `frontend/package.json`，確認框架版本、scripts 與實際新增相依，不混用 legacy 的 `node_modules` 或鎖檔。

- 新專案第一次還沒有 lockfile，使用 `npm install --prefix frontend` 建立相依與鎖檔。
- 已有新專案自己的 `package-lock.json` 後，重新取得工作區時用 `npm ci --prefix frontend` 重建。
- `npm ci` 不是用來憑空產生第一次的鎖檔；也不要把舊版 lockfile 蓋到不同的新 manifest 上。
- 這次不安裝 UI kit、狀態庫、型別產生器或新的瀏覽器測試工具。

本輪尚未執行這些安裝；真正準備時才記錄具體版本與結果。

### 2.4 最小檔案地圖：先只看這些

下面是採上述風格後要核對的地圖，不是宣稱新檔已存在：

```text
frontend/
├── package.json / package-lock.json   scripts、相依及其可重建版本
├── angular.json                      建置、開發伺服器與 proxy 設定
├── proxy.conf.json                   本機 /api 轉送規則，需要明確接入
├── tsconfig*.json                    TypeScript 與 template 的檢查設定
└── src/
    ├── index.html                   放 <app-root> 的 HTML 入口
    ├── main.ts                      啟動 Angular，交出根元件
    ├── styles.css                   全域樣式
    └── app/
        ├── app.config.ts            應用層設定，先保留 CLI 必要預設
        ├── app.ts                   一個 App class、狀態與操作
        ├── app.html                 按鈕、提示與表格 template
        └── app.css                  這個元件的樣式
```

第一個畫面不用 `purchase/`、`store-picking/`、`services/`、Flow 或 Repository。生成的 CLI 示範內容先簡化成一個標題與按鈕，**不是複製舊 App 再刪掉看不懂的片段**。

### 2.5 先能開空白 Angular，再接後端

新專案生成／安裝成功後，先看它自己的 `package.json`。使用標準 CLI target 時，可從 repo 根目錄執行：

```powershell
npm --prefix frontend run ng -- serve --host 127.0.0.1 --port 4200
```

這會持續占用該終端並提供開發網站；只用一次，不要同時跑同埠的舊 Angular。瀏覽器開 `http://127.0.0.1:4200/`；若仍看到完整購買／門市畫面，就是啟動了舊版或連錯程序，先核對 cwd／來源，不繼續往上加程式。

這條指令**現在不能拿去舊 frontend 執行並宣稱新骨架已完成**。新環境要以實際標題、檔案與終端日誌驗證。

## 3. component 不必先想成一整套架構

plain JS 的 `app.js` 放了變數與函式。Angular 這裡先用一個 class 組織它們，再告訴框架哪份 HTML 是它的 template。

以下是空白元件的示意，`app.ts` 不是目前已建立的新版成品：

```ts
import { Component, signal } from '@angular/core';

@Component({
  selector: 'app-root',
  standalone: true,
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly message = signal('尚未載入商品');

  markClicked(): void {
    this.message.set('已點擊，還沒發請求');
  }
}
```

對應的 `app.html`：

```html
<h1>Angular 商品查詢</h1>
<button type="button" (click)="markClicked()">載入商品</button>
<p role="status">{{ message() }}</p>
```

這一個小例子要理解的只有：

- `import` 引入此檔要用的功能，不是呼叫後端或取得資料。
- `@Component` 是 Angular 的元件設定，不是 Spring 的同名註記。`selector` 讓 `<app-root>` 對上這個元件；`templateUrl`／`styleUrl` 指向同目錄檔案。
- `standalone` 表示這個元件不需要被宣告在 NgModule；目前不用再學一套模組設定。
- `App` 是元件的 class。Angular 建立實例，你不用為了顯示這個頁面手動 `new App()`。
- `markClicked()` 是方法。template 的 click 呼叫它，不需要先 `getElementById` 或 `addEventListener`。
- template 裡直接讀 `message()`；class 的方法裡用 `this.message` 存取欄位。
- `: void` 是 TypeScript 的回傳型別，表示這個方法沒有有用的回傳值，不代表沒做事。

**先讓按鈕改提示成功，再讀 HTTP。** 這不是要求你手打所有字，而是讓你能辨認框架究竟接手哪件事。

## 4. signal：不是新的 HTTP，也不是資料庫

回頭對照 plain JS：

```js
statusMessage.textContent = '載入中…';
```

你在那裡拿的是 DOM 元素，直接改它的文字。Angular 這一站則保存一個值：

```ts
readonly message = signal('尚未載入商品');
```

操作時：

```ts
this.message.set('載入中…');
```

template：

```html
<p>{{ message() }}</p>
```

差別是：**你的方法改資料，Angular 根據 template 把資料反映到 DOM。** 不是不需要 DOM，而是一般畫面更新不再由你逐個操作節點。

- `message()` 讀目前值，不是建立新值。
- `message.set(...)` 換成新值；`readonly` 不讓欄位改指向另一個 signal，仍可改 signal 內的值。
- Angular 知道 template 讀過哪個 signal，因此更新時能反映變化；不保證每次 `.set()` 都立刻畫一幀。
- 不需要寫 effect，把 message 再複製一次給 HTML。
- signal 本身不發請求、不保存到 storage，也不跨 reload 或瀏覽器分頁保留物件。

同樣的方式可先用三個獨立且容易對照的值，不先造狀態機：

```ts
readonly loading = signal(false);
readonly message = signal('尚未載入商品');
readonly products = signal<Product[]>([]);
```

下一節解釋 `Product[]`，不是讓編譯器看不懂就關掉 strict。

## 5. 只補這裡需要的 TypeScript

### 5.1 Product 描述一筆資料，不是建立它的 class

```ts
interface Product {
  readonly productId: number;
  readonly name: string;
  readonly unitPrice: number;
  readonly availableQuantity: number;
}
```

- `string`／`number` 是欄位預期型別，不是 Java 的包裝型別。
- `Product[]` 是商品陣列，`signal<Product[]>([])` 讓編譯器知道初始空陣列之後要放商品，避免只推導成沒有元素可放的陣列型別。
- `interface` 只是編譯時描述，執行時不會自動建立 `new Product()`，也不驗 JSON。
- 這次多讀 `productId` 是為了讓 `@for` 追蹤每筆資料的識別，不是加入選購或送單。

### 5.2 unknown：外部回應不能只靠型別承諾

```ts
const data: unknown = await response.json();
```

`unknown` 讓你不能未檢查就用 `data.items`；它不是說資料一定壞了。瀏覽器解析 JSON 不會替你核對自訂 Product 欄位。

不要直接用 `as Product[]` 或 `any` 略過辨識，再說前端已驗證。先保留 plain JS 已確認的檢查原則；這次多消費 productId，就要確認它可用且不重複。

一個小型、純計算的辨識例子如下，放在同一個 `app.ts` 的 class 外即可；先不另建 service 或通用驗證框架：

```ts
function readProducts(data: unknown): Product[] {
  if (data === null || typeof data !== 'object' || Array.isArray(data)
      || !('items' in data) || !Array.isArray(data.items)) {
    throw new Error('Invalid product list');
  }
  const items: unknown[] = data.items;
  if (!items.every(isProduct)
      || new Set(items.map(item => item.productId)).size !== items.length) {
    throw new Error('Invalid product items');
  }
  return items;
}

function isProduct(value: unknown): value is Product {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  return 'productId' in value && typeof value.productId === 'number'
    && Number.isInteger(value.productId) && value.productId > 0
    && 'name' in value && typeof value.name === 'string' && value.name.trim() !== ''
    && 'unitPrice' in value && typeof value.unitPrice === 'number'
    && Number.isInteger(value.unitPrice) && value.unitPrice > 0
    && 'availableQuantity' in value && typeof value.availableQuantity === 'number'
    && Number.isInteger(value.availableQuantity) && value.availableQuantity >= 0;
}
```

`'name' in value` 是先確定屬性存在；後面的 `typeof` 再確認型別。`value is Product` 是告訴 TypeScript「這個函式回 true 時，可把參數視為 Product」，但真正可信度仍來自函式內的條件，型別註記不會替你驗。

`Set` 在這裡只用來比較 productId 種類數與項目數；避免把相同 id 當成兩個不同表格項目。這是 template 新消費該欄位所需的檢查，不是把舊送單規則整套搬回來。

如果這段型別語法仍太密，可以先對照第一站 `readProducts`／`isProduct` 的工作，再逐句讀新增的型別保護；不需要先熟練 TypeScript 全部語法。

## 6. 再把熟悉的 fetch 接進 component

這段放在 **App class 的方法內**。和上次 await 錯誤一樣，不能把它留在外部頂層，或以為 try 區塊會自動提供 async 情境。

先保留第 5 節的 Product 形狀與辨識函式，再把按鈕方法換成以下責任：

```ts
async loadProducts(): Promise<void> {
  this.loading.set(true);
  this.products.set([]);
  this.message.set('載入中…');

  try {
    const response = await fetch('/api/products');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data: unknown = await response.json();
    const products = readProducts(data);
    this.products.set(products);
    this.message.set(products.length === 0
      ? '目前沒有可售商品。'
      : `載入成功，共 ${products.length} 筆商品。`);
  } catch (error) {
    console.error('Error fetching products:', error);
    this.message.set('載入失敗，請稍後再試。');
  } finally {
    this.loading.set(false);
  }
}
```

`Promise<void>` 表示這個 async 方法回傳的 Promise 不帶一份供呼叫者採用的商品回傳值；資料是放進 products signal，不是直接從這個方法 return 給 HTML。

請對照第一站，數一數變少的事：

- 不需要保存按鈕、提示及 tbody 的 DOM 參照。
- 不需要手動 `replaceChildren()`，空陣列就代表現在沒有舊商品。
- 不需要 `renderProducts()`；下一節的 template 決定每筆長什麼樣。
- fetch、HTTP ok、JSON、資料辨識、try／catch／finally 的主要順序仍相同。

這裡沒有新增開頁自動查詢。**不要在 constructor、effect 或檔案底部自行呼叫 loadProducts。** 點擊由 template 觸發一次即可。

## 7. 用 template 取代手動 DOM 更新

這份 template 對應上面的 App 欄位與方法，範例不是目前已存在的新專案檔案：

```html
<h1>Angular 商品查詢</h1>
<button type="button" [disabled]="loading()" (click)="loadProducts()">載入商品</button>
<p role="status">{{ message() }}</p>

@if (products().length > 0) {
  <table>
    <caption>本次查詢結果</caption>
    <thead>
      <tr><th scope="col">商品名稱</th><th scope="col">單價</th><th scope="col">可用量</th></tr>
    </thead>
    <tbody>
      @for (product of products(); track product.productId) {
        <tr>
          <td>{{ product.name }}</td>
          <td>NT$ {{ product.unitPrice }}</td>
          <td>{{ product.availableQuantity }} 件</td>
        </tr>
      }
    </tbody>
  </table>
}
```

### 7.1 每個寫法只做一個工作

| 寫法 | 對照第一站 |
| --- | --- |
| `(click)="loadProducts()"` | click listener 呼叫查詢 |
| `[disabled]="loading()"` | 設按鈕的 disabled 屬性 |
| `{{ message() }}` | 把提示值呈現成文字 |
| `@if (products().length > 0)` | 有資料才建立表格內容；不用手動 hidden 切換 |
| `@for (...)` | 每筆商品建立一列，不自己 appendChild |
| `track product.productId` | 用穩定識別關聯資料與表格列，不把名稱或順序當身分 |

`track` 不是商品排序，也不查資料。後端已提供 id，這裡用它，不用 `$index` 當每次重查後都不變的身分；也不用因此新增選取功能。

template 的文字插值會把商品名稱作為文字呈現。不要改用 `[innerHTML]` 去解讀商品名；第一站用 `textContent` 的安全原則仍相同。

`@if` 的內容有自己的建立／移除生命週期，不是單純 CSS 隱藏；這個只讀表格沒有要保留的輸入草稿，沒有因此增加儲存或多畫面狀態問題。先不要把舊版保留購買頁的理由搬進來。

### 7.2 這裡的父子元件、DI 在哪裡？

目前只有一個 App，普通顯示不需要另外設計父子輸入，也不用自己宣告 provider。Angular 內部當然有框架機制，但使用此畫面不代表現在就必須設計一套 Page／Flow／Api 注入階層。

**不要把「Angular 可以做的事」當作「第一個 Angular 畫面必須做的事」。** 看到實際需要再學；新需求沒有確認前，不加 service、input、effect、computed、router 或全域 store。

## 8. 開發環境與 API 連線：不是再用 Boot 直接服務原始 app.ts

第一站的瀏覽器可以直接讀 app.js；Angular 原始 TypeScript／template 需要 CLI 處理。不能把 Angular 的 `src/` 當作普通靜態網頁目錄，就期待瀏覽器直接執行元件。

這次的開發方式是兩個終端：

| 程式 | 位址 | 工作 |
| --- | --- | --- |
| 既有後端 local-dev | `http://127.0.0.1:8081` | 商品 API 與合成 DB |
| 新 Angular 開發伺服器 | `http://127.0.0.1:4200` | 編譯／提供網頁，把 `/api` 轉給後端 |

### 8.1 後端啟動

在 repository 根目錄，使用既有後端：

```powershell
.\backend\gradlew.bat -p backend bootRun --args='--spring.profiles.active=local-dev'
```

沒有為此改 Java、YAML、DB 或 CORS。若你已在跑第一站的同一份 local-dev 後端，它也有相同 API，不要再開一份搶 8081；新增前端開發伺服器即可。不要強殺其他人的服務或清 DB 解決啟動錯誤。

### 8.2 proxy 必須明確接上，不是靠檔名自動生效

新 `frontend/proxy.conf.json` 的規則是：

```json
{
  "/api/**": {
    "target": "http://127.0.0.1:8081"
  }
}
```

新專案的 `angular.json` 中，找到它自己的 project → architect → serve → options，設定：

```json
"proxyConfig": "proxy.conf.json"
```

這行是要加入 options 物件的屬性，**不是把整個 angular.json 換成一行 JSON**。如果目前 CLI 產生的結構不同，依實際 schema 核對；不要把 legacy 的整份設定覆蓋到新 workspace。

重新啟動新 Angular 開發伺服器：

```powershell
npm --prefix frontend run ng -- serve --host 127.0.0.1 --port 4200
```

在瀏覽器開 **4200**，不是 8081。JS 仍寫 `/api/products`，瀏覽器發向 4200 同源路徑，再由 CLI proxy 轉給 8081；Network 看見4200不表示沒去後端。

proxy 是開發伺服器工作，不會把瀏覽器 API 變成後端，也不會替 production build 永久內建轉送。修改 proxy 設定通常需要重啟 CLI；修改 component／template 則由 CLI 重新編譯，不需要重建後端。

### 8.3 build 與 serve 不同

```powershell
npm --prefix frontend run build
```

在新 package.json 有此標準 script 的前提下，它只產生建置檔並退出，不啟動網站、不部署正式環境，也不會替你驗完商品查詢。新專案的 strict build 必須在真正建立後執行，不能拿舊版的成功結果替代。

## 9. 用同一組情境比較，而不是看畫面變漂亮就算完成

先沿用 [plain JS 教材的驗收方法](plain-javascript-products.md#6-瀏覽器驗收不先搭新測試工具鏈)：

- 開頁零商品 GET；按一次一筆，等待停用。
- 名稱／價格／可用量與 Response 相符；再次查詢不累加。
- 空資料、格式錯誤、網路／HTTP／JSON 失敗分開；舊資料不冒充新結果。
- 缺貨0合法，單價0／小數／字串無效；這次 productId 用於 track，也要合法且不重複。
- 復原 DevTools 覆寫與封鎖，確認真正回到正常資料。
- Console 沒有 template 或重複 track key 的錯誤。

不要改 DB 製造空資料，也不為 Angular 重建一整套壓測／多瀏覽器／E2E 工程。現有舊版測試不能因新畫面較小就一律刪除；這一站先用手動比對與新環境實際 build，之後需要自動化再確認適當範圍。

這次要能對照的是：

1. 事件還在，但不用手動找按鈕登記 listener。
2. HTTP 流程先不變，讀到資料後改 signal，不手動呼叫 renderProducts。
3. template 決定畫面長相，Angular 接手對應的 DOM 更新。
4. TypeScript 幫你在建置時檢查使用方式，但外部 JSON 仍要真的驗。

可以由 AI 寫實作，你負責核對這四條與既定行為。**不需要自己重打一遍才算學過，也不因看懂這一頁就宣稱掌握全部 Angular。**

## 10. HttpClient 何時再換？

等事件、資料與 template 的接法能對照後，再把第6節的 fetch 換成 HttpClient，是另一個可明確比較的小改動：

- 它回 cold Observable，訂閱後才發請求，不是原生 fetch 的呼叫時即開始。
- JSON 回應處理與 HTTP 錯誤路徑不同，但不會因 TypeScript 泛型就自動驗證資料。
- 那時才說明 `provideHttpClient`／`inject(HttpClient)` 在此需要做什麼，不先引入自訂 service 範圍。

這是可選的後續比較，**不是本文件已開始的新需求或已實作步驟**。也不趁這時加原意圖、儲存或門市頁。

## 11. 為什麼舊版 CI／文件不能當作新版驗收？

舊 workflow、HTTP runner 與 E2E scripts 目前指向 `frontend/` 的舊功能。改名、生成新專案之後，這些入口需要逐一決定如何保留或調整；不能假設它們自動跟著改，也不能拿舊綠燈稱新畫面已驗。

這部分是環境／交付準備的責任，不要求為了第一個 click 就理解整套 CI。**本輪未修改 workflow，也未執行任何上述改名或生成；準備新骨架時要一起核對入口，在此之前不推送／合併。** 不把刪測試、skip gate 當作處理不相符的方式。

## 12. 本文件已準備與尚未做的事

已準備：同等商品查詢範圍、目錄準備步驟、最小 component／template 地圖、必要 TypeScript、保留 fetch 的對照例子、CLI／proxy／後端連線說明與驗收方法。

尚未做：目錄改名、新 CLI 生成、相依安裝、實際編譯、啟動新伺服器、真商品查詢或新瀏覽器驗收。上面的樣例沒有寫進應用檔案；不能因為教材存在，就說新版 Angular 已完成。

下一個具體工作若要開始，先準備並驗證**空白 Angular 起點**，確認4200顯示新標題且接到既有8081 API，再接第3～7節的畫面與方法。不直接搬回舊架構，也不需要以「先讀完舊教材」作為開始條件。

## 官方參考

本教材核對的框架語意與 CLI 選項：

- [Angular CLI：ng new](https://angular.dev/cli/new)
- [元件](https://angular.dev/essentials/components)
- [Template](https://angular.dev/essentials/templates)
- [Signals](https://angular.dev/guide/signals)
- [控制流程與 track](https://angular.dev/guide/templates/control-flow)
- [HTTP 請求](https://angular.dev/guide/http/making-requests)
- [CLI 開發代理](https://angular.dev/tools/cli/serve#proxying-to-a-backend-server)

這些支援框架語意，不代表本專案尚未執行的新生成／安裝／啟動指令已通過。本次只檢查文件、範例的內部一致性與既有檔案引用，不宣稱新 Angular 已編譯或行為已驗證。
