# Angular 數量輸入與 computed 小計

這是第三站，從已完成的 [HttpClient 商品查詢](angular-products.md) 接續。這次不重做查詢，也不搬回舊購買流程，只看：**使用者輸入 → signal 保存輸入 → computed 推算 → template 顯示**。

這份教材可一次連續閱讀，不必逐節回覆，也不要求閉卷默寫。理解資料怎麼走之後，可以讓 AI 協助套用與補齊細節。

**目前只交教材，下面的數量／小計範例尚未套入 `frontend/src/app/`。** 現有 App 仍是手動商品查詢；不要把讀完文件、範例通過編譯或 legacy 測試通過，當成新功能已實作或自己已完全掌握。

## 0. 這一站的範圍

使用者已確認：

| 情況 | 行為 |
| --- | --- |
| 成功載入商品 | 每列增加數量輸入，初始為 `0`，表示未選 |
| 合法輸入 | `0` 到本次顯示可用量之間的整數 |
| 空白、小數、負數、非數字或超量 | 保留輸入、就地提示，不偷偷改成 `0`、四捨五入或截到上限 |
| 有任一列錯誤 | 不顯示一個看似有效的小計，不只加總其他合法列 |
| 合法數量改變 | 立即重新試算，不發 API 請求 |
| 再按「載入商品」 | 查詢開始便清除舊商品與數量；成功的新資料從 `0` 開始 |
| 重新整理頁面 | 回到「尚未載入商品」，不保存、不恢復，也不自動查詢 |

畫面只有**每列數量＋表格下方一個試算小計**，不額外增加每列金額、購物車頁或確認頁。單價與可用量沿用本次 GET 的資料。

**試算不是保留庫存，不表示後端已確認價格或供應，也不是最終應付金額。** 這次不送 POST，不新增後端端點、不改 DB；沒有儲存／恢復、門市、輪詢或自動重查。

## 1. 先看一個具體過程

假設本次查詢得到白米單價 `80`、可用 `20`，雞蛋單價 `60`、可用 `2`：

1. 剛載入：兩列都是 `0`，試算小計為 `NT$ 0`。
2. 白米輸入 `2`：保存的是輸入文字 `'2'`，檢查後得到數量 `2`，小計為 `160`。
3. 雞蛋輸入 `1`：小計變成 `220`。
4. 把白米欄位清空：保存 `''`，該列提示「請輸入數量」，有效小計暫不顯示。
5. 白米重新輸入 `2`：錯誤消失，小計回到 `220`。

第 2～5 步都只在瀏覽器內執行，不需要 HTTP，也沒有改庫存。

這裡有兩種不同的資料：

- **來源狀態**：本次商品清單、每列使用者實際輸入的文字。
- **推導結果**：輸入是否合法、可計算的數量、錯誤提示、試算小計。

來源需要保存；推導結果可以從來源算出，不要再各存一份並手動同步。

## 2. 為什麼數量先保存 string？

即使畫面叫「數量」，原生 `<input>` 的 `.value` 仍是字串。使用者編輯時可能暫時留下 `''`、`'-'` 或 `'2.5'`，這些狀態不能都用一個合法數字表示。

尤其：

```ts
Number('') === 0;       // true，但空白不代表使用者選了 0
parseInt('2.5', 10);    // 2，但本次不允許偷偷截掉小數
parseInt('2abc', 10);   // 2，也不是合法的完整輸入
```

所以這一站先保存原文，再檢查整個字串。範例只接受由 `0`～`9` 組成的十進位整數文字；`02` 可以表示 `2`，但不改寫欄位。`2.0`、`2e1`、`+2`、`0x10` 或數字前後有空格都提示錯誤，不擅自轉成另一種寫法。

