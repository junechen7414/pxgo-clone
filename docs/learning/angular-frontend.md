# 讀懂本專案的 Angular 前端

[Plain JavaScript 商品查詢](plain-javascript-products.md)第一站已完成；第二站的入口是 [Angular 最小商品查詢起步教材](angular-products.md)。不必先理解本文件才能開始。本文件保留為既有購買／門市 Angular 的閱讀參考，不是新版必須沿用的設計，也不取代空白專案的起步說明。

這是可以自行連續閱讀的教材，固定維護於 `docs/learning/angular-frontend.md`，與程式一起版控；不是 HTTP 規格或新增功能計畫。閱讀不必逐節回覆，也不要求先回答架構問題。

內容對照功能提交 `0aadfc5`，已合併至 `0403ddd`；2026-12-11 修訂第 6～8 節的概念順序。2026-12-14 舊程式已移至 **`frontend-legacy/`**，以下檔案連結與路徑已對應新位置，內容仍是舊版閱讀參考。所有路徑相對於 **repository 根目錄**，不依賴特定電腦或 worktree。行號只是輔助，查找以檔名、類別及方法名為準。

本教材從畫面與資料的連接開始，不假設已懂 Angular。如果你已知道 Java 物件、Spring DI／Bean，以及 HttpClient Observable「訂閱才送出、每次訂閱獨立送出」的行為，第 6～8 節會直接接上這些理解，而不是重新背名詞。

---

## 0. 專案現在有哪些說明？它們適合做什麼？

| 文件／段落 | 用途 | 閱讀方式 |
| --- | --- | --- |
| [frontend README](../../frontend-legacy/README.md) 的「架構與閱讀順序」 | 查檔案工作與程式分工 | 當地圖，不當課程 |
| 同文件的「DI 與訂閱的責任」 | 查專案規則 | 讀完本教材第 6～8 節後回查 |
| 同文件的「第一次啟動」 | 啟動前後端 | 操作手冊，不解釋每行程式 |
| 同文件的測試名詞與測試地圖 | 區分真實元件與替身 | 理解一條流程後再讀 |
| [Angular 驗證紀錄](../angular-verification.md) | 每輪做過哪些驗證 | 歷史證據，不用背測試數 |
| [待揀驗證紀錄](../store-picking-verification.md) | 唯讀切片的範圍與證據 | 同上，不是 Angular 入門書 |

最重要的區別：**架構地圖告訴你東西在哪裡；教材需要解釋那些東西是什麼，以及它們如何運作。** 目前repo文件偏向前者。

### 依你已理解的地方選入口

- 第 1～4 節：畫面、元件、signal 與 template 的基本接法。
- 第 5 節：物件實例，以及隱藏／銷毀／reload 的差別。
- **第 6 節：從 Spring Bean 接到 Angular。** 先釐清「同一個服務物件」與「一次方法呼叫」不同，再比較 provider 範圍。
- **第 7 節：從已理解的 HTTP 訂閱，接到回應與畫面。** 先不管首次開頁的 effect，從明確按刷新開始看時序，再理解 computed。
- **第 8 節：最後才補首次開頁與重新切入。** input 傳什麼、effect 為何觸發刷新、untracked 排除哪些額外依賴。
- 第 9～11 節：表單、購買原意圖與測試；第 12 節與自我檢查可用來回顧。

可以一次讀，也可以停在任何一節；沒有「讀完回覆才解鎖下一段」的安排。這是帶著例子讀程式，不是要求現在就熟悉所有 Angular 或交易細節。

---

## 1. 先分清楚：畫面、程式、後端不是同一個東西

網頁中有三種常見材料：

- **HTML**：畫面有哪些內容，例如標題、按鈕、輸入框。
- **CSS**：內容如何呈現，例如顏色、間距、手機排版。
- **JavaScript**：使用者點擊後要做什麼、收到資料後如何改變畫面。

本專案主要用 **TypeScript** 寫行為。你可以先把它理解成「增加型別檢查的JavaScript」；Angular建置工具會處理成瀏覽器可執行的JavaScript。不是瀏覽器直接執行Java類別或原始Angular template。

**Angular** 在這裡幫忙連接：程式裡的資料、HTML的顯示、以及使用者的操作。你不需要每次自己搜尋畫面上的某個文字節點，再手動把文字換掉。

後端Spring Boot則是另一個程式。前端透過HTTP傳送請求、取得回應；它不能直接讀取Java的變數或H2資料表。

### 「狀態」不是特殊術語

狀態就是「程式目前記住的情況」。例如：

- 現在顯示買方還是門市畫面。
- 使用者勾選了哪些商品。
- 正在讀資料、讀取成功，還是讀取失敗。

有些狀態只存在瀏覽器記憶體；有些另存到瀏覽器儲存；購買紀錄則由後端資料庫保存。這三者的壽命不同。

---

## 2. Component是什麼？從最小的App開始

**Component（元件）**可以先理解成「Angular管理的一塊畫面，以及控制這塊畫面的程式」。它可以很小，也可以是一整頁。

本專案的根元件叫 `App`，分成：

- `frontend-legacy/src/app/app.ts`：資料和操作方法。
- `frontend-legacy/src/app/app.html`：如何顯示、有哪些按鈕。
- `frontend-legacy/src/app/app.css`：外觀。

「根」的意思是其他畫面由它往下組合，不是作業系統root權限。

程式開啟的關係是：`frontend-legacy/src/main.ts`呼叫`bootstrapApplication(App, appConfig)`啟動Angular；`frontend-legacy/src/index.html`中的`<app-root>`則對應`App`的`selector: 'app-root'`。這不是資料庫紀錄，也不是後端controller。

`@Component({...})`是提供給Angular的設定，例如：這塊畫面的名稱、HTML/CSS檔在哪裡、會用到哪些其他元件。現在不用背完整設定。

---

## 3. Signal是什麼？它是「Angular能追蹤讀取與變動的值」

先看縮小的教學例子，這不是新增到專案的檔案：

```ts
const count = signal(0);

count();                      // 讀目前的值：0
count.set(3);                 // 改成3
count.update(old => old + 1);  // 根據舊值改成新值：4
```

- `signal(0)`建立一個保存數值的東西，初始值是0。
- `count()`讀取目前數值；不是把數值設為空。
- `.set(...)`換成指定的新值。
- `.update(...)`用舊值算新值；`old => old + 1`是一個小函式，意思是「拿到old，回傳old加1」。

它不只存值：當Angular在template等可追蹤的位置讀取這個signal，就能記住畫面依賴它；值改變時，Angular會安排更新相關顯示。

**但signal不會幫你發HTTP、寫資料庫、保存到磁碟，也不會自動知道後端資料變了。** 必須有程式把新資料放進signal，畫面才有新的值可讀。

### 對照本專案

`frontend-legacy/src/app/app.ts:14`：

```ts
readonly view = signal<'buyer' | 'store'>('buyer');
```

