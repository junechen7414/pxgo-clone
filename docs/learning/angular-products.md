# 從 plain JavaScript 開始的 Angular 商品查詢

這是第二站的**起步教材**，不是舊購買系統的架構閱讀文件。第一站的 [plain JavaScript 商品查詢](../../frontend-plain/README.md) 已完成，這一站只把**同一個小畫面**換成 Angular：先看框架接手哪些 DOM 工作，不增加業務功能。

可以連續閱讀，不必每節在對話中回覆。理解原理後使用 AI 寫實作細節沒有問題；目標是讀得懂、能指出各段責任，不是閉卷默寫。

## 0. 目前進度：已換成 HttpClient 的最小查詢

**新的 `frontend/` 已接上手動商品查詢，舊版保存在 `frontend-legacy/`。不要再執行改名或 `ng new`。** 目前是按鈕 → HttpClient／firstValueFrom／await → 必要資料辨識 → signal → template；開頁不自動讀取，按一次才顯示商品或空清單／錯誤。最初 fetch 版本保存在 `629da4b`，這一站沒有搬回舊購買／門市功能。

| 現在的目錄／文件                        | 是什麼                            | 這一站怎麼使用                           |
| --------------------------------------- | --------------------------------- | ---------------------------------------- |
| `frontend-plain/`                     | 已完成的純 JS 商品查詢            | 保持不動，拿來對照                       |
| `frontend/`                           | 新的最小 Angular 起點             | 接著編輯這裡的 App 與 template           |
| `frontend-legacy/`                    | 原購買、恢復、門市 Angular        | 應用、測試與 lockfile 保留，不搬回新畫面 |
| 本文件                                  | 最小 Angular 的啟動方式與概念對照 | 環境啟動後從第 3 節開始                  |
| [舊版 Angular 教材](angular-frontend.md) | 解釋舊版 Page／Flow／DI／恢復     | 先不需要讀完                             |

第 2、8 節說明環境與啟動方式；第 3～7 節保留從小例子到最初 fetch 版本的對照，不要求重做。第 10 節說明目前已套用的 HttpClient 替換，實際驗證界線見第 12 節。

本文件的查詢學習站已隨PR #9合併並收尾。後續的 [數量輸入與 computed 小計](angular-quantity-subtotal.md) 已套用原生number輸入並獨立驗證、發布至PR #10，最新head／CI與待合併狀態見 [roadmap](../roadmap.md)；不必重做本頁。以下「這一站」均指本頁的商品查詢範圍，不是宣稱現行App仍只有查詢。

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

**第一個 Angular 對照曾先保留原生 `fetch`，再單獨換成第10節的 HttpClient。** Angular 可以呼叫瀏覽器 API，不是用了 Angular 就必須同時更換所有機制。

這樣先比較的是：

| 已理解的 plain JS                            | Angular 版本要理解的替代方式            |
| -------------------------------------------- | --------------------------------------- |
| 取得元素後 `addEventListener`              | template 的 `(click)`                 |
| 普通變數加上明確 DOM 修改                    | component 裡的 signal，加 template 綁定 |
| `.disabled`、`.hidden`、`.textContent` | `[disabled]`、`@if`、`{{ ... }}`  |
| `createElement`／`appendChild`           | `@for` 依資料產生列                   |
| 原生 fetch／await／try-catch                 | 暫時維持相同機制                        |

**這不是要求同時學 Flow、service、DI 層級、RxJS、computed 或 effect。** 待畫面更新方式能對照後，再單獨比較 HttpClient；不把換 HTTP 操作也偷偷放進第一步。

## 2. 環境已備妥，現在怎麼開始？

### 2.1 在這份學習工作區根目錄開終端

目前工作區根目錄應同時有 `backend/`、`frontend/`、`frontend-legacy/`、`frontend-plain/` 與本文件。下方命令都在這裡執行，不必進入前端子目錄，也不要回到尚未包含本次修改的舊 main 目錄。

目前沿用 Node **24.22.3**、npm **11.19.1**、Angular／CLI **22.3.0** 與 TypeScript **6.0.3**，沒有順便升級。新專案是 standalone、strict、純瀏覽器、CSS，商品 GET 使用 HttpClient；沒有 Router、SSR、Forms、自訂 service 或 Flow。

這次也沒有採用 formatter／linter。CLI 預設生成的 `.prettierrc`、未使用的測試設定與 IDE 範本不保留，不因生成器提供就加入工具鏈。

### 2.2 相依已安裝，不必再生成或搬目錄

新舊專案各用自己的 `package.json`、`package-lock.json` 與 `node_modules`。**目前這份工作區已安裝相依，可直接啟動。** 之後重新 clone 或建立另一份工作區時，才用新專案的鎖檔重建：

