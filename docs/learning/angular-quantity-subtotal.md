# Angular 數量輸入與 computed 小計

這是第三站，從已完成的 [HttpClient 商品查詢](angular-products.md) 接續。這次不重做查詢，也不搬回舊購買流程，只看：**使用者輸入 → signal 保存輸入 → computed 推算 → template 顯示**。

這份教材可一次連續閱讀，不必逐節回覆，也不要求閉卷默寫。理解資料怎麼走之後，可以讓 AI 協助套用與補齊細節。

**2026-12-20：已依使用者要求套入 `frontend/src/app/`，並改用原生數字輸入；這份文件保留實作對照，不再是尚待開工的清單。** 文字版的試跑與歷史驗證見第14節，數字版與發布狀態見第15節。使用者確認本階段切法合理，後續決定優先用輸入定義減少例外並授權提交／推送／PR與CI；合併仍由使用者決定。不把編譯或legacy測試通過當成已學會。

本次調整學習定位：上一站的動態呈現與依狀態停用按鈕，已經在用「狀態驅動畫面」。數量／小計只是將既有理解套用到多筆輸入，`computed` 補上推導值的依賴追蹤與快取；不需要將每個語法或欄位當成新的學習關卡。以下細節供查閱，並非多個架構層；實作仍只有一個 App。接續以可執行骨架加完整行為切片，每個增量測試／編譯，聚焦責任、取捨與驗證，常規接線可交給 AI。

## 0. 這一站的範圍

使用者已確認：

| 情況 | 行為 |
| --- | --- |
| 成功載入商品 | 每列增加數量輸入，初始為 `0`，表示未選 |
| 合法輸入 | `0` 到本次顯示可用量之間的整數 |
| 輸入控制 | 原生 `type="number"`，`min="0"`、本次可用量作 `max`、`step="1"`、`required`，提供原生步進 |
| 空白、小數、負數或超量 | 就地提示，不偷偷補 `0`、四捨五入或截到上限；非數字由瀏覽器阻擋或清理，不保證保留原文 |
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

- **來源狀態**：本次商品清單、每列原生數字欄位的 `.value`（字串，可能為空）。
- **推導結果**：輸入是否合法、可計算的數量、錯誤提示、試算小計。

來源需要保存；推導結果可以從來源算出，不要再各存一份並手動同步。

## 2. 用 number 控制簡化輸入，為什麼 signal 仍保存 string？

**`<input type="number">` 是原生輸入控制的種類，不是 TypeScript 變數型別。** 它提供數字編輯與通常的上下步進；但 `.value` 仍是字串。這次直接保存欄位給出的值，驗證成功後的 `quantity` 才是 `number`。

最重要的差別仍是「空白不等於0」：

```ts
Number('') === 0; // true，但清空欄位不代表使用者選了0
```

所以先判斷 `raw === ''`，再用 `Number(raw)` 取得數值。也可以另設 `number | null` 保存數字／空白，但不是換成number控制就必須重寫狀態；目前小字典已足夠，維持來源 → computed → template 的路徑即可。

這次依使用者決定採**用定義減少例外**：

```html
<input type="number" min="0" max="20" step="1" required>
```

- `type="number"`：讓瀏覽器處理數字編輯。字母可能被阻擋，未完成的負號或指數可能使 `.value` 成為空字串；不再承諾保留每個錯誤原文，也不補做攔鍵或自製解析器。
- `min="0"`／`max="20"`：原生步進與範圍合法性條件；實際max綁定本次商品可用量。
- `step="1"`：步進以1為單位，配合min=0描述整數；`required` 使空白不合法。
- **這些條件不保證手動鍵入小數、負數或超量一定被阻止。** 應用仍檢查非負整數、安全整數與本次可用量，錯誤就沒有有效小計，不偷偷截值。
- 接受數值而非指定文字拼法。瀏覽器接受的 `2.0`、`2e0` 都是2，`2e1` 是20；在可用量內可以合法，不再加上「只能0～9」的額外規則。