逐段讀：

| 寫法                     | 意思                                                                            |
| ------------------------ | ------------------------------------------------------------------------------- |
| `view`                 | 這個值的名字，記住目前顯示哪個畫面                                              |
| `'buyer'`、`'store'` | 兩個文字值：買方、門市                                                          |
| `<'buyer' \| 'store'>`  | TypeScript限制這個signal只能放這兩種值，不是任意文字                            |
| `('buyer')`            | 初始值為買方                                                                    |
| `readonly`             | 不能把`view`本身重新指向另一個signal；不代表不能用`view.set(...)`改裡面的值 |

`App`的方法：

```ts
showBuyer(): void { this.view.set('buyer'); }
```

- 方法就是物件能執行的一段操作。
- `this.view`是「這個App物件的view」。
- `: void`表示方法沒有回傳值，不表示它沒做事。

這一行只換目前顯示哪個畫面，不會登入、送單或改庫存。

---

## 4. 點擊怎麼連到畫面？讀懂三種template寫法

`frontend-legacy/src/app/app.html`有：

```html
<button (click)="showStore()">門市待揀</button>

<div [hidden]="view() !== 'buyer'">
  <app-purchase-page />
</div>
```

### `(click)="showStore()"`：事件

使用者點按鈕時，Angular呼叫目前元件的`showStore()`方法。不是HTML文字本身有業務邏輯。

### `[hidden]="..."`：把程式的值接到畫面屬性

`view() !== 'buyer'`意思是「現在顯示的不是買方嗎？」

- 是：結果為`true`，這個包住購買頁的`div`隱藏。
- 否：結果為`false`，不隱藏。

方括號表示Angular要計算右邊的式子，不是把整串`view() !== 'buyer'`當成一般文字。

### `{{ ... }}`：把值顯示成文字

門市template中的：

```html
<span>第 {{ flow.page() + 1 }} 頁</span>
```

若程式裡頁碼是0，畫面顯示「第1頁」。`flow`是元件使用的查詢流程物件；點號表示存取它的成員。

### 合起來看真實的按鈕流程

`frontend-legacy/src/app/app.ts:20`：

```ts
showStore(): void {
  this.storeOpened.set(true);
  this.view.set('store');
}
```

一次點擊會讓程式記住「門市已經開過」與「現在顯示門市」。template讀取這些signal，Angular更新畫面。

這裡沒有重新載入整個網頁，也沒有建立新購買要求。

### Template還有幾個常見符號

| 寫法                                            | 意思                                    |
| ----------------------------------------------- | --------------------------------------- |
| `@if (條件) { ... }`                          | 條件成立才建立其中的畫面內容            |
| `@for (item of items; track item.id) { ... }` | 逐筆顯示資料；以穩定ID辨識同一筆項目    |
| `@switch (state.kind)`                        | 根據目前是哪種狀態，顯示不同區塊        |
| `[disabled]="條件"`                           | 條件成立時停用按鈕或控制項              |
| `{{ time \| date:'yyyy/MM/dd' }}`              | 用date pipe格式化日期顯示，不改原始資料 |

---

## 5. 實例是什麼？「隱藏」和「移除」有什麼不同？

**class（類別）**描述一種物件有哪些資料與操作；**instance（實例）**是依照這份描述實際建立、存在記憶體中的那一個物件。

例如，兩個購買頁實例可以各自記住不同的勾選。程式檔只有一份，不代表執行中永遠只能有一個物件。

### 本專案切換畫面時發生什麼？

`app.html:10`中的購買頁始終存在：

```html
<div [hidden]="view() !== 'buyer'">
  <app-purchase-page />
</div>
```

切到門市只把外層`div`藏起來，不把購買頁從Angular的元件結構移除。因此原購買頁物件、表單和流程物件仍在。

門市頁則在第一次需要時才建立：

```html
@if (storeOpened()) {
  <div [hidden]="view() !== 'store'">
    <app-store-picking-page [active]="view() === 'store'" />
  </div>
}
```

`storeOpened`一旦變成true，目前程式不會再把它改回false。因此門市第一次建立後，也用隱藏來切換，不反覆重建。

### 如果改成另一種寫法會怎樣？

假設用`@if (view() === 'buyer')`包住購買頁，切去門市時條件變false，購買頁會被銷毀；切回再建立新實例。只存在原物件記憶體裡的表單輸入可能就不見了。

**這不代表`@if`不好。** 如果你就是要關掉某塊內容、重新進來時重建，用它很合理。差別在這個專案要保留未完成的購買內容。

### 與瀏覽器重新整理不同

重新整理會重新啟動前端，原本的元件與signal不會因為曾被隱藏就活過來。

購買流程另外用`sessionStorage`保存最近一次已建立的原意圖，才有reload後恢復材料。它不是保存所有草稿：尚未送出、還在編輯的表單，不應被誤認為已有同樣的reload保證。

---

## 6. 從 Spring Bean 接到 Angular：先數物件，再數操作

如果你已理解「Spring 建立 Bean，再把依賴交給使用它的物件」，這個理解可以保留。Angular 這裡也是在做依賴提供，但**提供物件的範圍**與**呼叫物件做幾次事**是不同問題。

### 6.1 你已知道的事：呼叫兩次方法，不等於建立兩個 Bean

先想一個 Java 例子；它只是概念對照，不是本專案的類別：

```java
PaymentService payment = context.getBean(PaymentService.class);
payment.charge(100);
payment.charge(200);
```

假設 `PaymentService` 是該容器內的預設 singleton：

- `payment` 指向那份 Bean。
- 兩次 `charge(...)` 都使用它，不是每呼叫方法就重新 `new PaymentService()`。
- Bean 可以不把這兩筆金額存成自己的欄位；呼叫方法時收到參數，不代表物件會永久記住參數。

Angular 的 `StorePickingApi` 也是物件，不是 URL，也不是每次呼叫都會重新建立的遠端服務。它的 `list(...)`、`detail(...)` 是這個物件提供的方法。

### 6.2 provider 登記怎麼提供；inject 取得依賴

本專案有兩段不同責任的程式。

[StorePickingApi](../../frontend-legacy/src/app/store-picking/services/store-picking-api.ts) 宣告：

```ts
@Injectable({ providedIn: 'root' })
export class StorePickingApi {
  private readonly http = inject(HttpClient);
  // list(...)、detail(...) 省略
}
```

[StorePickingFlow](../../frontend-legacy/src/app/store-picking/services/store-picking-flow.ts) 使用它：

```ts
private readonly api = inject(StorePickingApi);
```

分開讀：

1. `providedIn: 'root'` 是**提供位置的登記**：這次 Angular 應用的根注入器可以提供 `StorePickingApi`。注入器可以先理解成「知道如何建立依賴、並保有已建立實例的管理者」。
2. `inject(StorePickingApi)` 是**取得依賴**：Angular 在建立 Flow 的過程中，為這個欄位解析並提供 Api 物件。
3. `this.api.list(...)` 才是**使用已取得物件的方法**，與前兩件事不同。

