# Angular 數量輸入與 computed 小計

這是第三站，從已完成的 [HttpClient 商品查詢](angular-products.md) 接續。這次不重做查詢，也不搬回舊購買流程，只看：**使用者輸入 → signal 保存輸入 → computed 推算 → template 顯示**。

這份教材可一次連續閱讀，不必逐節回覆，也不要求閉卷默寫。理解資料怎麼走之後，可以讓 AI 協助套用與補齊細節。

**2026-12-20：已依使用者要求套入 `frontend/src/app/`，並改用原生數字輸入；這份文件保留實作對照，不再是尚待開工的清單。** 文字版與第一個number版本的歷史驗證見第14～15節；目前改為原生validity驗證，當次結果見第16節。使用者確認本階段切法合理，後續決定優先用輸入定義減少例外並授權提交／推送／PR與CI；合併仍由使用者決定。不把編譯或legacy測試通過當成已學會。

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
2. 白米輸入 `2`：原生驗證通過，保存顯示值 `'2'`、數量 `2`與空錯誤提示，小計為 `160`。
3. 雞蛋輸入 `1`：小計變成 `220`。
4. 把白米欄位清空：原生required判無效，保存空白顯示值與null數量，該列顯示統一提示，有效小計暫不顯示。
5. 白米重新輸入 `2`：錯誤消失，小計回到 `220`。

第 2～5 步都只在瀏覽器內執行，不需要 HTTP，也沒有改庫存。

這裡有兩種不同的資料：

- **來源狀態**：本次商品清單，以及每次輸入事件擷取的欄位資料：顯示值、原生驗證後的數量或null、統一提示。
- **推導結果**：把商品與輸入資料組成畫面列，再計算試算小計。

原生驗證的快照在同一個事件中一次保存，不在signal內保留DOM或ValidityState物件。小計仍由computed推導，不另存一份手動同步。

## 2. 用原生定義接手驗證與數值轉換

**`<input type="number">` 是原生輸入控制的種類，不是TypeScript變數型別。** 這次不只用它提供箭頭，而是把驗證交給已宣告的HTML約束：

- `input.validity.valid`：是否符合 `required`、`min`、`max`、`step`等條件。
- `input.valueAsNumber`：取得數字；空白或無法解析時是 `NaN`，不會像 `Number('')` 一樣把空白當成0。
- `input.value`：只拿來保存畫面顯示值，仍可能是空字串。

因此不用再逐項手寫空白、負數、小數與超量分支。輸入事件擷取原生結果，只補上HTML沒有承諾的JavaScript安全整數保護，再將普通資料存入signal；computed不讀DOM。

這次依使用者決定採**用定義減少例外**：

```html
<input type="number" min="0" max="20" step="1" required>
```

- `type="number"`：讓瀏覽器處理數字編輯。字母可能被阻擋，未完成的負號或指數可能使 `.value` 成為空字串；不再承諾保留每個錯誤原文，也不補做攔鍵或自製解析器。
- `min="0"`／`max="20"`：原生步進與範圍合法性條件；實際max綁定本次商品可用量。
- `step="1"`：步進以1為單位，配合min=0描述整數；`required` 使空白不合法。
- **這些條件不保證阻止非法鍵入，但瀏覽器已會驗證。** 直接讀 `validity.valid` 決定能否試算，不再重寫空白、非負、整數與上限規則；只額外檢查JavaScript安全整數。無效就用統一提示，不偷偷截值。
- 接受數值而非指定文字拼法。瀏覽器接受的 `2.0`、`2e0` 都是2，`2e1` 是20；在可用量內可以合法，不再加上「只能0～9」的額外規則。

目前仍用 `inputmode="numeric"` 提示手機數字鍵盤；它不是驗證規則。原生步進的外觀與鍵盤依瀏覽器／裝置不同，這次不加自製左右「−／＋」按鈕或滑桿。

原先文字版是為了完整保留錯誤原文，並非Angular強制；使用者試跑後選擇數字控制的簡單性，這是同一個小切片內的UI取捨，不需要另加架構層。

## 3. signal 保存什麼，computed 又做什麼？

目前已經有商品來源：

```ts
readonly products = signal<Product[]>([]);
```