```powershell
npm --prefix frontend ci --no-fund --no-audit
```

第一次建立新專案時使用 `npm install` 產生自己的 lockfile；之後才用 `npm ci`，不要混用 legacy 的鎖檔或複製它的 `node_modules`。這次沒有新增 UI kit、狀態庫或新版自動測試工具。

### 2.3 最小檔案地圖：先只看這些

```text
frontend/
├── package.json / package-lock.json   scripts、相依及其可重建版本
├── angular.json                      建置、開發伺服器與 proxy 設定
├── proxy.conf.json                   已接入 serve 的本機 /api 轉送規則
├── tsconfig.json / tsconfig.app.json  TypeScript 與 template 檢查設定
└── src/
    ├── index.html                   放 <app-root> 的 HTML 入口
    ├── main.ts                      啟動 Angular，交出根元件
    ├── styles.css                   全域樣式
    └── app/
        ├── app.config.ts            應用層的框架預設設定
        ├── app.ts                   HttpClient 查詢、三個 signal 與必要資料辨識
        ├── app.html                 點擊／停用綁定、狀態提示與商品表格
        └── app.css                  這個元件的樣式
```

第一個畫面不用 `purchase/`、`store-picking/`、`services/`、Flow 或 Repository。CLI 示範內容已簡化，不是把舊 App 搬回來再刪片段。

### 2.4 啟動新畫面

從工作區根目錄執行：

```powershell
npm --prefix frontend start
```

瀏覽器開 **http://127.0.0.1:4200/**，應看到商品查詢與「尚未載入商品」。**按「載入商品」才 GET，等待時顯示載入中、停用按鈕並清掉舊資料。** 第 3～7 節可對照這條流程。

這個命令會持續占用終端；不要同時再啟動占用4200的 legacy。若看到購買／門市畫面，代表連到舊服務，先確認來源，不強殺其他程序。後端啟動與已接好的代理見第 8 節；正常停止自己啟動的服務用該終端的 Ctrl+C。

## 3. component 不必先想成一整套架構

plain JS 的 `app.js` 放了變數與函式。Angular 這裡先用一個 class 組織它們，再告訴框架哪份 HTML 是它的 template。

下面保留「只改提示、不發 HTTP」的小例子，方便分開看事件與畫面更新。**目前 App 已進到第 6 節的 `loadProducts()`，不用為了閱讀把它退回 `markClicked()`。**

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
- `standalone` 表示這個元件不需要被宣告在 NgModule。Angular 22 預設即為 standalone，因此實際起點省略 `standalone: true` 也相同；目前不用再學一套模組設定。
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

這份 template 對應上面的 App 欄位與方法；**目前 `app.html` 已使用相同的點擊、停用、提示與表格綁定**：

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

| 寫法                            | 對照第一站                                       |
| ------------------------------- | ------------------------------------------------ |
| `(click)="loadProducts()"`    | click listener 呼叫查詢                          |
| `[disabled]="loading()"`      | 設按鈕的 disabled 屬性                           |
| `{{ message() }}`             | 把提示值呈現成文字                               |
| `@if (products().length > 0)` | 有資料才建立表格內容；不用手動 hidden 切換       |
| `@for (...)`                  | 每筆商品建立一列，不自己 appendChild             |
| `track product.productId`     | 用穩定識別關聯資料與表格列，不把名稱或順序當身分 |

`track` 不是商品排序，也不查資料。後端已提供 id，這裡用它，不用 `$index` 當每次重查後都不變的身分；也不用因此新增選取功能。

template 的文字插值會把商品名稱作為文字呈現。不要改用 `[innerHTML]` 去解讀商品名；第一站用 `textContent` 的安全原則仍相同。

`@if` 的內容有自己的建立／移除生命週期，不是單純 CSS 隱藏；這個只讀表格沒有要保留的輸入草稿，沒有因此增加儲存或多畫面狀態問題。先不要把舊版保留購買頁的理由搬進來。

### 7.2 這裡的父子元件、DI 在哪裡？

目前只有一個 App，普通顯示不需要另外設計父子輸入，也不用自己宣告 provider。Angular 內部當然有框架機制，但使用此畫面不代表現在就必須設計一套 Page／Flow／Api 注入階層。

**不要把「Angular 可以做的事」當作「第一個 Angular 畫面必須做的事」。** 看到實際需要再學；新需求沒有確認前，不加 service、input、effect、computed、router 或全域 store。

## 8. 開發環境與 API 連線：不是再用 Boot 直接服務原始 app.ts

第一站的瀏覽器可以直接讀 app.js；Angular 原始 TypeScript／template 需要 CLI 處理。不能把 Angular 的 `src/` 當作普通靜態網頁目錄，就期待瀏覽器直接執行元件。