一般服務不需要因登記就全部立刻建立；當這個依賴第一次被要求時，Angular 可以建立並保留它。後續查找若解析到同一個 provider，就取得同一個實例。本教材談的是目前這些一般 class provider，不是所有自訂 factory 的可能行為。

這跟 Spring 建構式注入的相似處，是「程式取得依賴，不自行決定如何建立依賴」。語法不同：這裡用欄位初始化時的 `inject(...)`，而不是 Java 的建構式參數。**不要把 `inject(...)` 當成可在任意地方呼叫的 `new` 捷徑；本專案在 Angular 建立物件的注入情境中使用它。**

### 6.3 root 的意思：同一個 Angular 應用內的提供範圍

先把第一次建立的 `StorePickingApi` 物件叫 **A1**。A1 只是說明用代號，不是程式中的變數。

在本專案沒有其他 provider 覆蓋它的前提下，某個 Flow 取得 `StorePickingApi`，拿到的是 A1；另一處向同一個根提供位置取得它，也拿到 A1。

這可以類比 Spring「**某個容器裡**的 singleton」，但不是說 Angular 和 Spring 有完全相同的容器結構。這裡的 root 也不是 `App` 類別本身或 `<app-root>` 那個 HTML 標籤。

- 重新整理網頁，前端應用重新建立，不是把舊 A1 留在磁碟再拿回來。
- 一般另開一個瀏覽器分頁，會啟動另一個 Angular 應用，不會跨分頁共用 A1 的 JavaScript 記憶體。
- 兩個使用者的瀏覽器不會共用這份 A1；後端 Spring 服務的物件則在另一個執行環境。

所以「root」不是跨使用者的永久全域變數。精確一點的說法是：**目前這次應用的根注入器所提供的共用實例**。若更近的元件另外登記同一依賴，解析結果也可能不同。

### 6.4 Angular 幫忙組裝 Page 與 Flow；providers 是其中的登記

可以先用你熟悉的「組裝物件」理解：**Angular 把 Page 需要的 Flow 物件接給它**，不是 Page 自己手動建立 Flow，也不是把兩個類別合併或做繼承。

這裡的名稱要先分清楚：

- `StorePickingPage` 是 **Angular 元件**，有自己的 template，顯示資料、接收操作。
- `StorePickingFlow` 是 **可注入的 service class**，保存頁碼／選取，協調查詢；沒有自己的畫面。
- `Flow` 是本專案取的名字，不是 Angular 的特殊元件種類。

[StorePickingPage](../../frontend-legacy/src/app/store-picking/pages/store-picking-page.ts) 有兩句各做不同的事：

```ts
@Component({
  providers: [StorePickingFlow],
  // 其他設定省略
})
export class StorePickingPage {
  protected readonly flow = inject(StorePickingFlow);
}
```

| 程式 | 用直接的話說 |
| --- | --- |
| `providers: [StorePickingFlow]` | 在這個元件實例旁，登記「需要 StorePickingFlow 時，用這個 class 建立並管理物件」的規則 |
| `inject(StorePickingFlow)` | 這個 Page 現在需要那個依賴，請 Angular 查找登記並把物件交給 `flow` 欄位 |

前一句不是服務已經被呼叫，也不是開始查資料。這種 class 登記可展開為以下等價寫法，只是本專案使用較短的版本：

```ts
providers: [
  { provide: StorePickingFlow, useClass: StorePickingFlow },
]
```

`provide` 是查找時使用的識別；`useClass` 是這筆登記指定要建立的 class。此例兩者剛好是同一個 class。先把它理解成一筆「要這個依賴 → 用這個 class 提供」的登記，不必再預先學所有自訂 provider。

### 「注入範圍」不是整個前端共用的一個大袋子

Angular 管理依賴的登記處不只一個。先把 **injector** 讀成「有 provider 登記、可以按登記提供物件的管理者」，再看本專案實際登記在哪裡：

| 登記處 | 本專案登記的例子 | 誰會從這裡取得？ |
| --- | --- | --- |
| 本次應用的 root 管理者 | `StorePickingApi` 的 root provider | 找不到更近登記、最後解析到這裡的使用者 |
| 這個門市 Page 旁的局部管理者 | `StorePickingFlow` | 這個 Page；其子孫需要同依賴且沒有更近的覆蓋登記時，也可沿用 |
| 買方 Page 旁的局部管理者 | `PurchaseFlow` | 買方 Page 及適用的子孫，不是隔壁門市頁自動共享 |

所以你的 **group** 想法可以用來理解「誰共用某一份物件」，但它不是資料夾、使用者角色或任意命名群組；還有**查找方向、覆蓋與生命週期**的規則。

把實際建立的這個門市頁物件叫 **P1**。以下看本專案的預設查找，不考慮進階查找修飾：

1. **門市 Page 要 Flow**：先查元件旁的登記，找到 `StorePickingFlow`，Angular 為這份登記建立並保留 **F1**，交給 Page 的 `flow`。
2. **F1 要 Api**：查找可用的依賴登記，沒有局部 `StorePickingApi`，往上查，最後找到 root 的登記，使用前面說的 **A1**。
3. **同一頁再次用 Flow**：仍用 F1。按「下一頁」改的是 F1 的欄位，不是再建立另一個 Flow。

**「元件的注入範圍能提供 Flow」原本應該寫成：Angular 在這個門市元件旁登記並管理一份 Flow，讓這個元件及適用的子孫取得它，而不是全應用都從那裡拿。** 真正建立與交付依賴的是 Angular；不是 Page 類別自帶一個對外提供服務的方法。

查找不是雙向搜尋：子層可以沿適用的父層往上找；root 的服務不能反過來搜尋某個子元件才有的 Flow。買方頁也不會去隔壁門市頁的局部登記處找依賴。

官方區分元件／元素的 `ElementInjector` 與應用環境的 `EnvironmentInjector`；一般查找會先沿元件／元素階層，再查適用的環境注入器，root 是本次應用的環境根層。上面的表格省略中間節點，方便理解本例；不是說它們只有一張完全扁平的 Map，也不是每個 HTML 元素都預先建好一套服務。

**這不是 Spring prototype「每次向容器取得就建立新物件」的對應寫法。** 同一元件提供範圍內，解析到同一個 class provider 會用同一份 F1；不是每次 `inject`、每次點擊或每次 GET 都換一份。

Flow 類別上的 `@Injectable()` 沒有寫 `providedIn: 'root'`，不是自動登記成 root 服務；本例是元件的 `providers` 明確登記它。若只有 class 宣告、卻沒有任何適用 provider，`inject` 不會憑名字自動找到它。

若日後真的建立另一個門市頁實例，它會有自己的局部提供規則和 Flow。這說明的是機制，**不是宣稱目前專案已經有兩個門市頁，也不是為假想需求新增功能**。