接著增加一個按商品ID保存輸入快照的signal；`QuantityInput`的定義見第5節，含畫面值、合法數量或null與統一提示：

```ts
private readonly quantityInputs = signal<Record<number, QuantityInput>>({});
```

這裡只補必要的 TypeScript／JavaScript：

- `Record<number, QuantityInput>` 表示以商品ID為key、普通輸入資料為value的物件型別，不是Java的record，也不是DOM容器。
- 例如商品 `101` 的輸入可讀成 `inputs[101]`；普通物件內的數字屬性 key 實際以字串保存，這裡不依賴它的排列順序。
- 初始 `{}` 沒有任何輸入。讀不到某個ID時，使用 `{ raw: '0', quantity: 0, error: '' }` 作初始資料；合法可用量必為非負，初始0有效，不代表遇到空白也補0。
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
/** 在輸入事件擷取原生驗證結果；只保存普通資料，不保留 DOM 元素。 */
setQuantity(productId: number, input: HTMLInputElement): void {
  const quantity = readQuantity(input);
  this.quantityInputs.update(inputs => ({
    ...inputs,
    [productId]: quantity,
  }));
}
```

它的順序是：

1. 先由 `readQuantity(input)` 取得普通輸入快照；DOM只在這個事件邊界使用。
2. `.update(...)` 取得目前字典，`...inputs` 放進一個**新物件**。
3. `[productId]: quantity` 更新這一列的完整快照；其他列保留。
4. 回傳新物件，成為signal新值，小計會由computed重新推導。

`inputs => (...)` 是 arrow function；括號讓 `{ ... }` 被當成要回傳的物件，不是函式本體。這個 callback 是同步計算新值，不是訂閱。

不要只寫 `this.quantityInputs()[productId] = raw`。那會直接修改原物件，沒有透過 signal 告知變更；即使之後把同一個物件 `.set()` 回去，預設的 `Object.is` 比較也可能把它視為未變。這裡明確回傳新物件即可，不需 deep clone 或新增狀態庫。

## 5. 第二步：讀取原生驗證結果

以下介面與函式放在 **`App` class外**；它只在輸入事件執行一次，不是computed內的DOM查詢：

```ts
interface QuantityInput {
  readonly raw: string;
  readonly quantity: number | null;
  readonly error: string;
}