這次的開發方式是兩個終端：

| 程式                  | 位址                      | 工作                                 |
| --------------------- | ------------------------- | ------------------------------------ |
| 既有後端 local-dev    | `http://127.0.0.1:8081` | 商品 API 與合成 DB                   |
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

新專案的 `angular.json` → projects → pxgo-frontend → architect → serve → options **已設定**：

```json
"proxyConfig": "proxy.conf.json"
```

它是 options 物件的一個屬性，**不是整份 angular.json**。目前已接好，不用再手動加入，也不要拿 legacy 的整份設定覆蓋新專案。

啟動新 Angular 開發伺服器：

```powershell
npm --prefix frontend start
```

在瀏覽器開 **4200**，不是 8081。JS 仍寫 `/api/products`，瀏覽器發向 4200 同源路徑，再由 CLI proxy 轉給 8081；Network 看見4200不表示沒去後端。

proxy 是開發伺服器工作，不會把瀏覽器 API 變成後端，也不會替 production build 永久內建轉送。修改 proxy 設定通常需要重啟 CLI；修改 component／template 則由 CLI 重新編譯，不需要重建後端。

### 8.3 build 與 serve 不同

```powershell
npm --prefix frontend run build
```

這個 script 已存在，只產生 `frontend/dist/pxgo-frontend/browser/` 並退出，不啟動網站、不部署正式環境，也不會替你驗完商品查詢。新專案的 strict build 與 legacy 的測試是不同證據。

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

## 10. 現在可以比較 HttpClient 了

目前已保留事件、資料辨識、signal 與 template，只把 HTTP 呼叫換成 HttpClient。**Angular 這裡叫 `HttpClient`，不是 Spring 後端的 `RestClient`。** 以下對照已完成的替換，不必重新做一遍；fetch 基準仍可從 `629da4b` 查閱。

### 10.1 保留 async／await，只換取得 JSON 的三行

元件新增需要的 import：

```ts
import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
```

在 App class 內取得 Angular 管理的 HTTP client：

```ts
private readonly http = inject(HttpClient);
```

原本 try 區塊的：

```ts
const response = await fetch('/api/products');
if (!response.ok) throw new Error(`HTTP ${response.status}`);
const data: unknown = await response.json();
```

目前已換成：

```ts
const data: unknown = await firstValueFrom(this.http.get('/api/products'));
```

也可以在 `get` 上明寫 `<unknown>`；目前將回傳結果指定為 `unknown` 再交給辨識函式，同樣沒有把網路資料直接當作可信的 Product。

**後面的 `readProducts(data)`、signal 更新與 catch／finally 都保留，HTML 也不用換。** 不另建 service、Flow、interceptor 或新的狀態流程。`@angular/common` 與 RxJS 已是現有相依，不需安裝新套件。

### 10.2 訂閱發生在哪裡？

不是訂閱後端 API，而是訂閱瀏覽器內的 Observable，讓這次普通 GET 開始執行；沒有因此加入輪詢或持續推播。查找這個工具的順序是：IDE 看 `get()` 回傳 Observable → Angular HTTP 文件說明訂閱才發送 → 要保留 await 時，再找 RxJS 的 Observable 轉 Promise 方法，不需要憑空想到函式名稱。

- `http.get<unknown>(...)` 回傳 cold Observable，本身不等於已發請求。
- `firstValueFrom(...)` 會訂閱它，取得第一個值後解除訂閱，並把結果轉成可 await 的 Promise；失敗則 reject，進原本 catch。
- 所以不是同時寫 `subscribe()` 再呼叫 `firstValueFrom()`；那會成為兩次獨立訂閱，可能送兩個 GET。
- HttpClient 預設處理 JSON，非成功 HTTP 與 JSON 解析失敗走錯誤路徑，不再手動檢查 `response.ok`／呼叫 `response.json()`。
- `<unknown>` 仍不驗證回應欄位，`readProducts` 不能省略；Angular 內部預設使用 fetch 傳輸，也不代表它的呼叫介面與原生 fetch 相同。

直接 `await http.get(...)` 不會替 Observable 訂閱，取得的仍不是商品 JSON；接著 `readProducts` 會拒絕。相反地，`firstValueFrom(...)` 即使沒有 await 也會開始請求，只是回傳的 Promise 需要用 `.then/.catch` 或交給呼叫端處理。`await` 暫停的是目前 async 方法的後半段，不是整個瀏覽器；沒有 await 的普通方法也可以直接回傳 Promise。