### 6.5 物件何時會換？先看目前真的存在的操作

| 操作 | 本專案的門市頁 P1／Flow F1 | 根提供的 Api A1 |
| --- | --- | --- |
| 選一筆要求、翻頁、按刷新 | 使用原本 P1／F1，改欄位或呼叫方法 | 使用原本 A1 |
| 切到買方再切回門市 | 頁面只隱藏，所以仍是 P1／F1 | 仍是 A1 |
| 若程式真正銷毀門市元件，再建立新元件 | 原局部服務執行銷毀清理；新頁面取得新 Flow | 根仍存在時，不因這個局部頁面重建就必然重建 A1 |
| 整個網頁 reload | Angular 應用重新啟動，原實例不延續 | 新應用取得自己的 Api 實例 |

本專案在 `StorePickingFlow` 的 `DestroyRef.onDestroy(...)` 中取消尚未完成的 GET；但 **hidden 不會觸發銷毀**。清理會在該元件／注入範圍真正銷毀時執行。這描述的是框架管理與清理時點，不是保證 JavaScript 記憶體在某一行立即被回收。

### 6.6 為什麼 Flow 放局部，而 Api 放 root？不是規定，而是兩種決定

第一個決定：**狀態放哪個物件？**

- F1 的 `currentPage`、`currentId`、`currentList` 保存「這個畫面目前瀏覽到哪裡」。
- A1 只有 HttpClient 依賴及查詢方法，沒有保存目前選取 ID 或清單結果的欄位。

第二個決定：**這個物件由哪個範圍提供？**

- Flow 的局部 provider，讓瀏覽狀態的框架管理範圍跟著門市頁。
- Api 的 root provider，讓查詢操作物件可在這次應用內共用，不必每個頁面各登記一份。

`root` **不會自動讓 class 變成無狀態**；如果在 Api 裡新增選取 ID 欄位，它一樣會保存狀態。「不保存選取」來自這個 class 的實作，而不是那個註記的效果。

反過來，局部 provider 也不會自動辨識哪些資料是畫面狀態；它只決定這份 Flow 怎麼被提供、誰共用、何時隨擁有者清理。

**目前只有一個門市頁，而且它被保留，改把 Flow 放 root 不一定立刻出現可見錯誤。** 現在選局部，是讓擁有者與管理範圍更明確，不是拿不存在的多頁衝突來證明「root 錯了」。如果未來確實要求狀態活得比頁面長，就應重新判斷，而不是背「Flow 一定局部、Api 一定 root」。

買方的 `PurchasePage`／`PurchaseFlow` 也是同樣的局部提供關係；`PurchaseApi` 則是 root 提供的查詢／送單操作物件。這是把同一套機制用在另一個頁面，不是出現一套新的 DI 規則。`Flow`、`Api` 是本專案的命名，Angular 不會根據名字自動決定提供範圍。

### 組裝後是否就是更深的 module？

可以把「這個門市功能」視為一個內部有 Page／Flow 分工的 module，但**多一個 service、多一層 DI，不自動增加 depth**。這裡的 module 是有 interface 與 implementation 的一組行為，不是 Angular 的 `NgModule`。

具體收益是 Page 不必自己處理「取消舊請求、分頁、選取、loading／error」的完整協調；它用 Flow 的狀態及 `refresh()`／`select(id)` 等命令。Flow 也不用知道按鈕放哪裡或 CSS 怎麼寫。兩者責任分開、仍然互相合作；如果 Page 最後仍得重寫相同查詢細節，就只是多繞一層，不能因組裝了物件就說更深。

因此：**組裝回答依賴怎麼接上；provider 範圍回答接上哪份、由誰共用及何時清理；depth 回答呼叫者是否因此少理解實作細節。** 三個概念可以一起出現，但不是同一件事。

另外，root 的 `IntentStorage` 物件負責呼叫瀏覽器儲存能力；資料能跨 reload，是因為寫進了 `sessionStorage`，**不是因為這個服務物件活過了 reload**。服務物件範圍與外部儲存壽命也要分開。

### 6.7 接回你已理解的 HTTP：一份服務，也能做很多次請求

以下片段放在已取得 `api` 的程式裡，只用來說明行為，不新增到應用：

```ts
const response$ = this.api.list(0, 20);

response$.subscribe(result => console.log('第一次', result));
response$.subscribe(result => console.log('第二次', result));
```

對目前沒有額外分享／快取操作符的 HttpClient 查詢：

| 數的是什麼？ | 上例的結果 |
| --- | --- |
| Api 服務物件 | 仍使用欄位中的同一份 A1 |
| `list(0, 20)` 方法呼叫 | 1 次，回傳一個 Observable |
| 訂閱 | 2 次 |
| 後端請求 | 2 次、各自獨立；回應先後也不保證跟訂閱順序相同 |

`$` 只是常見的 Observable 變數命名慣例，不是送出請求的運算子。

**DI 解答的是「取得哪份物件」；subscribe 解答的是「開始這次操作並接收結果」。** 同一份 Api 可以有多次獨立操作，這兩件事並不衝突。

---

## 7. 從一次已知的 HTTP 訂閱，理解結果怎麼變成畫面

這一節先不讀 `effect`。假設門市頁已經顯示，現在只是按「重新整理待揀清單」。你已理解訂閱才送出，所以從這個已知點往前後接。

### 7.1 為什麼 API 回傳 Observable，不直接回清單？

[StorePickingApi.list](../../frontend-legacy/src/app/store-picking/services/store-picking-api.ts) 的回傳型別是：

```ts
Observable<PickingResult<StorePickingList>>
```

從內往外讀：

- `StorePickingList`：成功讀到的清單資料形狀。
- `PickingResult<...>`：成功時帶資料，失敗時帶失敗資訊的結果形狀。
- `Observable<...>`：你能訂閱、之後收到這種結果的操作。

這不是已經在記憶體裡的清單。若你熟悉同步的 Java 方法「呼叫完就拿到回傳資料」，這裡要換成「方法先回傳可訂閱操作，後端結果稍後抵達」。它也不等於 Java Stream；不要因為都能 `map`，就把執行時機視為相同。

### 7.2 先看真正的訂閱者：Flow

[StorePickingFlow.loadList](../../frontend-legacy/src/app/store-picking/services/store-picking-flow.ts) 的實作是：

```ts
private loadList(): void {
  this.listRead?.unsubscribe();
  this.currentList.set({ kind: 'loading' });
  this.listRead = this.api.list(this.page(), this.size).subscribe(result => {
    if (result.kind === 'error') this.currentList.set(result);
    else this.currentList.set(result.value.items.length === 0
      ? { kind: 'empty' } : { kind: 'ready', list: result.value });
  });
}
```

不要一開始背整段。依照「立即做的事」與「回應之後才做的事」拆開：