/** 讀取原生約束驗證與數值，只補上 JavaScript 的安全整數保護。 */
function readQuantity(input: HTMLInputElement): QuantityInput {
  const quantity = input.valueAsNumber;
  const valid = input.validity.valid && Number.isSafeInteger(quantity);
  return {
    raw: input.value,
    quantity: valid ? quantity : null,
    error: valid ? '' : '請輸入可用量範圍內的有效整數，0 表示未選。',
  };
}
```

欄位的 `required/min/max/step` 是規則來源，`validity.valid` 是瀏覽器執行這些規則後的結果；不是只讓HTML裝飾，再在TypeScript重寫一份。`valueAsNumber`不靠手寫parse；空白或未完成數字不會當成0。只保留 `Number.isSafeInteger`，因為HTML沒有承諾JavaScript能精確表示任意整數。

輸出是普通字串／數字／null；沒有保存input或可變的ValidityState。統一錯誤提示刻意取代逐項分支；`null`表示不能試算，合法0仍保留。

這裡依賴本頁欄位確實宣告了第8節的約束；不是任意輸入來源共用的領域驗證器。商品可用量只在明確重新載入時更新，而重載會清空輸入，因此不用增加背景約束同步。這些前端結果不是安全邊界或保留庫存，未來若送單，後端仍須驗證。

## 6. 第三步：computed 組出畫面需要的列

把以下欄位放在 `App` 中、`quantityInputs` 宣告之後：

```ts
readonly rows = computed(() => {
  const products = this.products();
  const inputs = this.quantityInputs();
  return products.map(product => ({
    product,
    ...(inputs[product.productId] ?? { raw: '0', quantity: 0, error: '' }),
  }));
});
```

- `.map(...)` 把每個商品轉成一筆供畫面使用的資料，回傳新陣列；沒有過濾掉錯誤商品。
- 每筆同時有 `product`、顯示值 `raw`、已擷取的 `quantity` 與 `error`；這裡只組合普通資料，不再解析或驗證DOM。
- `??`只在找不到該ID資料時提供合法0的初始快照，已有的空白／無效快照不會被覆蓋。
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
              (input)="setQuantity(row.product.productId, quantityInput)"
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
| `(input)="setQuantity(..., quantityInput)"` | 把原生元素交給事件方法，立即讀validity／valueAsNumber並只保存普通資料，方向是事件 → 狀態 |

Angular仍替你管理事件listener；不是省略事件。這裡用template參照取得有型別的 `HTMLInputElement`，在事件邊界讀原生驗證，不必用 `$event.target` 型別斷言或any，也不在computed中抓DOM。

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

1. `app.ts`：第一行增加 `computed`；App內增加 `quantityInputs`、`rows`、`subtotal`與 `setQuantity`；class外增加 `QuantityInput`／`readQuantity`，由事件擷取原生驗證；查詢開始清空輸入快照。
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

**使用者把白米改為 `2` → input事件讀原生validity／valueAsNumber → 方法保存普通輸入快照 → computed組合列並得到新小計 → template顯示。**

- HTML約束交給瀏覽器驗證；事件只擷取結果，不在TypeScript重複定義相同規則，也不重算／同步總額。
- 衍生計算不讀DOM、不發HTTP、不更新別的signal，也不修改商品資料。
- `0` 是合法未選；`null` 表示目前沒有可用的計算結果，兩者不能混用。
- 看到畫面試算不等於送出購買要求，更不代表庫存已保留。

可以一次閱讀，再針對疑問討論；不必記住全部接線或親手重打一遍。2026-12-20已由AI協助套用這個小範圍；**實作與本機驗證不等於使用者已掌握，也不等於里程碑已收尾。** 使用者試跑文字版後確認本階段合理，接著明確要求改用number並授權提交／推送／PR與CI；目前原生驗證簡化版的證據見第16節，不沿用先前版本的試跑或檢查結果。合併留給使用者，之後再核main與安全退休，現在不擴充下一個功能。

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

以下是第一個number版本的歷史證據；當時仍有手寫驗證分支，之後依使用者澄清簡化為第16節的原生validity版本。

使用者在試跑文字版後，明確選擇「用定義減少例外」：改成原生 `type="number"`，不再要求完整保留任意非法原文。使用 `min="0"`、動態可用量作max、`step="1"`、`required`與numeric鍵盤提示；不新增自製加減鈕。狀態仍保存欄位 `.value` 以區分空白與0，辨識改以數值檢查非負整數、安全整數與可用量，移除純數字字串正則。`2.0`、`2e0`、`2e1`依數值2／2／20判斷，不額外拒絕原生數字寫法。

本版已獨立重新驗證，**不是沿用第14節的文字版結果**：

- `npm --prefix frontend run build` 通過strict TypeScript／strictTemplates；相依與版本沿用第14節，manifest／lockfile、後端與CI設定不變。
- 暫存腳本驅動真正production build，**34項number版Chromium檢查全通過**：欄位原生約束、上下鍵步進與0／可用量邊界、零可用量、空白與未完成數字、字母阻擋、數值寫法、負數／小數／超量、安全整數與總額保護、即時小計／錯誤修正、其他列保留、全0、重查清空與等待、HTTP／網路／JSON／必要欄位／重複ID失敗與恢復、空清單、商品名純文字及reload不保存。
- 該次17個API請求全是明確載入的 `GET /api/products`；輸入與步進不發HTTP／POST，沒有未捕捉的頁面例外。API僅為隔離browser context的合成替身，本機未重驗Spring／CLI proxy或操作DB。
- 桌面1280與手機375寬度截圖已檢視，原生數字控制、小計與就地錯誤可見；所測內容無水平頁面捲動。這是桌面Chromium在兩種viewport的檢查，不是實體手機鍵盤或跨瀏覽器驗收。
- 首輪第11項預期未完成指數只會出現 `badInput`，但Angular值綁定後欄位被清空，呈現 `valueMissing`。驗收改為確認原生狀態無效、欄位值空白且沒有有效小計，再完整重跑34項通過；保留業務斷言，未改應用流程湊綠燈。
- 自有隨機loopback靜態server與隔離browser均已關閉；暫存腳本／截圖／報告不提交，沒有新增永久測試工具或停止使用者服務。

本輪已獲提交／推送既有分支、建立PR與核對最新head CI的授權；發布結果以 [roadmap目前接續點](../roadmap.md) 記錄的確切提交與PR為準。使用者手動試跑確認的是先前文字版，不能冒稱已人工驗收number版；合併仍由使用者決定，之後再核對main與安全退休，不自動展開下一個功能。

## 16. 2026-12-20：讓原生約束真正接手驗證

使用者澄清「用定義減少判斷」是要刪除重複驗證，不是只換number控制。這次 `readQuantity(input)` 只讀 `valueAsNumber` 與 `validity.valid`，補安全整數保護，統一回傳錯誤提示；移除空白、非負、整數、上限的手寫分支，沒有把它們搬到別處。

事件方法將 `{ raw, quantity, error }` 的普通快照存進signal，不保存DOM或ValidityState；`rows`只合併商品與快照，`subtotal`維持computed。不再宣稱合法性是從文字signal重新驗出的結果；只有本頁的事件邊界讀瀏覽器驗證。

- 本次 `npm --prefix frontend run build` 通過strict TypeScript／strictTemplates；沒有新增Forms、service、相依或工具鏈。
- 真正production畫面獨立通過**37項隔離Chromium檢查**。除先前的數量、原生步進、小計、錯誤修正、重查／HTTP失敗／reload流程外，另在測試頁暫改 `min`、`max`、`step`，確認有效性確實跟HTML約束變動，恢復屬性並觸發輸入後也能恢復試算；不是靠重複手寫條件通過。
- 該次17個API請求全是明確商品GET，輸入不發HTTP／POST，無未捕捉頁面例外。API僅是隔離browser context的合成替身；未在本機重驗Spring／CLI proxy、DB或實體手機。
- 桌面1280／375寬度截圖已檢視，統一提示可見且無水平頁面捲動；自有server與browser已關閉。暫存腳本／報告不提交。

依使用者授權推送更新同一個PR #10；確切最新head與CI以PR的Evidence／checks為準，前次 `e70e58a` 的綠燈不是本次簡化的證據。合併仍由使用者操作，之後接main核驗與安全退休。

## 17. 2026-12-21：本階段合併與接續

使用者已合併 [PR #10](https://github.com/junechen7414/pxgo-clone/pull/10)，merge commit為 `8b0b6e7a4e54c04e68e595bfce96a1b5f86336ee`，完整包含最終原生驗證head `68ced04`，合併當時tree一致。合併後main Frontend CI `50704621875`成功，下載報告核對legacy161／Chromium3項零失敗、錯誤或略過，新舊strict build、真HTTP與E2E gates均成功；這些legacy案例不是新版37項行為檢查。沒有後端對應路徑變更，Backend CI不適用，未另跑後端33項。

本機main已fast-forward，舊數量工作區清理的尚未完成項目以 [roadmap](../roadmap.md) 為準，不把合併等同工作區已退休。下一站另讀 [父子元件](angular-components.md)，使用新的 `angular-component-learning`工作區；本輪只交教材，不要重做數量驗證或自行恢復購買功能。

## 官方參考

- [Angular Signals：computed、update、依賴追蹤與相等性](https://angular.dev/guide/signals)
- [Angular Template variables：原生元素參照](https://angular.dev/guide/templates/variables)
- [Angular Event listeners：事件綁定](https://angular.dev/guide/templates/event-listeners)
- [MDN：HTMLInputElement.value 的 string 值](https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/value)
- [MDN：number 輸入、步進與限制](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/number)
- [MDN：原生 ValidityState](https://developer.mozilla.org/en-US/docs/Web/API/ValidityState)
- [MDN：valueAsNumber](https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/valueAsNumber)
- [MDN：inputmode 是鍵盤提示，不強制驗證](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/inputmode)

官方文件用來核對語意；真正 App 的已做範圍以程式與當次驗證為準，不拿文件或 legacy 的通過結果替代新功能驗收。