我們選用 `type="text" inputmode="numeric"`：保留原文，並提示手機顯示數字鍵盤。**`inputmode` 不是驗證規則**，不能靠它阻止所有非法輸入。`type="number"` 也不會自動解決這些政策；瀏覽器可能接受指數格式、把無法解析的內容呈現成空值，`min`／`max` 更不是自動截值。

這只是本次小畫面的明確取捨，不是說 Angular 表單都應使用文字欄位。

## 3. signal 保存什麼，computed 又做什麼？

目前已經有商品來源：

```ts
readonly products = signal<Product[]>([]);
```

接著增加一個按商品 ID 保存原始輸入的 signal：

```ts
private readonly quantityInputs = signal<Record<number, string>>({});
```

這裡只補必要的 TypeScript／JavaScript：

- `Record<number, string>` 表示用數字當 key、字串當 value 的物件型別，不是 Java 的 record，也不會建立另一種執行期容器。
- 例如商品 `101` 的輸入可讀成 `inputs[101]`；普通物件內的數字屬性 key 實際以字串保存，這裡不依賴它的排列順序。
- 初始 `{}` 沒有任何輸入。讀不到某個 ID 時，以 `'0'` 作為初始顯示；不代表遇到空白也補 `0`。
- `private` 表示 template 不直接操作整份字典，改由元件方法保存輸入。
- `readonly` 限制欄位重新指向另一個 signal，不阻止對這個 signal 呼叫 `.set()`／`.update()`。

`computed` 則用來宣告「這個值是從其他 signal 算出來的」。先看概念，不必先加入這個小例子：

```ts
const quantity = signal(2);
const amount = computed(() => 80 * quantity());
```

`quantity.set(3)` 改的是來源；之後讀 `amount()` 會得到 `240`。`amount` 沒有 `.set()`，因為它不是另一份任意填寫的小計。

這不是 `async`、HTTP 訂閱或背景執行緒。Angular 會記住計算中實際讀過的 signals：第一次讀取才計算並快取，依賴改變後快取失效，下次讀取才重新計算。template 讀取它時，就能隨來源變更反映結果；不代表每個 `.set()` 都同步畫一幀。

## 4. 第一步：只讓輸入更新來源

以下開始是可接到目前 App 的實作片段。**先不要改 `Product`、`readProducts`、`isProduct` 或 HttpClient 的處理。**

先把 `app.ts` 第一行換成：

```ts
import { Component, computed, inject, signal } from '@angular/core';
```

原本的 HttpClient、firstValueFrom imports 保留。把第 3 節的 `quantityInputs` 欄位放進 `App`，再加入這個方法：

```ts
/** 保存指定商品的原始輸入；合法性與小計由 computed 推導，不在這裡同步金額。 */
setQuantity(productId: number, raw: string): void {
  this.quantityInputs.update(inputs => ({
    ...inputs,
    [productId]: raw,
  }));
}
```

它的順序是：

1. `.update(...)` 把 signal 的目前值交給 callback，這裡把參數命名為 `inputs`。
2. `...inputs` 把原有欄位放進一個**新物件**。
3. `[productId]: raw` 用這次商品 ID 當屬性名稱，更新這一列；其他列保留。
4. 回傳新物件，成為 signal 的新值。

`inputs => (...)` 是 arrow function；括號讓 `{ ... }` 被當成要回傳的物件，不是函式本體。這個 callback 是同步計算新值，不是訂閱。

不要只寫 `this.quantityInputs()[productId] = raw`。那會直接修改原物件，沒有透過 signal 告知變更；即使之後把同一個物件 `.set()` 回去，預設的 `Object.is` 比較也可能把它視為未變。這裡明確回傳新物件即可，不需 deep clone 或新增狀態庫。

## 5. 第二步：把原文辨識成數量或錯誤

以下介面與函式放在 **`App` class 外**，和現有 `Product`／`readProducts` 等輔助宣告同一層，不要貼進 `loadProducts()`：