1. `this.listRead?.unsubscribe()`：若之前有清單訂閱，就取消它。`?.` 表示值存在才呼叫，沒有舊訂閱就跳過。
2. `currentList.set({ kind: 'loading' })`：立即把這份 Flow 的清單狀態改成載入中。
3. `this.page()`、`this.size`：取這次要查的頁碼與每頁上限。前者是 signal 讀取，後者是普通欄位。
4. `api.list(...)`：取得帶有回應辨識等步驟的 Observable。
5. `.subscribe(...)`：發出這次請求，並登記「結果到達時做什麼」。
6. `subscribe` 回傳的是 **Subscription**，存在 `listRead`，不是回傳清單。這個方法通常先結束，HTTP 還在等待。
7. 稍後收到結果，`result => { ... }` 裡面的函式才處理這個結果並更新狀態。

`result => { ... }` 的想法，類似你在 Java 傳進 lambda，指定未來某個時點要執行的工作；這裡不要把它誤讀成「現在立刻用已經拿到的 result 繼續往下跑」。

### 7.3 用具體值追一次，不只背 loading／ready

假設目前查第 0 頁、每頁 20 筆，原本畫面有舊清單：

| 時點 | 這份 Flow 記住什麼 | 有沒有新結果？ |
| --- | --- | --- |
| 按下刷新前 | 舊的 ready 清單 | 沒有 |
| `currentList.set(loading)` 後 | 載入中，不把舊清單當最新 | 沒有 |
| 已訂閱、後端尚未回覆 | 仍載入中 | 沒有 |
| 後端回 200、辨識成功且有 2 筆 | `{ kind: 'ready', list: 那份資料 }` | 有 |
| 或成功但 items 為空 | `{ kind: 'empty' }` | 有，內容為空 |
| 或無法取得可信回應 | `{ kind: 'error', status: ... }` | 這次沒有可信資料 |

這些是程式狀態變化；Angular 會安排畫面更新，**不是保證每一次 `.set()` 都會立即產生一幀可見畫面**。回應很快時，使用者可能沒有察覺 loading，但程式仍先進入過它。

空清單和失敗不能合併，因為「我知道沒有資料」與「我不知道資料是什麼」是不同結果。

### 7.4 HTTP 的值如何接到 signal，再接到 HTML？

Flow 中有：

```ts
private readonly currentList = signal<PickingListState>({ kind: 'idle' });
readonly listState = this.currentList.asReadonly();
```

這不是兩份互不相干的資料：

- Flow 自己透過 `currentList.set(...)` 改值。
- 頁面透過 `listState()` 讀到同一份 signal 的目前值。
- `asReadonly()` 不提供 `.set()` 給頁面用；它不是拍一份永遠停在 idle 的副本，也不會深度凍結裡面的物件。

[門市 template](../../frontend-legacy/src/app/store-picking/pages/store-picking-page.html) 的相關寫法是：

```html
@let list = flow.listState();
@switch (list.kind) {
  @case ('loading') { <p role="status">正在讀取待揀清單…</p> }
  <!-- 其他狀態的實際內容請看原檔 -->
}
```

`@let` 把本次讀到的值命名成 `list`，讓後面不用反覆寫整串；它不是新建一個後端請求。

Angular 在評估 template 時讀到 `listState()`，知道這塊顯示依賴它。Flow 稍後更新 signal，Angular 就能在更新畫面時重新選擇對應的 `@case`。**不是 subscribe 自己在畫 HTML，也不需要再寫一個 effect 把 listState 複製給 template。**

有資料時 `@for` 用已取得的陣列顯示項目，不是每顯示一行就再 GET 一次。

### 7.5 computed：把「可不可以上一頁」從資料算出來

先問一個不依賴框架的問題：上一頁按鈕什麼時候可按？

本專案的條件是「頁碼大於 0，而且不是正在載入」。可以先寫成普通布林式：

```ts
page > 0 && status !== 'loading'
```

`&&` 代表兩個條件都必須成立。這裡的頁碼是從 0 開始的資料值，不是畫面顯示的第幾頁。

Flow 把它寫成：

```ts
readonly canPreviousPage = computed(() =>
  this.page() > 0 && this.listState().kind !== 'loading');
```

`computed` 讓這個結果依照函式裡讀到的 signal 推算，而不用每次改頁碼、開始載入、成功或失敗，都另外記得手動更新一個 `canPrevious` 欄位。

| `page()` | 清單狀態 | `canPreviousPage()` |
| --- | --- | --- |
| 0 | ready | false：前面沒有頁 |
| 1 | loading | false：本次載入中 |
| 1 | ready | true |
| 1 | error | true：允許退回前一頁重查 |

它是可快取的推算值：第一次被讀取時才計算；讀過的依賴改變後，舊快取失效，下次需要它時再算。你不能對 computed 直接 `.set(true)`，應改它所依據的資料。

按鈕的 `[disabled]="!flow.canPreviousPage()"` 再把結果接到停用屬性；`!` 是反相，所以「不可以上一頁」時停用。

**computed 只回答一個值；它不代表「現在執行翻頁」。** 點擊後的 `previousPage()` 方法才改頁碼與呼叫新查詢。這就是推算資料與執行動作的差別。

### 7.6 為什麼 200 仍不一定是有效資料？

先接受一個 Java／TypeScript 的差異：

```ts
this.http.get<StorePickingList>(url)
```

`<StorePickingList>` 是對編譯器的型別描述，HttpClient 不會因此在執行時逐欄驗證 JSON。可以類比你只是寫了「這裡預期是某種資料」，還不是完成反序列化後的業務驗證；也不要把 TypeScript interface 想成 JVM 執行時會保留的 class。

因此本專案先用 `get<unknown>`，再由 `isStorePickingList(...)` 檢查形狀、頁碼／大小與請求是否一致。通過才回 `{ kind: 'ok', value }`，不能辨識則回 `{ kind: 'error', status: 0 }`。

Api 的 `.pipe(...)` 接上這些處理：

- `map`：拿到回應時辨識並轉成結果；不是 JavaScript Array 的 `map`，也不代表多送一次 HTTP。
- `timeout`：限制這次等待，不代表後端交易會回滾。
- `catchError`：此處把 HTTP／逾時失敗轉成一個普通的結果值。

所以 Flow 的 `subscribe(result => ...)` 可以收到 `result.kind === 'error'`。這是**下一個結果值的內容**，與 Observable 的 error 通知不同。不是所有 Observable 都這樣處理；是本專案 Api 明確用了這種結果型別。

### 7.7 為什麼要保存 Subscription？

`listRead` 不是清單或 HttpClient，而是這次訂閱的控制物件。下一次查詢先取消舊訂閱，避免先前請求晚到時繼續覆蓋新畫面；Flow 銷毀時也會取消仍未完成的訂閱。

取消尚未完成的 HttpClient 訂閱會中止該次請求等待；**不能由此推論後端從未處理它，也不能當成交易 rollback**。這個差別在購買 POST 特別重要，後面第 10 節會接上原意圖恢復。

