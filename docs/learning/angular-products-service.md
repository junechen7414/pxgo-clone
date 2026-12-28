# Angular 商品查詢 service 與 DI

這是第5站，接在已完成的 [父子元件](angular-components.md) 後面。這次仍不增加業務功能：**把「取得並辨識商品資料」交給一個service，App只協調畫面狀態。**

教材先交，2026-12-23已依本文件正式實作：**App已改用ProductsApi**。範例核對與正式實作是兩件事，證據分別見第10、11節。不要重做第4站，也不要先搬回舊購買流程。

## 1. 這次要做的判斷，不只是搬程式

目前 `App.loadProducts()` 同時知道兩類事情：

- 畫面：開始載入、清空商品與選量、成功／空清單／失敗提示、恢復按鈕。
- 資料取得：GET哪個URL、HTTP結果長什麼樣、必要欄位與重複ID如何辨識。

第4站拆的是「一段UI如何跟父層合作」。這次拆的是「畫面應該向什麼能力要資料」。目標Interface是：

```ts
load(): Promise<Product[]>
```

它的完整意思是：**呼叫一次就查詢一次；成功給已辨識的商品陣列，失敗讓Promise拒絕。** App不用知道回傳JSON有一層 `items`，但仍決定如何向使用者呈現失敗。

這個小App不拆也能運作；本站是有明確學習目的的module抽取，不是聲稱Angular一定要三層架構。若service只轉呼叫、讓App仍懂全部HTTP與辨識細節，就沒有建立這個Interface。

## 2. 先看責任與一次執行順序

| 留在App | 移進ProductsApi | QuantityField保持不變 |
| --- | --- | --- |
| products／loading／message signals | 注入HttpClient | 原生數字欄位與約束 |
| quantityInputs與setQuantity | 相對URL `/api/products` | validity／valueAsNumber與統一提示 |
| rows／subtotal computed | firstValueFrom與await | input／output普通資料 |
| 開始載入便清空、catch／finally | Product型別及網路回傳辨識 | 不發HTTP、不持有整頁狀態 |

```text
使用者按載入
  → App清商品／選量，loading=true
  → ProductsApi.load()
    → HttpClient建立GET Observable
    → firstValueFrom訂閱，開始請求
    → 收到JSON，辨識整份items
  → Promise成功：App保存商品並顯示成功／空清單
  → Promise失敗：App顯示失敗
  → App的finally恢復按鈕
```

service不操作DOM、不寫畫面signal、不顯示toast，也不把錯誤轉成空陣列。否則「真的沒有商品」與「根本沒取得有效資料」就被混成同一件事。

## 3. DI：用你已懂的Spring概念對照

```ts
@Service()
export class ProductsApi {
  private readonly http = inject(HttpClient);
}
```

- `@Service()`提供Angular建立／注入這個class所需的資訊；預設就由應用root injector提供，不必另寫 `providedIn: 'root'`。
- App用 `inject(ProductsApi)` 取得依賴，由Angular處理建立與相依關係，不自己 `new ProductsApi()`。
- 這和Spring把物件交給容器管理、使用者不手動組完整依賴鏈的想法相近；但瀏覽器的Angular應用不是後端JVM，不能把兩邊的容器或生命週期當成同一份。

在這個應用沒有覆寫provider的前提下，root提供的ProductsApi實例會共享。**共享的是service物件，不是HTTP回應。** 本例service沒有商品signal、快取或進行中Promise，每次呼叫load仍各自請求。

因此本次root範圍很直接；不是要先學完所有injector階層，也不是root永遠正確。如果未來把可寫購買狀態放進service，才要重新問誰共享、誰清空、何時銷毀，不能把這站當作建立全域store的理由。

`inject()`要在Angular注入情境中呼叫；Angular建立實例時可用欄位初始化取得依賴，不要把它挪進按鈕事件裡臨時呼叫，也不要在一般情境直接new一個內含inject的service。

## 4. 先定義呼叫契約，再做未接線骨架