```ts
interface QuantityCheck {
  readonly quantity: number | null;
  readonly error: string;
}

/** 檢查完整輸入；不改寫原文、不截小數或上限，0 表示未選。 */
function readQuantity(raw: string, availableQuantity: number): QuantityCheck {
  if (raw.trim() === '') {
    return { quantity: null, error: '請輸入數量，0 表示未選。' };
  }
  if (!/^[0-9]+$/.test(raw)) {
    return { quantity: null, error: '請輸入 0 或正整數。' };
  }
  const quantity = Number(raw);
  if (!Number.isSafeInteger(quantity)) {
    return { quantity: null, error: '數量超出可精確表示的整數範圍。' };
  }
  if (quantity > availableQuantity) {
    return { quantity: null, error: `不可超過本次可用量 ${availableQuantity} 件。` };
  }
  return { quantity, error: '' };
}
```

這段沒有接觸 DOM、signal 或 HTTP：

- `/^[0-9]+$/` 檢查整個字串至少有一位數字；因此負號、小數點、指數、其他文字都不通過。
- `Number(...)` 是在文字形狀正確後才轉數字，不是先轉完再猜使用者意思。
- `Number.isSafeInteger` 避免 JavaScript 把太大的整數近似值當成精確數量。
- 合法時回傳數字和空錯誤；非法時回傳 `null` 和原因。`number | null` 表示兩者之一，`null` 不是 `0`。
- `return { quantity, error: '' }` 中的 `quantity` 是 `quantity: quantity` 的簡寫。

這個檢查使用**本次 GET 的可用量**，不向後端保留或再次核庫存。可用量為 `0` 的列仍能輸入 `0`；輸入 `1` 才是超量，不另外增加缺貨工作流。

## 6. 第三步：computed 組出畫面需要的列

把以下欄位放在 `App` 中、`quantityInputs` 宣告之後：

```ts
readonly rows = computed(() => {
  const products = this.products();
  const inputs = this.quantityInputs();
  return products.map(product => {
    const raw = inputs[product.productId] ?? '0';
    const checked = readQuantity(raw, product.availableQuantity);
    return {
      product,
      raw,
      quantity: checked.quantity,
      error: checked.error,
    };
  });
});
```

- `.map(...)` 把每個商品轉成一筆供畫面使用的資料，回傳新陣列；沒有過濾掉錯誤商品。
- 每筆同時有 `product`、原始 `raw`、檢查後的 `quantity` 與 `error`，template 不必自己解析輸入。
- `?? '0'` 只在 key 不存在而讀到 `undefined` 等空值時提供預設；`''` 不會被換成 `'0'`。
- 計算讀取 `products()` 與 `quantityInputs()`；任一來源更新，之後讀 `rows()` 就能取得對應結果。

`rows` 是唯讀的推導結果，不要再寫 `rows.set(...)`。也不必把錯誤提示另存成 signal，再在每個事件裡清一次。

## 7. 第四步：computed 加總，而不是再存一份總額

接在 `rows` 欄位後：

```ts
readonly subtotal = computed(() => {
  let total = 0;
  for (const row of this.rows()) {
    if (row.quantity === null) return null;
    total += row.product.unitPrice * row.quantity;
    if (!Number.isSafeInteger(total)) return null;
  }
  return total;
});
```

這次刻意用普通迴圈，不必先學較密的 `reduce` 寫法：

1. 從 `0` 開始。
2. 任一列數量非法，整個小計回傳 `null`，不以 `0` 代替、不忽略那列。
3. 合法才加上單價 × 數量。
4. 若金額超過 JavaScript 可精確表示的整數範圍，也不把近似值顯示成有效小計。這是數值保護，不是新增金額上限政策。
5. 所有列都合法才回傳總額。

正常合成資料的 `80 × 2 + 60 × 1` 是 `220`，全選 `0` 就是 `0`。當 `rows` 為空，這段計算本身也回 `0`，但下一節的 template 只在有商品時顯示試算區，所以尚未載入、載入中、查詢失敗或空清單不會被顯示成已完成試算。