---

## 8. 最後接回第一次開頁：input、effect 與 untracked 各解一個問題

現在已知道 `flow.refresh()` 做什麼。剩下的問題是：使用者第一次切進門市、或切回門市時，**誰替他觸發刷新？**

先看最簡單、你已經能讀的手動入口。template 中：

```html
<button type="button" (click)="flow.refresh()">重新整理待揀清單</button>
```

這是縮減掉 disabled 等屬性的真實接法。點擊明確呼叫方法，不需要 effect。現在才補「沒有再按這個按鈕，但剛進入畫面時也要刷新」的入口。

### 8.1 input：App 把一個值傳給門市元件

在 [app.html](../../frontend-legacy/src/app/app.html) 中：

```html
<app-store-picking-page [active]="view() === 'store'" />
```

右邊是 App 的運算式，左邊是子元件接收的名字：

- App 的 `view()` 是 `'store'`，右邊得到 `true`，傳進子元件的 active。
- App 的 `view()` 是 `'buyer'`，右邊得到 `false`。
- 子元件只拿到布林值，不是自動拿到 App 的 `view` signal 本身，也不是拿到登入角色。

子元件 [StorePickingPage](../../frontend-legacy/src/app/store-picking/pages/store-picking-page.ts) 的接收端：

```ts
readonly active = input(true);
```

這宣告一個可由父元件繫結的輸入，預設為 true。父元件如果傳了值，就採父元件傳入的值；**不是 `input(true)` 會把它永遠固定成 true**。

在子元件用 `active()` 讀取它。這裡的 input 是元件的輸入資料，不是 HTML `<input>` 輸入框，也不會自己發 HTTP。

### 8.2 為什麼只寫 if，不足以處理重新切回？

下面是對照用的假設寫法，不是要你修改專案：

```ts
constructor() {
  if (this.active()) this.flow.activate();
}
```

建構式只在這個物件建立時執行一次。即使略過父元件輸入設定的時點問題，這種一次性判斷也無法處理「同一個門市頁先隱藏、稍後又切回來」：P1 沒有重新建立，就不會再跑一次建構式。

需要的不是一個永遠不停止的迴圈，也不是定時輪詢，而是：**active 這個值改變時，重新判斷是否要啟用查詢。**

### 8.3 effect：登記必要的連動工作，不是另一個資料欄位

真實程式是：

```ts
effect(() => {
  if (this.active()) untracked(() => this.flow.activate());
});
```

先暫時把 `untracked` 那層看成直接執行裡面的函式：

1. `effect(...)` 登記一段交給 Angular 排程的工作，不是在建構式裡自己跑 `while`。
2. 它會先執行至少一次，執行時讀 `active()`，Angular 因而記下這次工作依賴 active。
3. active 之後改變，工作會再被安排執行；條件為 true 才呼叫 `flow.activate()`，false 就不刷新。
4. 這個元件銷毀時，其 effect 也隨之清理。隱藏沒有銷毀，所以之後仍能對輸入變化作反應。

不要把這理解成 `active.set(...)` 一發生，網路就一定在同一行程式裡立即送出。這裡涉及 Angular 的排程與畫面檢查；理解這個例子不需要背內部時序。也不要假定每個快速的中間變動都一定對應一筆 HTTP。

### 8.4 用目前畫面的四個時點驗算

下表只數**門市查詢**，不包含買方頁啟動時讀商品的 GET：

| 使用者操作 | 門市頁是否存在？ | active 與結果 |
| --- | --- | --- |
| 剛開網頁、停在買方 | `storeOpened` 為 false，還沒有門市頁 | 不會為門市建立 Flow 或發門市查詢 |
| 第一次按「門市待揀」 | App 建立 P1，取得 F1 | 父元件傳 true，effect 的初次執行呼叫 activate |
| 再切回買方 | P1／F1 仍在，只是隱藏 | 父元件傳 false，effect 判斷後不刷新 |
| 再切回門市 | 還是 P1／F1 | 父元件傳 true，再刷新目前頁碼與仍選中的明細 |

所以「保持實例」與「重新讀資料」可以同時成立：F1 沒有換掉，但它可以再次呼叫 A1 發一組新 GET。

`activate()` 呼叫 `refresh()`；`refresh()` 一定讀清單，若有選定 ID，也再讀那筆明細。因此**一次啟用／刷新，不一定只有一個 HTTP 請求**，更不能拿請求數反推服務物件數。

### 8.5 untracked：不要讓查詢裡順便讀的值，變成這個 effect 的觸發條件

Angular 追蹤的是 effect 執行期間**同步讀到的 signal**，不只看 effect 的幾行原始碼。如果 effect 呼叫函式，函式又同步讀了 signal，這些讀取也可能被算進依賴；稍後非同步回應回來後的讀取則不能一律算成同一次追蹤。

本專案 `flow.activate()` 進到 `refresh()` 時會同步讀取：

- `loadList()` 的 `this.page()`：這次查哪一頁。
- `refreshDetail()` 的 `this.selectedId()`：是否還要讀某筆明細。

但這個頁面 effect 想表達的是「**active 改變時刷新**」，不是「只要頁碼或選取改了，也額外刷新整個頁面」。翻頁與選取本來就各有自己的查詢方法。

如果拿掉 `untracked`，讀取 page／selectedId 也可能成為 effect 的依賴。例如選一筆明細時，本來 `select(id)` 已經開始讀明細；選取變化又讓 effect 重新跑 `refresh()`，就可能多發一組清單／明細 GET，或取消才剛開始的查詢再重送。

`untracked(() => this.flow.activate())` 仍然執行 activate，只是不把這段同步工作內的 signal 讀取加入**外層這個 effect**的依賴。active 在外面讀，仍被追蹤。

**這不表示沒有 untracked 就必然無限迴圈。** 具體後果取決於實際讀寫與觸發條件；這個例子要避免的是不必要的依賴和額外刷新。原本用「避免無限刷新」概括太強，應以這條具體路徑理解。

### 8.6 放在一起比較，現在不必靠背誦

| 寫法 | 在這裡回答什麼問題？ | 本身是否等於送 HTTP？ |
| --- | --- | --- |
| `signal` | 現在的頁碼／狀態是多少？ | 否，保存／通知資料變動 |
| `computed` | 從這些值能不能推得「可上一頁」？ | 否，提供推算值 |
| `input` | 父元件告訴這個頁面是否正在顯示？ | 否，接收資料 |
| `effect` | 輸入改變後，有沒有必要執行連動工作？ | 否；本例由工作呼叫 Flow，Flow 再訂閱查詢 |
| `subscribe` | 何時啟動這次 HttpClient 操作並接收結果？ | 本例在此發出請求 |

