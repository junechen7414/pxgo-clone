# Angular 父子元件：資料向下，事件向上

這是第四站，從已合併的 [數量輸入與 computed 小計](angular-quantity-subtotal.md) 接續。**這次不增加畫面功能，先學會一個元件的責任怎麼交給另一個元件，而不複製狀態。**

2026-12-21，本輪先交完整教材與可編譯接線骨架／目標範例，供一次自行閱讀；閱讀後由使用者要求，已在同日把子元件套入正式 `frontend/src/app/`（見[第 11 節](#11-2026-12-21套入正式-app)）。不逐語法解鎖，也不一次拆成整套前端架構。

## 1. 為什麼下一步是這個，不是確認頁？

目前 App 已經會手動讀商品、讓每列選數量、用原生約束驗證並試算。繼續加一個欄位，主要是在重複既有狀態流程；先做確認頁，則會引入「確認的是快照還是即時數值」「修改後確認是否失效」等新政策。

這一站選一個已存在的 module：**數量欄位**。它已經包含 label、原生輸入、就地錯誤、ARIA 與輸入事件，能形成清楚的 Interface。

- **Module** 是有 Interface 與 Implementation 的一段程式；Angular component 是本次實現它的工具。
- **Interface** 不只是 TypeScript 的 `interface`，也包含父層要提供哪些值、收到什麼事件、狀態由誰保存、重查如何重設。
- **Seam** 放在「欄位互動」與「整頁商品／小計」之間；不是每個 HTML tag 都要拆一份檔案。

**現在只用一個 App 並沒有錯。** 若只是要交付這個小畫面，未必值得多拆元件；本次抽取的明確目的，是用既有完整行為練習父子協作。不能以「檔案變短」「以後可能重用」當作必然改善，也不先建立通用表單框架。

## 2. 先看責任分工

| App 保持持有 | QuantityField 接手 |
| --- | --- |
| 商品 GET、loading／message | 商品數量的 label／input／錯誤呈現 |
| 按商品 ID 索引的輸入快照 signal | 原生 required／min／max／step 宣告 |
| rows／subtotal computed | 在原生 input 事件讀 validity／valueAsNumber |
| 表格、`@for` 與商品 ID tracking | 發出普通 `{ raw, quantity, error }` 資料 |
| 重查清空、reload 不保存 | 欄位局部樣式、ARIA 關聯 |

子元件**不持有另一份可寫數量 signal**，也不知道 HttpClient、單價、小計或整份商品清單。父層傳目前值下來，子層回報新輸入，父層決定是否保存。

文字執行順序如下；它不是 HTTP 或背景執行緒：

```text
App 的 rows
  → 將某列的名稱、上限、目前輸入交給 QuantityField
    → 使用者編輯原生 number input
      → 子元件讀原生驗證，emit 普通資料
        → App 以目前商品 ID 更新 signal
          → computed 得到新 rows／subtotal
            → 父層再把該列目前值傳回子層
```

這個往返不會自己無限觸發：**把新值顯示到 input，不會自動再觸發一次使用者 input 事件。**

## 3. `input()` 與 `output()` 到底多了什麼？

### 3.1 資料向下：`input.required<T>()`

```ts
readonly productName = input.required<string>();
```

這是 Angular 的輸入宣告；父層在自己的 template 提供值。子層用 `productName()` 讀取目前值，不能對這個 InputSignal 呼叫 `.set()`。

它不是本頁的 HTML `<input>`，也不是原生 `(input)` 事件，三者名字相似但工作不同。

`required` 的意思是：使用子元件時必須綁定這個輸入，缺少時 strict template build 會報錯；**不是 HTTP／不可信資料的執行期驗證**。InputSignal 唯讀也不表示物件自動 deep freeze；因此輸入快照的欄位使用 `readonly`，實作也不修改父層傳入的物件。

### 3.2 事件向上：`output<T>()`

```ts
readonly quantityChange = output<QuantityInput>();
```

子層透過 `quantityChange.emit(next)` 發出新資料，父層在子元件 tag 上綁定處理方法。這不是 Promise、HttpClient Observable 或 signal `.set()`；Angular 自訂 output 也**不會像某些 DOM 事件一樣向上冒泡**。

父層的 `$event` 就是 emit 的 `QuantityInput`，不是原生 Event。這次不把 `HTMLInputElement` 穿過元件 Interface，也不讓子層直接操作父層 signal。

### 3.3 兩個不同的 imports

- TypeScript `import { QuantityField } from './quantity-field'`：讓檔案能引用 class。
- `@Component({ imports: [QuantityField] })`：讓父層 template 能使用該 standalone Angular 元件。

Angular22 的 component 預設 standalone；這裡不另建 NgModule。建立檔案不代表元件已連到畫面，template tag 與 imports 都要接上。

## 4. 增量一：先有未接線的骨架

這一段是**未來開始實作時的第一個 checkpoint**，不是目前正式來源已經存在。可先新增 `frontend/src/app/quantity-field.ts`，只表達 Interface：

```ts
import { Component, input, output } from '@angular/core';

export interface QuantityInput {
  readonly raw: string;
  readonly quantity: number | null;
  readonly error: string;
}

@Component({
  selector: 'app-quantity-field',
  template: '<p>{{ productName() }}數量欄位接線中</p>',
})
export class QuantityField {
  readonly productId = input.required<number>();
  readonly productName = input.required<string>();
  readonly availableQuantity = input.required<number>();
  readonly value = input.required<QuantityInput>();
  readonly quantityChange = output<QuantityInput>();
}
```

此時**不要取代正式 App 的數量欄位**，先 build；正式應用仍維持第三站行為。這個骨架可編譯，卻不會驗證、編輯或 emit，不能說功能已搬好。沒有必要為湊完整架構再加空 service、Repository 或更多骨架。

接著一次搬完「數量欄位」這個完整行為，才接線並驗收；不先留下半能操作的正式 UI。

## 5. 增量二：子元件的完整 Implementation

以下三份檔案是骨架完成後的**目標範例**，不是要額外建第三套驗證。原生驗證函式移入這裡後，從 App 移除原副本。

### `quantity-field.ts`

```ts
import { Component, input, output } from '@angular/core';

/** App 保存的普通輸入快照；不含 DOM，null 表示目前不可試算。 */
export interface QuantityInput {
  readonly raw: string;
  readonly quantity: number | null;
  readonly error: string;
}

/** 只負責單列數量互動；父層持有目前值，子層僅回報輸入。 */
@Component({
  selector: 'app-quantity-field',
  templateUrl: './quantity-field.html',
  styleUrl: './quantity-field.css',
})
export class QuantityField {
  readonly productId = input.required<number>();
  readonly productName = input.required<string>();
  readonly availableQuantity = input.required<number>();
  readonly value = input.required<QuantityInput>();
  readonly quantityChange = output<QuantityInput>();

  /** 只在原生輸入事件擷取結果並發出；不存第二份狀態或傳出 DOM。 */
  onInput(element: HTMLInputElement): void {
    this.quantityChange.emit(readQuantity(element));
  }
}

/** 原生約束是驗證來源，只額外補上 JavaScript 的安全整數保護。 */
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

這裡四個輸入各自有現在的用途：名稱是 label、ID 是錯誤元素的唯一關聯、可用量是 max、value 是父層的目前快照。不是要接收整份 Product 或注入整個 App；若日後 Interface 越長而只是轉傳，應重新評估這個 module 是否值得存在，不繼續加層。

### `quantity-field.html`

```html
<label>
  {{ productName() }}數量
  <input #quantityInput type="number" inputmode="numeric" class="quantity-input"
    min="0" [attr.max]="availableQuantity()" step="1" required
    [value]="value().raw"
    (input)="onInput(quantityInput)"
    [attr.aria-invalid]="value().error ? 'true' : null"
    [attr.aria-describedby]="value().error ? 'quantity-error-' + productId() : null">
</label>
@if (value().error) {
<p class="quantity-error" [id]="'quantity-error-' + productId()">{{ value().error }}</p>
}
```

約束與上一站相同，不又恢復手寫 required／min／max／step 分支。`input()` 是單向讀取值，不等於 `[(ngModel)]` 或可寫的 `model()`；這一站不需要 Forms 或雙向綁定。

### `quantity-field.css`

```css
:host {
  display: block;
}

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

Angular 預設會把元件樣式限制在自己的 template。不能只是搬走 HTML，卻把 `.quantity-input`／`.quantity-error` 留在父層後期待它們自動套到子層；這兩條規則一起搬，App 的 main／button 樣式留在 App。

`app-quantity-field` 是新增的 host 元素，放在既有 `<td>` 內，沒有把 `<tr>`／`<td>` 的原生表格結構塞進自訂 tag。`display: block` 是本欄位的排版選擇，不代表 Angular 的 host 天生都是 block；抽取後仍須看桌面／手機與焦點，不能只憑編譯判定無差異。

## 6. 父層接線：App 不交出商品與小計

### 6.1 App 的 import 與 template imports

在 `app.ts` 加：

```ts
import { QuantityField, type QuantityInput } from './quantity-field';
```

並在現有 `@Component` metadata 加：

```ts
imports: [QuantityField],
```

這行是加進現有物件，不是用一個只有 imports 的物件蓋掉 selector／templateUrl／styleUrl。

### 6.2 父層方法只保存事件 payload

```ts
/** 保存子元件回報的普通輸入快照；小計仍由 computed 推導。 */
setQuantity(productId: number, quantity: QuantityInput): void {
  this.quantityInputs.update(inputs => ({
    ...inputs,
    [productId]: quantity,
  }));
}
```

App 原本的 `QuantityInput` 宣告與 `readQuantity` 移除，改用子元件檔匯出的同一個資料型別；先不為三個欄位建立 models 資料夾。沒有為縮短方法把同一份驗證複製到父子兩邊。

`products`、`quantityInputs`、`rows`、`subtotal`、`loadProducts`、`Product`與網路辨識保持原有責任。仍由父層以商品ID保存，子層不知道自己是整個購買流程的哪一列。

### 6.3 只換原來數量格 `<td>` 內的內容

```html
<td>
  <app-quantity-field
    [productId]="row.product.productId"
    [productName]="row.product.name"
    [availableQuantity]="row.product.availableQuantity"
    [value]="row"
    (quantityChange)="setQuantity(row.product.productId, $event)">
  </app-quantity-field>
</td>
```

- `[value]="row"`：row已有raw／quantity／error三欄，可以作為QuantityInput傳入；子層的型別與實作只使用這三欄，不依賴row額外帶的product。這是TypeScript結構相容，不是把物件轉型或複製。
- `(quantityChange)`：Angular output，`$event`是普通QuantityInput。
- 子層的 `(input)`：原生瀏覽器事件，只有子層在這裡接觸HTMLInputElement。

`@for (row of rows(); track row.product.productId)` 留在原處。輸入改變時row物件可能重建，但相同ID應保留同一列的元件／input實例，避免每打一個字就失焦；不能因抽取把tracking改成陣列位置或物件身分。

## 7. 用一個動作檢查是否理解

假設白米輸入2：

1. QuantityField 的原生number欄位發出input事件。
2. `readQuantity`讀本欄位的原生validity與valueAsNumber，得到普通快照。
3. `quantityChange.emit(...)`將快照交給父層。
4. App的 `setQuantity(101, $event)`更新唯一的輸入signal。
5. subtotal computed得到160；新的row再透過 `[value]`提供給同一個QuantityField。

清空時走相同路徑，但quantity是null、小計暫無效；改回合法值便恢復。**不是子層先改自己的數量、父層又存一份，再用effect互相同步。**

重查時App清除商品與輸入，子元件隨列移除；新資料每列用初始0重建。資料與重置都沒有交給子元件，所以不需為此新增reset input、reset方法或生命週期鉤子。

## 8. 驗收看不變的行為，不只看多了幾份檔案

開始接線時依序：未接線骨架build → 完整搬移／接線build → 真畫面回歸。第一個checkpoint不可冒充整站完成。

| 核對 | 本次必須維持 |
| --- | --- |
| 開頁／reload | 零自動GET、沒有表格或小計、不保存 |
| 手動載入 | 一次商品GET、每列0、小計NT$ 0 |
| 原生約束 | required、min=0、該列max、step=1均作用；原生驗證結果是規則來源 |
| 輸入與步進 | 即時小計，其他列不變；重算後仍保留同一個input實例與焦點 |
| 無效與修正 | null使整體小計失效；統一文字／ARIA關聯正確，改正立即恢復 |
| 數值保護 | 安全整數與總額精確性保留；全0不是無效 |
| 重查／失敗／空清單 | 等待時清空並停用；不顯示上次小計，新清單從0開始 |
| 網路 | 編輯與子元件output不新增GET或任何POST |
| 排版 | 樣式搬到子層後，桌面／手機寬度、label與錯誤皆可讀 |
| 架構 | 父層仍持有狀態；子層不發HTTP、不保存DOM、不用effect同步兩份狀態 |

這裡列的是**未來正式抽取的驗收條件**。新版目前沒有永久test target；當次可沿用既有方式做隔離暫存檢查，不因這一站新增測試框架。既有legacy161／Chromium3是舊應用的CI保護，不能當成新子元件已驗證。

## 9. 範圍與環境

這輪在新的 `.claude/worktrees/angular-component-learning/`，基準為PR #10合併提交 `8b0b6e7`，不是已解除Git登記、只殘留空目錄的舊數量worktree。不搬秘密或舊node_modules；要啟動／建置沿用 [frontend README](../../frontend/README.md)，若4200／8081仍有服務先確認其工作區，不再開第二份或強殺。

第 1～10 節撰寫時只有範例，沒有改正式App、manifest／lockfile、CLI／CI或後端；子元件之後才套入，範圍見第 11 節。不是自動新增確認頁、POST、購物車、門市、儲存／恢復、路由、service／Flow、effect、通用表單或UI kit。

**不是每個元件都需要這四個inputs，也不是每次抽取都值得。** 這次能說清楚唯一狀態、普通資料的Interface與原生事件的位置，就已達到新學習目標，不必背全部寫法。

## 10. 教材檢查與正式實作的區別

2026-12-21，本輪在新工作區使用Node24.22.3、npm11.19.1、鎖定的Angular22.3.0／TypeScript6.0.3：

- 依各自lockfile安裝frontend與legacy相依，後者只使用既有Playwright1.65.2。沒有改manifest／lockfile、批准install scripts或複製舊node_modules；保留既有dts-resolver棄用與4項install-scripts提示。
- 正式App未改動，`npm --prefix frontend run build`通過。這只驗目前一個App的基準，不冒稱已正式抽出子元件。
- 暫存腳本直接抽取本文件的骨架、完整子元件TS／HTML／CSS，以及父層接線片段；骨架與完整目標分別用既有strict TypeScript／strictTemplates設定編譯通過。
- 將抽取出的完整目標以暫存Angular編譯輸出＋esbuild打包後，在隨機loopback靜態server與隔離Chromium執行，**38項瀏覽器檢查通過**：原生約束／步進、錯誤修正、小計、重查／失敗／空清單／reload等，並特別核對父子資料回傳後同一input實例與鍵盤焦點仍保留。桌面1280／375寬度截圖已檢視，所測內容無水平頁面捲動。
- 該次17個API請求全為明確商品GET，編輯與output不發HTTP／POST，無未捕捉頁面例外；API僅為該browser context內的合成替身。自有server與browser已關閉，沒有啟動Spring、操作DB或停止使用者服務。
- 抽取工具初版遇到Windows換行與暫存目錄的Angular HTTP次入口解析問題，修正暫存工具的換行正規化與解析對應後重新完整編譯／檢查；沒有為此改正式專案設定、刪斷言或略過案例。

**限制：** 38項是從教材抽取的暫存目標原型，不是正式App子元件的production build／正式抽取驗收，也不是hosted CI、真後端／proxy、實體手機或多瀏覽器證據。暫存腳本、截圖與報告不加入repo；正式實作時仍需對實際檔案重新驗證。完整目標範例與接線骨架都不等於已上線或使用者已掌握。

## 11. 2026-12-21套入正式 App

使用者讀完教材後明確要求實作，已把完整目標套入正式 `frontend/src/app/`：

- 新增 `quantity-field.ts`／`.html`／`.css`，內容即第 5 節目標範例。
- `app.ts` 加 `imports: [QuantityField]`，`setQuantity` 改收 `QuantityInput`，移除 App 內的 `QuantityInput` 與 `readQuantity`。
- `app.html` 數量格 `<td>` 改用 `<app-quantity-field>` 並綁定 `(quantityChange)`；`app.css` 移除已搬走的兩條樣式。
- 沒有改 manifest／lockfile、CLI／CI、後端，也沒有新增 service、effect、Forms 或測試工具。

**驗證範圍：** `npm --prefix frontend run build` 通過，沒有新警告；使用者手動操作確認行為與抽取前一致。這**不是**新的自動化瀏覽器回歸（第 10 節的 38 項屬於暫存原型），也不是 hosted CI、真後端／proxy 或實體手機證據。

## 12. 第4站已完成，接續第5站

本階段實作提交 `f3f8a0e5abf081adb069068de7d5ef168ba32b23` 已隨 [PR #11](https://github.com/junechen7414/pxgo-clone/pull/11) 合併為 `fe8a2e78d82d030fa09a5aa853a11861772efd1f`。使用者確認第4站與工作區清理完成；2026-12-22核對main已有QuantityField與App接線，Git亦無原第4站worktree登記。第1～10節是原先教材準備流程，第11節才是正式實作紀錄，不再要求重做骨架。

下一站讀 [商品查詢service與DI](angular-products-service.md)，改學HTTP資料取得的Interface，而非繼續切更多UI元件。第5站使用新工作區、先交教材，正式App尚未改用service，不自動增加確認頁或送單。

## 官方參考

- [Angular：signal inputs與required inputs](https://angular.dev/guide/components/inputs)
- [Angular：output與事件payload](https://angular.dev/guide/components/outputs)
- [Angular：在template使用元件](https://angular.dev/guide/components/using)
- [Angular：元件樣式範圍](https://angular.dev/guide/components/styling)
- [Angular：for與tracking](https://angular.dev/guide/templates/control-flow)