對照手動同步的做法：若另存 `subtotal = signal(0)`，就得記得在輸入、重查、錯誤復原時全部更新它。現在只修改來源，小計由來源決定，少了一組可能不同步的狀態。**不需要 `effect` 把計算結果再寫回另一個 signal。**

## 8. 第五步：template 接上原生輸入事件

以下是對應上述欄位的完整 `app.html`。它取代目前的 template，不是另外開一頁；標題、手動查詢按鈕和 `message()` 都保留：

```html
<main>
  <h1>Angular 商品查詢</h1>
  <button type="button" [disabled]="loading()" (click)="loadProducts()">載入商品</button>
  <p role="status">{{ message() }}</p>
  @if (rows().length > 0) {
  <table>
    <caption>本次查詢結果與數量試算</caption>
    <thead>
      <tr>
        <th scope="col">商品名稱</th>
        <th scope="col">單價</th>
        <th scope="col">可用量</th>
        <th scope="col">數量</th>
      </tr>
    </thead>
    <tbody>
      @for (row of rows(); track row.product.productId) {
      <tr>
        <td>{{ row.product.name }}</td>
        <td>NT$ {{ row.product.unitPrice }}</td>
        <td>{{ row.product.availableQuantity }} 件</td>
        <td>
          <label>
            {{ row.product.name }}數量
            <input #quantityInput type="text" inputmode="numeric" class="quantity-input"
              [value]="row.raw"
              (input)="setQuantity(row.product.productId, quantityInput.value)"
              [attr.aria-invalid]="row.error ? 'true' : null"
              [attr.aria-describedby]="row.error ? 'quantity-error-' + row.product.productId : null">
          </label>
          @if (row.error) {
          <p class="quantity-error" [id]="'quantity-error-' + row.product.productId">{{ row.error }}</p>
          }
        </td>
      </tr>
      }
    </tbody>
  </table>
  @if (subtotal() === null) {
  <p role="status">暫無有效試算小計：數量有誤，或金額超出可精確試算範圍。</p>
  } @else {
  <p>試算小計：NT$ {{ subtotal() }}</p>
  }
  <p>僅依本次查詢試算，不保留庫存，也不代表已確認價格或供應。</p>
  }
</main>
```

先聚焦這三個連接點：

| 寫法 | 做什麼 |
| --- | --- |
| `#quantityInput` | 建立這一列原生 input 元素的 template 參照，不是新 signal，也不是額外元件 |
| `[value]="row.raw"` | 把狀態的文字顯示到 input，方向是狀態 → DOM |
| `(input)="setQuantity(..., quantityInput.value)"` | 每次編輯時把當下原文交給元件，方向是事件 → 狀態 |

Angular 仍替你管理事件 listener；不是省略了事件。這裡用 template 參照取得 `HTMLInputElement.value`，避免直接把型別較寬的 `$event.target` 當 input，或用 `any`／型別斷言繞過 strictTemplates。

`[value]` 本身不會把輸入反向寫進 signal，所以 `(input)` 不能省略；這兩條明確的路徑也不需要 `[(ngModel)]`。`(input)` 會在編輯時處理，不必等欄位失去焦點才提示。

`label` 提供輸入名稱；`aria-invalid` 標示錯誤，`aria-describedby` 把錯誤文字連到對應欄位。`[attr....]` 綁定 HTML attribute，回傳 `null` 時移除它。這些不負責計算金額。

**不要寫 `@if (subtotal())` 來決定是否顯示有效金額。** `0` 在條件判斷中是 false，但 `NT$ 0` 是合法結果。這裡明確比較 `null`，才不會把「全部未選」誤當「沒有有效小計」。

本節的「input」是 HTML 輸入元素與瀏覽器事件，不是在學 Angular 的 `input()` 父子元件資料傳遞 API。