`effect` 不是所有非同步工作的必經入口；手動刷新、翻頁、選取都可以由明確方法直接開始。`computed` 也不是用來發請求或複製一份相同狀態。本專案的購買 POST 更保留明確按鈕命令，不靠顯示畫面或 effect 自動送單。

`OnPush` 是元件的更新策略，不是「資料永遠不更新」。template 讀 signal 時，Angular知道要追蹤相關變化；不需要為了這個設定再手動複製資料。深入變更偵測可以之後再學。

### 8.7 前端、代理與後端各在哪裡？

開發時瀏覽器連到4200；`frontend-legacy/proxy.conf.json`把`/api/**`轉到8081的後端。前端沒有直接連H2。

production build只是產生靜態檔，沒有自帶這個開發代理。E2E由自己的測試服務提供靜態檔及代理，再連自己啟動的後端；不借用你的日常4200／8081服務。Bean 或 Angular 服務物件也不會跨這條網路邊界變成同一個物件。

---

## 9. 購買表單為什麼又有FormControl、FormGroup？

輸入框不只要顯示值，還要記住輸入、檢查是否合法、是否停用。本專案使用Angular的**Reactive Forms**管理這些事。

`frontend-legacy/src/app/purchase/pages/purchase-page.ts`中的關係：

| 名稱            | 這個專案的用途                 |
| --------------- | ------------------------------ |
| `FormControl` | 一個欄位，例如是否勾選、件數   |
| `FormGroup`   | 把同一個商品的勾選與件數放一起 |
| `FormArray`   | 多個商品的欄位群組             |
| `Validators`  | 檢查必填、上限等輸入條件       |

template中的`formControlName="quantity"`把件數輸入接到對應控制項，不是每次按鍵都發HTTP。

普通表單值不是自動變成signal。本專案使用`valueChanges`知道表單有變，再更新一個內部`formVersion` signal，讓`selectedCount`等顯示重新計算。這是本專案目前的接法，不是說所有Angular表單都必須自己維護版本數。

### 「檢視購買要求」不是送單

按鈕先進入`PurchasePage.review()`：

1. 檢查表單是否合法、是否有選商品。
2. 取出選中的商品ID與件數。
3. 呼叫`PurchaseFlow.confirm(...)`，建立本次確認內容。
4. 畫面改顯示確認頁。

此時不產生新的購買key，也不POST。輸入上限只是前端提示；後端仍須自己驗證，不能相信瀏覽器一定不會送不合法內容。

---

## 10. 原意圖與回應遺失：前端實際負責哪一段？

這裡的「意圖」不是AI的意圖，是「使用者這一次要用什麼價格、買哪些商品、各幾件」。加上固定識別key後，重試才能辨認為同一次要求。

### 正常送出

`PurchaseFlow.submit()`，約第149行：

1. 確認目前真的停在確認頁。
2. 產生這次意圖的key，連同已確認內容形成原意圖。
3. 先存到本分頁的`sessionStorage`，標記結果尚未確認。
4. 儲存失敗就不送；成功才開始POST。
5. 收到有效receipt後顯示首次受理結果，並保存已知答案。

`PurchaseApi`負責HTTP與回應辨識；`IntentStorage`負責儲存與還原；`PurchaseFlow`協調順序。把這三件事分開，是為了能看懂誰決定送、誰真的發請求、誰負責保存，而不是為了湊出層數。

### 已提交，但瀏覽器沒收到答案

瀏覽器只能知道「沒有收到可信答案」，不能據此斷定「後端沒做」。因此會進入uncertain，也就是結果待確認。

使用者明確按「確認原購買意圖」，才以同一key與原內容再確認；不自動改價或換key。後端必須履行「同買方、同key、同內容只受理一次並重播首次結果」的規則，前端帶key本身不是防重複的魔法。

### 切畫面、reload、後端重啟是三種不同事情

| 動作                 | 什麼還在？                                               | 不能誤認的事                                     |
| -------------------- | -------------------------------------------------------- | ------------------------------------------------ |
| 本專案買方／門市切換 | 原元件、表單與signal物件仍在                             | 隱藏不是持久化                                   |
| 瀏覽器reload         | 原JS物件不在；可以從同分頁sessionStorage讀回已保存原意圖 | reload不應自動POST，也不保證恢復未儲存的選量草稿 |
| 後端重啟             | 前端可能還活著；開發scope會變，預設DB也換新檔            | 不把舊意圖自動套進新環境；scope不是登入身分      |

`sessionStorage`是瀏覽器提供的暫存空間，通常用於同來源、同分頁的資料，能跨該分頁reload；不作永久備份，也不承諾關分頁後找回。不要把原意圖key、後端receipt ID與scope視為同一個東西。

---

## 11. 測試到底證明什麼？讀懂一個例子就好

以`store-picking-api.spec.ts`的清單案例為例：

```ts
api.list().subscribe(value => { result = value; });
const request = http.expectOne('/api/store/picking-requests?page=0&size=20');
expect(request.request.method).toBe('GET');
request.flush(pickingList());
expect(result).toEqual({ kind: 'ok', value: pickingList() });
```

- `it(...)`描述一個測試案例。
- `expect(...)`是檢查；結果不符就讓案例失敗。
- `http`在這裡是`HttpTestingController`，不是Spring後端。
- `expectOne(...)`確認Angular產生了一個符合條件的請求。
- `flush(...)`由測試提供一份模擬回應；不是把資料寫入H2。
- 最後確認API把這份有效回應交成成功結果。

### 這個案例證明

在這組安排下，API使用預期的URL／GET，且能處理測試提供的有效回應。

### 它沒有證明

真後端一定回相同資料、資料庫完全不變、手機排版正確、所有錯誤分支都正確，或讀者已經學會寫這段程式。

本專案用其他層補不同證據：

| 層次                | 真正操作什麼                                     | 不要誤稱為什麼                   |
| ------------------- | ------------------------------------------------ | -------------------------------- |
| 純函式測試          | 直接呼叫資料辨識／計算函式                       | 不是畫面測試                     |
| Angular TestBed測試 | 真Angular元件與template，搭配jsdom、假HTTP／儲存 | 不是Chromium與真後端             |
| 後端整合測試        | 真Spring、JPA／H2，有些走真HTTP                  | 不是瀏覽器排版或高負載保證       |
| 獨立HTTP檢查        | 真後端與實際前端資料辨識函式                     | 沒有操作Angular畫面              |
| Chromium E2E        | 真瀏覽器點真畫面，連真後端與自有DB               | 少數情境通過不等於所有情境都證明 |
| build／tsc          | 可否編譯、型別與template是否符合規則             | 不是業務行為驗證                 |

本教材這次只讀碼與核對文件，沒有重新執行這些應用測試；repo裡的測試數是原實作階段的紀錄，不是本次教材新增的驗證。

---

## 12. 回頭回答那三個問題，但不要把它們當突擊考試

### 「這個值為什麼放在頁面，而不是全域服務？」