目前仍用 `inputmode="numeric"` 提示手機數字鍵盤；它不是驗證規則。原生步進的外觀與鍵盤依瀏覽器／裝置不同，這次不加自製左右「−／＋」按鈕或滑桿。

原先文字版是為了完整保留錯誤原文，並非Angular強制；使用者試跑後選擇數字控制的簡單性，這是同一個小切片內的UI取捨，不需要另加架構層。

## 3. signal 保存什麼，computed 又做什麼？

目前已經有商品來源：

```ts
readonly products = signal<Product[]>([]);
```

接著增加一個按商品ID保存數字欄位 `.value` 的signal（含空白，不代表保存瀏覽器拒絕的原文）：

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
/** 保存數字欄位的值（含空白）；合法性與小計由 computed 推導。 */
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

/** 檢查數字欄位的值；空白不當成 0，不截小數或上限，0 表示未選。 */
function readQuantity(raw: string, availableQuantity: number): QuantityCheck {
  if (raw === '') {
    return { quantity: null, error: '請輸入數量，0 表示未選。' };
  }
  const quantity = Number(raw);
  if (!Number.isInteger(quantity) || quantity < 0) {
    return { quantity: null, error: '請輸入 0 或正整數。' };
  }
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

- `raw === ''` 先區分空白與0；原生number欄位給出無法解析的值時可能也是空字串，同樣不允許試算。
- `Number(...)` 轉換欄位值，`Number.isInteger` 與非負檢查決定是否為有效件數，不規定只能十進位數字文字。
- `Number.isSafeInteger` 避免JavaScript把超出安全整數範圍的近似值當成精確數量。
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
            <input #quantityInput type="number" inputmode="numeric" class="quantity-input"
              min="0" [attr.max]="row.product.availableQuantity" step="1" required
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

以下是功能驗收清單；2026-12-20當次已做與未做的驗證見第14節。保留清單供後續試跑，不以清單存在當成全部已驗，也不因這一站另搭永久測試工具鏈。

| 操作 | 預期 |
| --- | --- |
| 開頁／reload | 尚未載入，沒有商品 GET，也沒有試算區 |
| 手動載入正常商品 | 一次 GET，每列 `0`、沒有數量錯誤，小計 `NT$ 0` |
| 白米80選2、雞蛋60選1 | 小計 `NT$ 220`，商品名稱與其他欄位不變 |
| 修改其中一列 | 其他列的輸入保留，沒有新增 GET 或任何 POST |
| 清空欄位或留下未完成數字 | 原生欄位值可能成為空白；出現提示，小計不當作 `0` 或只算其他列 |
| 鍵入字母 | 由瀏覽器阻擋或清理，不保證原文保留，不把清空值算成0 |
| 手動輸入 `-1`、`2.5` | 原生約束與應用均判無效，不截值，沒有有效小計 |
| 輸入 `2.0`、`2e0`、`2e1` | 依數值2／2／20判斷；是安全整數且在本次可用量內即可，不額外拒絕文字拼法 |
| 上下鍵或原生步進 | 以1增減，停在0與本次可用量，小計立即跟著更新，不發HTTP |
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

可以一次閱讀，再針對疑問討論；不必記住全部接線或親手重打一遍。2026-12-20已由AI協助套用這個小範圍；**實作與本機驗證不等於使用者已掌握，也不等於里程碑已收尾。** 使用者試跑文字版後確認本階段合理，接著明確要求改用number並授權提交／推送／PR與CI；當次數字版證據見第15節，不沿用文字版的試跑或34項結果。合併留給使用者，之後再核main與安全退休，現在不擴充下一個功能。

## 13. 2026-12-18教材階段核對，不是功能驗收

2026-12-18，在新的工作區使用 Node24.22.3、npm11.19.1與鎖定的 Angular22.3.0／TypeScript6.0.3：

- `npm --prefix frontend ci --no-fund --no-audit` 正常退出；保留既有 lockfile，沒有新增相依。npm 顯示 `dts-resolver` 棄用與4個原生間接相依的 install-scripts 允許清單提示，未自動批准或升級。
- 未改動的 App 通過 `npm --prefix frontend run build`；這只證明現有商品查詢仍可建置。
- 暫存腳本直接抽取本文件的 TypeScript／HTML／CSS 範例，組入目前 App 的暫存副本，以既有 strict TypeScript／strictTemplates 設定編譯通過，未改寫正式來源。
- 抽取的原文辨識與 signal／computed 程式通過25項暫存檢查，涵蓋有效加總、0、空白、小數、負數、非數字、超量、超大整數、修正後恢復、其他列保留與重查清空。這是程式計算／狀態檢查，不是25項瀏覽器案例。
- 這次五份教材／入口的54個本機文件連結目標存在；App來源、manifest、lockfile與CLI設定保持不變。

暫存檢查沒有加入 repo 的測試工程；沒有啟動後端、操作 DB 或停止使用者程序。**尚未把範例套入真 App，也未驗證它的輸入互動、網路請求次數或桌面／手機排版。** 第11節仍是後續實作驗收清單，不拿本次教材檢查或 legacy CI 取代。

## 14. 2026-12-20：文字版套入與歷史驗證

已依使用者授權套用至現有 `app.ts`／`app.html`／`app.css`，保留 HttpClient、必要商品辨識及手動載入流程。先接「輸入與驗證」，strict production build 通過；再接「computed 小計與重查清空」，再次 build 通過。沒有新增架構層、套件、永久測試設定或 CLI 產物。

- 環境：Node24.22.3、npm11.19.1、Angular22.3.0、TypeScript6.0.3。
- 相依依各自鎖檔執行 `npm --prefix frontend ci --no-fund --no-audit`、`npm --prefix frontend-legacy ci --no-fund --no-audit`；後者只為使用既有 Playwright1.65.2，沒有搬用其他工作區的 node_modules、改 manifest／lockfile或批准 install scripts。安裝保留既有的4項 install-scripts 提示；新版另有 `dts-resolver` 棄用提示。
- 兩次 `npm --prefix frontend run build` 通過 strict TypeScript／strictTemplates。暫存 Node 腳本以隨機 loopback 埠提供**實際 production build**，透過既有 Playwright 驅動隔離 Chromium；API 只在該 browser context 使用合成回應。
- 完整重跑的**34項瀏覽器檢查全通過**：初始零GET、手動一次GET／全0、即時計算220、非法原文保留與整體小計失效、修正立即恢復、其他列保留、超量／零可用量、前導0、安全整數與總額保護、全0仍顯示、等待時清空／停用、HTTP／網路／JSON／必要欄位／重複ID錯誤與恢復、空清單、商品名稱純文字、reload不保存或自動查詢。
- 桌面1280與手機375寬度截圖已檢視，正常小計與就地錯誤可見，所測內容無水平頁面捲動。這不是所有商品長度、裝置或瀏覽器的完整排版驗收。
- 該次共觀察17個API請求，全為明確載入的 `GET /api/products`；編輯數量不發HTTP、沒有POST。沒有未捕捉的頁面例外；預期的失敗分支仍呈現原有失敗提示。
- 首輪在第24項因檢查讀到載入前一幀的成功文字而失敗。將測試改為等待預期文字後，完整34項重跑通過；沒有刪斷言、skip或為通過測試改動應用流程。
- 驗證自有靜態server與隔離browser均已關閉；沒有啟動Spring、操作DB、停止使用者程序或新增永久測試工程。暫存腳本／截圖／報告不提交。

**使用者試跑確認：** 同日已實際操作頁面與查看結果，確認數量／小計作為一個完整階段合理；也觀察到文字欄位可輸入任意文字、沒有數字步進控制。這些內容仍會由既有規則驗證，不是當成有效數量。使用者當時接受先維持文字版，後續明確改選number（見第15節）；沒有將一般試跑確認擴大稱為使用者逐項驗完34項自動檢查，也不當成數字版的人工驗收。

**這段歷史的限制：** 文字版未重驗真後端、Angular CLI proxy、legacy測試或hosted CI；34項不是完整端到端產品驗收，也不涵蓋後續number輸入。當時未提交／推送／PR；後續授權與實際發布證據另列第15節。

## 15. 2026-12-20：改用原生 number 與發布

使用者在試跑文字版後，明確選擇「用定義減少例外」：改成原生 `type="number"`，不再要求完整保留任意非法原文。使用 `min="0"`、動態可用量作max、`step="1"`、`required`與numeric鍵盤提示；不新增自製加減鈕。狀態仍保存欄位 `.value` 以區分空白與0，辨識改以數值檢查非負整數、安全整數與可用量，移除純數字字串正則。`2.0`、`2e0`、`2e1`依數值2／2／20判斷，不額外拒絕原生數字寫法。

本版已獨立重新驗證，**不是沿用第14節的文字版結果**：

- `npm --prefix frontend run build` 通過strict TypeScript／strictTemplates；相依與版本沿用第14節，manifest／lockfile、後端與CI設定不變。
- 暫存腳本驅動真正production build，**34項number版Chromium檢查全通過**：欄位原生約束、上下鍵步進與0／可用量邊界、零可用量、空白與未完成數字、字母阻擋、數值寫法、負數／小數／超量、安全整數與總額保護、即時小計／錯誤修正、其他列保留、全0、重查清空與等待、HTTP／網路／JSON／必要欄位／重複ID失敗與恢復、空清單、商品名純文字及reload不保存。
- 該次17個API請求全是明確載入的 `GET /api/products`；輸入與步進不發HTTP／POST，沒有未捕捉的頁面例外。API僅為隔離browser context的合成替身，本機未重驗Spring／CLI proxy或操作DB。
- 桌面1280與手機375寬度截圖已檢視，原生數字控制、小計與就地錯誤可見；所測內容無水平頁面捲動。這是桌面Chromium在兩種viewport的檢查，不是實體手機鍵盤或跨瀏覽器驗收。
- 首輪第11項預期未完成指數只會出現 `badInput`，但Angular值綁定後欄位被清空，呈現 `valueMissing`。驗收改為確認原生狀態無效、欄位值空白且沒有有效小計，再完整重跑34項通過；保留業務斷言，未改應用流程湊綠燈。
- 自有隨機loopback靜態server與隔離browser均已關閉；暫存腳本／截圖／報告不提交，沒有新增永久測試工具或停止使用者服務。

本輪已獲提交／推送既有分支、建立PR與核對最新head CI的授權；發布結果以 [roadmap目前接續點](../roadmap.md) 記錄的確切提交與PR為準。使用者手動試跑確認的是先前文字版，不能冒稱已人工驗收number版；合併仍由使用者決定，之後再核對main與安全退休，不自動展開下一個功能。

## 官方參考

- [Angular Signals：computed、update、依賴追蹤與相等性](https://angular.dev/guide/signals)
- [Angular Template variables：原生元素參照](https://angular.dev/guide/templates/variables)
- [Angular Event listeners：事件綁定](https://angular.dev/guide/templates/event-listeners)
- [MDN：HTMLInputElement.value 的 string 值](https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/value)
- [MDN：number 輸入、步進與限制](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/number)
- [MDN：inputmode 是鍵盤提示，不強制驗證](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/inputmode)

官方文件用來核對語意；真正 App 的已做範圍以程式與當次驗證為準，不拿文件或 legacy 的通過結果替代新功能驗收。