`subscribe()` 則在 `next`／`error` callback 接續，不會讓 HTTP 同步等待。這次用 `firstValueFrom + await` 是為了保留既有 `try/catch/finally`；若改成 subscribe 卻保留外層 finally，它不會等 HTTP 才恢復按鈕。兩者都能使用，但不是只替換一個函式名稱。

### 10.3 `provideHttpClient` 與 `inject` 不要混成一件事

`inject(HttpClient)` 是取得要使用的 client；`provideHttpClient(...)` 是配置 Angular 如何提供它。**本專案的 Angular 22.3.0 已預設提供 root HttpClient**，這次不為了照舊教材額外加 provider；未來真的需要自訂 HTTP 配置時才用 `provideHttpClient(...)`。它們都不會自己發商品 GET。

替換後沿用第9節的相同情境驗證；這一步的學習重點是 Observable／訂閱與錯誤處理的差異，不是增加選量、儲存、恢復或門市功能。

## 11. 為什麼舊版 CI／文件不能當作新版驗收？

原應用、Angular 測試、HTTP runner 與 E2E scripts 已隨目錄保留在 `frontend-legacy/`。workflow 已調整為**新 frontend 的 strict build**，再加上 **legacy 原有的單元測試、build、真 HTTP 與 Chromium gates**；沒有刪舊案例或 skip gate。

新版目前沒有永久 test target，不用空的 `npm test` 冒充驗證。legacy 測試通過只能說搬移後舊能力仍可用，不能替代新 App 的驗收；本機查詢檢查與 hosted CI 也分開記錄，見下一節。

## 12. 環境驗證與尚未做的事

2026-12-14 已完成目錄調整、固定版本 CLI 生成、新舊相依各自安裝、初始畫面、start 與 proxy 設定；沒有採用 formatter／linter 或新增版測試工具鏈。

已實際檢查：

- 新版 `npm --prefix frontend run build` 通過 strict TypeScript／template 編譯。
- 真正啟動設定中的 Angular CLI `serve` target（以 Architect API 執行同一個 builder，便於正常關閉），使用臨時代理設定與隨機 loopback 埠，不占使用者的4200／8081。
- 獨立 Chromium context 顯示正確標題與初始提示；開頁、未接線按鈕、reload 都沒有 API 請求。桌面／手機截圖已檢視，沒有頁面或 Console 錯誤。
- 另外明確發一次同源 `GET /api/products`，經 CLI proxy 取得自有 Spring Boot／暫存 H2 的真商品 JSON；不是把這次環境探測寫成 App 的自動查詢。
- 自有開發伺服器正常關閉；自有 JVM 經 PID／datasource 核對後正常 Spring／Hikari shutdown、exit0。環境探測只有 GET，該 DB 最後為零購買要求、零保留，沒有碰日常 DB 或使用者服務。
- legacy 的161項 Angular 測試、strict build、真 HTTP 契約／重播與3項 Chromium 案例皆通過；這些只證明搬移後舊能力仍可用，不是新版查詢測試。

安裝正常退出，但 npm 對4個原生間接相依顯示 install-scripts 允許清單提示，沒有自動批准；legacy 另有既有 `dts-resolver` 棄用提示，未為此升級。上述 build／實跑在這個狀態下成功。以上是環境準備當時的證據，不是後續查詢驗收。

### 商品查詢實作進度

`629da4b` 保存最初 fetch 基準：`loadProducts()`、三個 signal、`readProducts`／`isProduct`，以及點擊、停用、狀態提示與商品表格。當時補回了遺漏的 `<p role="status">{{ message() }}</p>`，讓載入／空資料／錯誤不只留在 class。

目前已改成第10節的 HttpClient／firstValueFrom／await，其餘辨識與畫面流程不變，使用者已試跑正常查詢並確認這一站可收尾。不加新業務功能、相依或永久測試框架；測試是後續學習與開發流程的一部分，但不因旁問在這裡切換成工具建置課程。查詢版本的實際驗證結果記錄於 [frontend README](../../frontend/README.md#建置與測試的界線)，發布／CI 狀態另見 [roadmap](../roadmap.md)。

## 官方參考

本教材核對的框架語意與 CLI 選項：

- [Angular CLI：ng new](https://angular.dev/cli/new)
- [元件](https://angular.dev/essentials/components)
- [Template](https://angular.dev/essentials/templates)
- [Signals](https://angular.dev/guide/signals)
- [控制流程與 track](https://angular.dev/guide/templates/control-flow)
- [HTTP 請求](https://angular.dev/guide/http/making-requests)
- [CLI 開發代理](https://angular.dev/tools/cli/serve#proxying-to-a-backend-server)

這些用來核對框架語意；本機實際完成與未驗範圍以上一節為準，不把官方文件或 legacy 綠燈當成新版商品查詢已完成的證據。