這裡要拆成兩個問題：哪個物件保存資料，以及誰提供那份物件。頁碼／選取保存在門市的 Flow；局部 provider 再讓這份 Flow 的管理範圍跟著頁面。目前只有一個被保留的門市頁，把 Flow 放 root 不一定立刻出錯；選局部是明確表達擁有者與清理時機，不是「有狀態就禁止 root」。HTTP 方法可以共用同一份 Api，但每次訂閱仍是獨立請求，這不要求共用頁碼或選取。詳見第 6 節的 A1／F1 物件例子。

### 「切換畫面時，這個實例還在，還是被重建？」

看template到底是隱藏，還是條件不成立而移除元件。本專案保留買方頁，門市頁第一次選用才建立，之後兩頁用hidden切顯示。瀏覽器reload另當別論。

### 「畫面沒更新，是哪一段出問題？」

現在可以把它拆成可觀察的鏈條，而不是猜Angular壞了：

1. 點擊有沒有連到預期方法？
2. 這個方法有沒有做預期操作？若是HTTP，是否真的訂閱並發出請求？
3. 有沒有收到回應？API是否因為格式不符而拒絕採用？
4. Flow有沒有把結果放進正確狀態？
5. template讀的是否正是那個值？是否仍顯示loading／error分支，或外層被hidden？

這不是說所有畫面問題都只有這五種原因，而是先用本專案的責任分工縮小範圍。

---

## 最小自我檢查：不需要修改或啟動任何程式

這是教材中的閱讀檢查，不要求你現在回覆，也不是要你一次背完。

**題目A：** `view.set('store')`會直接更新資料庫嗎？

答案：不會。它只改前端signal；目前App方法也沒有發HTTP。

**題目B：** 只呼叫`StorePickingApi.list()`，沒有任何人訂閱，這次HttpClient GET會開始嗎？

答案：不會。這個HttpClient操作由Flow的subscribe開始。

**題目C：** 待揀GET讀取失敗，可以直接顯示「目前沒有待揀要求」嗎？

答案：不可以。沒有成功取得資料，與成功取得空資料，是不同事實。

**題目D：** 把購買頁隱藏，和把整個網頁重新整理，對記憶體中物件的影響相同嗎？

答案：不同。前者保留；後者重新建立前端，已保存原意圖需要另由storage還原。

**題目E：** 同一份 root Api 回傳的 Observable 被訂閱兩次，是兩份 Api 物件，還是兩次請求？

答案：本例仍使用同一份 Api 物件，但有兩次獨立請求。DI 決定取得哪份物件，HttpClient 的訂閱決定開始哪次操作，兩者不能混算。

**題目F：** 把 Flow 登記在元件的 providers，是否表示每次取得或每次點擊都會有新 Flow？

答案：不是。同一個元件提供範圍內共用該 class provider 的實例；元件真的被銷毀、重新建立後，新的局部範圍才提供新實例。這不是 Spring prototype 的等價寫法。

**題目G：** `active = input(true)` 的 true，會不會讓父元件傳進來的 false 失效？

答案：不會。true 是預設值；父元件的繫結會提供目前值。active 變 false 時，這個 effect 會判斷後不呼叫 activate，不代表元件已銷毀。

**題目H：** `untracked` 是否會阻止 activate 執行，或保證拿掉後必然無限迴圈？

答案：都不是。函式照樣執行，只是不把其中同步讀取的 signal 記為外層 effect 的依賴。本例用來避免頁碼／選取改變時額外刷新；沒有它的實際後果必須看讀寫路徑，不能一概說成無限迴圈。

---

## 名詞速查

- **template**：Angular用來描述畫面與資料接法的HTML。
- **component**：Angular管理的一塊畫面與它的程式。
- **state／狀態**：程式目前記住的資料或階段。
- **signal**：可追蹤讀取與變更的值；不是資料庫或自動HTTP。
- **computed**：從其他可追蹤值推算的值。
- **effect**：在追蹤到的值變化時執行必要的連動動作。
- **input**：父元件傳進子元件的值。
- **instance／實例**：執行中實際建立的那一個物件。
- **service**：在本前端由Angular提供、通常沒有自己HTML的類別。
- **DI／依賴注入**：由Angular提供需要的物件。
- **provider**：如何提供某個依賴的登記；本專案常直接以 class 登記，位置影響共用範圍。
- **injector／注入器**：解析依賴、依 provider 提供物件的管理者；目前 class provider 的同一實例會在其範圍內重用。
- **root provider**：本次應用根注入範圍的登記，不是跨使用者／分頁的永久物件，也不表示類別自動沒有狀態。
- **Observable**：可被訂閱、傳遞值或通知的機制；本教材先限縮到HTTP使用方式。
- **subscribe／訂閱**：接收操作結果；本專案HttpClient也在此開始請求。
- **Subscription**：控制一次訂閱的物件。
- **JSON**：前後端交換或序列化儲存資料使用的文字格式。
- **guard／資料辨識**：實際檢查外部內容是否符合可接受形狀的函式。
- **fixture**：測試準備的資料或資源，不一定是假的後端。
- **assertion／斷言**：測試要核對的具體條件。

## 官方參考與本次核對範圍

第 6～8 節的框架語意，於本次修訂對照以下官方文件；本專案的選擇仍以連結的實際程式為準，不把它們擴大成所有 Angular 專案的規定。

- [分層注入器](https://angular.dev/guide/di/hierarchical-dependency-injection)：root／元件 provider、依賴查找、同一範圍的實例及銷毀。
- [Provider 的定義](https://angular.dev/guide/di/defining-dependency-providers)：class provider 的縮寫、provide／useClass 與依賴識別。
- [Signals](https://angular.dev/guide/signals)：可寫 signal、唯讀檢視、computed 的延遲計算／快取，以及 untracked。
- [Effects](https://angular.dev/guide/signals/effect)：依賴追蹤、至少一次執行、排程與副作用適用情境。
- [元件輸入](https://angular.dev/guide/components/inputs)：input 的預設值、父元件繫結與唯讀輸入 signal。
- [HTTP 請求](https://angular.dev/guide/http/making-requests)：訂閱才送出、各訂閱獨立、取消與回應泛型不驗證 JSON。

以下可當其他章節的延伸閱讀，不需要先讀完才能理解本教材：

- [Angular 互動入門](https://angular.dev/tutorials/learn-angular)
- [元件](https://angular.dev/guide/components)
- [Template 資料綁定](https://angular.dev/guide/templates/binding)

本次沒有啟動應用、重新執行業務測試或全面驗證官方網站；不將既有測試數當作教材的執行結果。

## 與架構評估的關係

[購買流程架構重新評估（離線 HTML）](../architecture/purchase-reassessment.html)討論目前哪些責任仍值得整理、哪些先不抽離。它是架構判斷的證據，不是這份教材的前置考試，也不是開始重構的指示；先理解物件如何合作，再回頭看取捨即可。