將來正式套用時，第一個checkpoint只新增 `frontend/src/app/products-api.ts`，不修改App、不替換查詢：

```ts
import { Service } from '@angular/core';

export interface Product {
  readonly productId: number;
  readonly name: string;
  readonly unitPrice: number;
  readonly availableQuantity: number;
}

@Service()
export class ProductsApi {
  /** 一次查詢取得已辨識的商品；HTTP或資料格式失敗時Promise拒絕。 */
  async load(): Promise<Product[]> {
    throw new Error('ProductsApi 尚未接線');
  }
}
```

骨架明確表示未完成，不回傳 `[]` 假裝查詢成功。它尚未被App注入，正常畫面仍用原本流程。先build確認宣告與型別能編譯，再一次完成下一節的資料取得行為。

不另造 `ProductsApiInterface`、通用Repository、ApiClient基底或service資料夾樹；目前一個具名class與一個方法就足夠。

## 5. 完整目標：service承接HTTP與原有辨識

以下是之後取代骨架的完整 `products-api.ts`。`readProducts`與 `isProduct`沿用現有規則，不藉搬家順便放寬或加嚴API政策。

```ts
import { Service, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

export interface Product {
  readonly productId: number;
  readonly name: string;
  readonly unitPrice: number;
  readonly availableQuantity: number;
}

/** 封裝本次商品GET與回傳辨識；不保存商品、不管理畫面或自動重試。 */
@Service()
export class ProductsApi {
  private readonly http = inject(HttpClient);

  /** 每次呼叫查詢一次；成功回傳整份有效清單，HTTP／JSON／格式失敗時Promise拒絕。 */
  async load(): Promise<Product[]> {
    const data = await firstValueFrom(this.http.get<unknown>('/api/products'));
    return readProducts(data);
  }
}

/** 先檢查整份清單；任一必要欄位不符就拒絕，不略過壞資料或當成空清單。 */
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

### 為什麼不是 `get<Product[]>()` 就好？

HttpClient的型別參數不會在執行期驗證網路回應，而且目前後端回傳的是含items的物件，不是裸陣列。

這裡拿 `unknown`，在資料進入應用的地方辨識一次；成功後，App才可依Product型別使用它。**TypeScript型別、HTML輸入約束、網路資料辨識是不同來源的保證**：上一站原生input已會驗證，便讀其結果；這裡沒有同等的執行期驗證器，就不能只宣告型別並刪除辨識。

辨識函式是這個module的Implementation，App不需要匯入它；Product型別則是方法結果的一部分，所以一起export。不必先為一個資料型別新增models層。

## 6. App接線：換依賴，不改畫面流程

先移除App對HttpClient及firstValueFrom的imports，加入：

```ts
import { ProductsApi, type Product } from './products-api';
```

將原本 `private readonly http = inject(HttpClient)` 換成：

```ts
private readonly productsApi = inject(ProductsApi);
```

`loadProducts()` 的完整目標如下；除了取得資料那一段，其餘開始／成功／catch／finally保持原樣：

```ts
/** 手動查詢一次；開始清舊資料，結束恢復按鈕，不自動重試。 */
async loadProducts(): Promise<void> {
  this.loading.set(true);
  this.products.set([]);
  this.quantityInputs.set({});
  this.message.set('載入中…');

  try {
    const products = await this.productsApi.load();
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

App內原本的Product、readProducts、isProduct移除，**不是保留兩份同名宣告各驗一次**。其餘signal、computed、QuantityField、template、CSS都不變。

### 這次不加 `imports: [ProductsApi]`

第4站的 `imports: [QuantityField]` 是給template用子元件；ProductsApi不是template tag，不放進那裡。這次由 `@Service()` 預設的root範圍提供service，不再加一份 `providers: [ProductsApi]`。

沿用現有已能正常查詢的HttpClient注入設定，不重建bootstrap、改proxy或導入新的HTTP工具。`app.config.ts`、`main.ts`、manifest／lockfile、CLI／CI均不用因本次抽取改動。

## 7. Promise、Observable與錯誤：只把熟悉的路徑移到合適位置

本例讓service回Promise，是為了保持現有await流程，**不是規定Angular service都必須回Promise**。

- `http.get(...)`建立冷Observable，單獨建立它不代表已送出請求。
- `firstValueFrom(...)`呼叫時訂閱，取得第一個值後解除訂閱，並回傳Promise。不是await才替Observable訂閱。
- 此GET使用預設的body回應；沒有改成 `observe: 'events'`，所以第一個值就是回應body，不是進度事件。
- HTTP／JSON失敗使Promise拒絕；readProducts在async方法內丟錯也使Promise拒絕，App的await便進catch，最後仍執行finally。
- `return []`表示成功但無商品，不能拿它掩蓋錯誤。這次不新增包一層Result型別或自訂錯誤階層。

**service建構不查詢，呼叫load才查詢。** 不在欄位初始化寫 `request = this.load()` 或保存同一個Promise；否則可能變成注入就請求，或重查反而重用舊結果。root共享與每次load的新請求要分開看。

沒有新增訂閱管理、取消、重試或逾時策略；這裡是目前一個App、一次GET等待一個body的例子，不把它直接推廣到永不結束的事件流。

## 8. 增量與驗收：功能應該一樣，但責任已不同

| checkpoint | 實際改動 | 完成條件 |
| --- | --- | --- |
| 一：未接線骨架 | 新增ProductsApi與Product，不動App | strict build過，原查詢仍能用；不把throw骨架當成功查詢 |
| 二：完整取得資料 | 補HTTP與原辨識，App改注入及呼叫，刪舊副本 | strict build過；正常、空清單、格式錯誤與HTTP失敗均保持原行為 |
| 三：同一畫面回歸 | 驗正式接線後的互動 | 重查／選量／小計／父子回報沒有倒退，無新請求或持久化副作用 |

必要核對：

1. 開頁與reload不自動GET；單純注入service也不查詢。
2. 按一次載入就一次GET；重查真的重新請求，不讀取快取，等待時清舊商品／數量並停用按鈕。
3. 正常結果、空清單分別呈現；缺必要欄位或重複ID要整份拒絕，不顯示部分清單。
4. HTTP、網路、JSON失敗仍由App顯示失敗，按鈕恢復，下一次可手動重試。
5. 子元件數量、原生步進、統一提示、null／0區別、安全整數、小計與焦點等既有行為維持；輸入不發HTTP或POST。
6. service內沒有signals／DOM／storage，App不再匯入HttpClient或辨識JSON，沒有第二份驗證或狀態庫。

測試可以從Interface驗：用可控制的HttpClient替身，呼叫真正service，確認一次load的請求、回傳與拒絕；或在隔離瀏覽器回應本頁GET，檢查完整畫面。這是兩種證據，不是測了替身就已驗真後端；本輪不新增永久test target或安裝新測試框架。

## 9. 這一站不做什麼？

不新增確認頁、POST、購買意圖、購物車、門市、儲存／恢復、輪詢、搜尋排序或任何新業務規則。不加Forms、Flow、全域store、effect、interceptor、重試／逾時、Repository interface或新工具鏈。

這次只有ProductsApi一個service，與App／QuantityField兩個元件；HTTP資料邊界與UI組合不是同一種拆法。不需要為了學DI先把每個函式都變成可注入class。

正式教材位於新的 `.claude/worktrees/angular-service-learning/`，基準 `fe8a2e7`（PR #11合併）。第4站worktree已退休，不回到舊路徑開工。相依依自己的lockfile重建，不搬秘密／個人設定／舊node_modules；啟動方式見 [frontend README](../../frontend/README.md)。

## 10. 本輪教材核對，不是正式service驗收

2026-12-22，以本專案Node24.22.3、npm11.19.1、Angular22.3.0、TypeScript6.0.3、RxJS7.8.2核對：

- 新工作區依自己的lockfile執行 `npm --prefix frontend ci --no-fund --no-audit`，未改manifest／lockfile或批准install scripts；保留既有dts-resolver棄用與4項install-scripts提示。
- 未改動的正式App通過 `npm --prefix frontend run build`。這只驗第4站已合併的起點，不能當service已正式接線。
- 暫存工具直接抽取本教材的未接線骨架、完整service與App接線片段，兩個checkpoint均以既有strict TypeScript／strictTemplates設定編譯通過。另比對移出的readProducts／isProduct與現有App完全相同，沒有修改辨識政策。
- 抽出的真正ProductsApi在Angular injector與可控制的HttpClient替身下通過**14項契約檢查**：同一injector共用實例、建構時零請求、load在await前訂閱、每次load新請求、成功／空清單、null／錯誤形狀／缺欄位／重複ID／空名稱／負可用量拒絕、HTTP與JSON錯誤保持拒絕，以及失敗後可再次明確呼叫成功。
- 暫存檢查沒有新增套件、正式測試target、service檔案、bootstrap／proxy／CLI／CI設定，也沒有啟動瀏覽器、後端或操作DB；腳本與暫存輸出不提交。

**限制：** 14項是service／DI契約檢查，不是14項瀏覽器案例或真HTTP；不能當正式接線的畫面回歸。正式實作的證據見第11節。

## 11. 2026-12-23正式實作

- 新增 `frontend/src/app/products-api.ts`：先只放未接線骨架，strict build通過（checkpoint一）；再補HTTP與沿用的readProducts／isProduct。
- `app.ts`改注入ProductsApi、呼叫 `load()`，刪除自身的Product、readProducts、isProduct及HttpClient／firstValueFrom匯入（checkpoint二），strict build通過。
- 未改 `app.config.ts`、`main.ts`、manifest／lockfile、CLI／CI；沒有新增test target。
- 使用者在瀏覽器按載入，確認結果正確。

### checkpoint三：同一畫面回歸（21項）

對正式build輸出（`frontend/dist`）用暫存Node腳本起假的 `/api/products`，以本機Chrome headless經遠端除錯協定操作真實DOM；沒有新增套件、沒有碰真後端或DB，腳本與暫存輸出不提交。結果21項全過、API請求共14次：

- 開頁零GET、初始訊息正確。
- 正常載入：一次GET、成功訊息、2列、按鈕恢復；選量與小計（2×30＋3×20＝120）、超過可用量的子元件錯誤、改回有效後恢復。
- 重查：等待中按鈕停用、訊息「載入中…」、舊商品與選量清空；完成後多一次GET、顯示新資料、數量回到0。
- 空清單與「失敗」分開呈現。
- 整份拒絕：缺欄位、重複ID、空白名稱、負可用量、單價0、items非陣列、裸陣列、null，都顯示失敗、無表格、按鈕恢復。
- HTTP 500與JSON解析失敗顯示失敗；失敗後再按可成功恢復。
- 全程只有 `GET /api/products`，沒有POST或其他請求。

**限制：** 這是假後端加單一瀏覽器（Chrome）的證據，不是真後端、真proxy、跨瀏覽器、實體手機或hosted CI；腳本沒有保留為正式test target。

## 官方參考

- [Angular：建立與使用service](https://angular.dev/guide/di/creating-and-using-services)
- [Angular：注入情境](https://angular.dev/guide/di/dependency-injection-context)
- [Angular：HttpClient請求、型別與錯誤](https://angular.dev/guide/http/making-requests)
- [RxJS：firstValueFrom](https://rxjs.dev/api/index/function/firstValueFrom)

範例以本專案鎖定的Angular22.3.0／RxJS7.8.2為準。Angular v22起官方best practices建議新的單例service用 `@Service()`，本專案新版 `frontend/` 的 `ProductsApi` 已採用；`@Service()` 預設範圍與 `@Injectable({ providedIn: 'root' })` 相同，行為不變。`frontend-legacy/` 沿用 `@Injectable`，不為此改動舊版。