### 只補必要的欄位樣式

在既有 `app.css` 後追加，不取代原本的 `main`／`button` 規則，也不引入 UI kit：

```css
.quantity-input {
  display: block;
  width: 5rem;
  max-width: 100%;
  box-sizing: border-box;
  font: inherit;
}

.quantity-error {
  margin: 0.25rem 0;
  max-width: 12rem;
  color: #b42318;
}
```

錯誤有文字說明，不只依賴紅色。真正套用後仍需檢查桌面／手機排版，範例編譯不會替你驗證畫面寬度。

## 9. 第六步：重查時清除舊輸入

目前 `loadProducts()` 已在開始時清商品。把方法開頭調成以下順序；**只有多加 `quantityInputs.set({})`，原本 try／catch／finally 不換**：

```ts
this.loading.set(true);
this.products.set([]);
this.quantityInputs.set({});
this.message.set('載入中…');
```

成功後仍是 `readProducts(data)` 再 `this.products.set(products)`。新清單找不到任何保存的數量 key，因此每列重新顯示 `'0'`；若查詢失敗，舊商品和舊數量也不會冒充這次的結果。

重新整理頁面則是重新建立 App，原本的 `products = []`、`quantityInputs = {}`、初始提示再次生效。這裡沒有 storage，不需要再寫保存、恢復或跨分頁同步。

## 10. 套用順序與環境

這次只涉及目前 App 的三個檔案：

1. `app.ts`：第一行增加 `computed`；App 內增加 `quantityInputs`、`rows`、`subtotal` 與 `setQuantity`，宣告順序如教材；class 外增加 `QuantityCheck`／`readQuantity`；查詢開始增加清數量一行。
2. `app.html`：使用第 8 節完整 template，表格從 `products()` 改讀 `rows()`。
3. `app.css`：追加第 8 節兩條規則。

不需要改 `app.config.ts`、HTTP provider、bootstrap、proxy、package.json、lockfile、CLI 或 CI；不增加 Forms、service、Flow、Router、effect、狀態庫、formatter／linter或永久測試工具。

這輪使用**新的專用 worktree**，不是已退休的 `frontend-learning-guide`。在新工作區根目錄確認位置：

```powershell
Get-Location
git branch --show-current
Test-Path .\frontend\src\app\app.ts
```

使用自己的鎖檔安裝相依；已安裝過的同一工作區不需每次重跑：

```powershell
npm --prefix frontend ci --no-fund --no-audit
npm --prefix frontend run build
```

build 只做 strict TypeScript／template 建置，不會啟動網站。啟動與停止方式沿用 [frontend README](../../frontend/README.md#啟動在這份工作區的-repo-根目錄)：已有8081後端便不再開第二份，前端用 `npm --prefix frontend start`，開 `http://127.0.0.1:4200/`。不要複製 main 的 `.env`、個人工具設定或另一份 node_modules；不要為教材停止使用者程序、清日常 DB 或修改後端。

## 11. 真正套好後怎麼驗收？

以下是**待實作後執行的驗收清單**，不是本教材已完成所有瀏覽器驗證的宣告。測試仍會在後續學習；現在不因這一站另搭工具鏈。

| 操作 | 預期 |
| --- | --- |
| 開頁／reload | 尚未載入，沒有商品 GET，也沒有試算區 |
| 手動載入正常商品 | 一次 GET，每列 `0`、沒有數量錯誤，小計 `NT$ 0` |
| 白米80選2、雞蛋60選1 | 小計 `NT$ 220`，商品名稱與其他欄位不變 |
| 修改其中一列 | 其他列的輸入保留，沒有新增 GET 或任何 POST |
| 清空欄位或只輸入空格 | 原文保留、出現提示，小計不當作 `0` 或只算其他列 |
| 輸入 `-1`、`2.5`、`abc`、`2e1` | 提示錯誤、不截值，沒有有效小計 |
| 可用量2輸入3 | 超量提示；改回2後立即恢復有效小計，不必 blur |
| 以瀏覽器內替身資料提供可用量0 | 0合法，1超量；不為此改日常 DB |
| 貼上超大整數 | 不以近似整數算有效金額；一般範圍內仍正常 |
| 合法輸入改回全部0 | 顯示 `NT$ 0`，不因 false-like 值隱藏 |
| 有輸入時再按載入 | 等待時清掉舊表／試算，按鈕停用；新資料各列0 |
| 這次載入失敗／空清單 | 沿用既有失敗／空清單提示，不留舊小計 |

同時保留上一站的必要欄位辨識、純文字商品名、載入中、空清單和 HTTP／網路／JSON 失敗分支。不要為製造例子送單、改庫存或清庫。

## 12. 讀完後要帶走什麼？

不是記住所有型別或語法，而是能沿著一個動作說明：

**使用者把白米改為 `2` → input 事件取得 `'2'` → 方法更新來源 signal → computed 得到合法數量與新小計 → template 顯示。**

- 事件處理只保存原始輸入，不在各處重算／同步總額。
- 衍生計算不發 HTTP、不更新別的 signal，也不修改商品資料。
- `0` 是合法未選；`null` 表示目前沒有可用的計算結果，兩者不能混用。
- 看到畫面試算不等於送出購買要求，更不代表庫存已保留。

你可以先讀完整份，再針對不清楚的段落提問；接實作時也可以讓 AI 協助。**本輪教材交付不等於應用已實作，也不等於第三站里程碑已收尾。** 後續先套用並核對這個小範圍，再依使用者試跑進入 PR／CI／合併後核驗與安全退休，不在教材交付時提前清掉學習工作區。

## 13. 本次教材核對，不是功能驗收

2026-12-18，在新的工作區使用 Node24.22.3、npm11.19.1與鎖定的 Angular22.3.0／TypeScript6.0.3：

- `npm --prefix frontend ci --no-fund --no-audit` 正常退出；保留既有 lockfile，沒有新增相依。npm 顯示 `dts-resolver` 棄用與4個原生間接相依的 install-scripts 允許清單提示，未自動批准或升級。
- 未改動的 App 通過 `npm --prefix frontend run build`；這只證明現有商品查詢仍可建置。
- 暫存腳本直接抽取本文件的 TypeScript／HTML／CSS 範例，組入目前 App 的暫存副本，以既有 strict TypeScript／strictTemplates 設定編譯通過，未改寫正式來源。
- 抽取的原文辨識與 signal／computed 程式通過25項暫存檢查，涵蓋有效加總、0、空白、小數、負數、非數字、超量、超大整數、修正後恢復、其他列保留與重查清空。這是程式計算／狀態檢查，不是25項瀏覽器案例。
- 這次五份教材／入口的54個本機文件連結目標存在；App來源、manifest、lockfile與CLI設定保持不變。

暫存檢查沒有加入 repo 的測試工程；沒有啟動後端、操作 DB 或停止使用者程序。**尚未把範例套入真 App，也未驗證它的輸入互動、網路請求次數或桌面／手機排版。** 第11節仍是後續實作驗收清單，不拿本次教材檢查或 legacy CI 取代。

## 官方參考

- [Angular Signals：computed、update、依賴追蹤與相等性](https://angular.dev/guide/signals)
- [Angular Template variables：原生元素參照](https://angular.dev/guide/templates/variables)
- [Angular Event listeners：事件綁定](https://angular.dev/guide/templates/event-listeners)
- [MDN：HTMLInputElement.value 的 string 值](https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/value)
- [MDN：inputmode 是鍵盤提示，不強制驗證](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/inputmode)

官方文件用來核對語意；真正 App 的已做範圍以程式與當次驗證為準，不拿文件或 legacy 的通過結果替代新功能驗收。
