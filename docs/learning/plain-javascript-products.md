# 用 plain JavaScript 親自完成商品查詢

這份教材對應 [frontend-plain/](../../frontend-plain/README.md)，是新的學習入口。舊 Angular 與它的教材保留作參考，**不需要先理解舊版，就能開始這裡的練習**。

你已有 HTML／CSS 與 HTTP 的整體概念，但 JavaScript 還不熟。因此這裡不重教 HTML 標籤，也不要求從空白猜語法；每一步先給必要概念、小範例，再說明要親自完成及觀察什麼。可一次閱讀，不必逐節回覆對話。

## 0. 目前版本與閱讀方式

商品查詢第一站已實作並告一段落。`index.html` 與 `styles.css` 提供畫面，`app.js` 已連接點擊、GET、必要資料辨識、商品列及載入／空資料／失敗狀態。

使用者已試跑正常查詢並複習 document／DOM 原理，之後由 AI 補齊已確認的實作細節。**這份教材保留從起步到完成的步驟，供你對照目前程式複習，不要求重新做一遍或全手寫。** 等待與負向分支以18項記憶體 DOM／fetch 替身檢查通過，驗證界線見第8節。

先依 [起步目錄 README](../../frontend-plain/README.md#啟動在這份工作區的-repository-根目錄執行) 啟動既有 Spring Boot，再開 `http://127.0.0.1:8081/`。本教材不需要 npm、Angular 開發伺服器或任何新套件。

### 這一站的範圍

| 情境 | 最終要完成的行為 |
| --- | --- |
| 剛開頁 | 尚未載入，不自動查商品 |
| 按載入 | 清舊結果，顯示載入中，暫時停用按鈕 |
| 成功且有商品 | 顯示名稱、整數新臺幣單價、可用件數 |
| 成功且沒有商品 | 顯示「目前沒有可售商品」 |
| HTTP／網路／JSON／必要欄位失敗 | 顯示查詢失敗，不當成空資料 |
| 請求結束 | 恢復按鈕，允許手動再查 |
| 請求尚未結束 | 維持載入，不自行設逾時或自動重試 |
| 重整頁面 | 回到尚未載入，不保存、不恢復 |

不做選量、確認、POST、門市、搜尋、排序、圖片、儲存、跨分頁同步、輪詢、自訂取消或逾時。不是說它們永遠不重要，而是這次沒有把它們放進來。

### 三步走，不必同時學全部

1. **按鈕事件**：按一下能改提示，還不發 HTTP。
2. **請求與資料**：按一下能在 Network 與 Console 對照一次真正的 GET，先不畫商品列。
3. **資料與 DOM**：加入必要辨識、產生列，完成載入／空／失敗狀態。

最初起步只有未接線的 HTML／CSS／JS，現在三步已整合在 `app.js`。可以看小例子，再對照目前的具名函式；需要 AI 協助實作沒有問題，重點是能理解範圍與流程，不把整個未知系統一次交出去。

## 1. 先確認你正在編輯什麼

```text
frontend-plain/
├── index.html   畫面的結構與穩定 id
├── styles.css   你可以自己決定的外觀
└── app.js       瀏覽器直接執行的 JavaScript
```

HTML 的這行載入程式：

```html
<script src="./app.js" defer></script>
```

這是一般外部 script，`defer` 讓它在 HTML 解析完成後執行。因此 `app.js` 開始執行時，按鈕與表格通常已經建好。這裡不用 Angular 的啟動流程、TypeScript 編譯、`import` 或套件管理。

瀏覽器的 **DOM** 是執行中代表 HTML 元素的物件結構。JS 取得一個按鈕的 DOM 物件後，可以登記事件或改它的 `disabled` 屬性；不是去改硬碟上的 HTML 原檔。

| HTML id | 要操作的對象 |
| --- | --- |
| `load-products` | 按鈕 |
| `status-message` | 提示文字 |
| `products-table` | 成功時才顯示的表格 |
| `product-rows` | `<tbody>`，放商品列 |

請勿另外建立同名 id。HTML id 是頁面裡的識別，不是後端的商品 ID。

### 工具：Console 與 Network 各看什麼？

用 Chrome／Edge 的 F12 開 DevTools：

- **Console**：看自己 `console.log(...)` 的值與 JS 錯誤。
- **Network**：看瀏覽器實際送出的請求。選 Fetch/XHR 可以縮小到資料請求。
- 儲存 `app.js` 後重新整理；需要時勾 Network 的 Disable cache，避免讀到舊檔。
- 起步頁載入 HTML／CSS／JS 是正常 HTTP；「不自動查商品」指的是沒有 `/api/products` 的 Fetch/XHR，不是整個 Network 空白。

## 2. 第一步：連接點擊，先不用 fetch

### 2.1 取得 DOM 物件

對照用的小例子，假設頁面有 `id="message"` 的元素：

```js
const message = document.querySelector('#message');
message.textContent = '文字已改變';
```

- `document` 是目前網頁的文件物件，不是檔案系統的 Documents 資料夾。
- `querySelector('#message')` 依 CSS selector 找第一個符合的元素；`#` 表示 id。
- `message` 保存的是元素物件的參照，不只是原本那段文字。
- `.textContent` 是元素的文字內容，指定新值就更新 DOM 裡的文字。

`querySelector` 找不到時會回 `null`；對 `null` 改 `.textContent` 會出錯。遇到這種錯誤，先核對 id、正在開的頁面及 script 是否正確載入，不先假設後端壞了。

`const` 表示變數不能重新指向另一個值，不表示元素的文字永遠不能改。這與 Java 的 `final` 參照有相似處：參照不可重新指定，不等於物件不可修改。

### 2.2 函式與登記事件

以下假設已取得 `button` 和 `message` 兩個 DOM 物件：

```js
function showClicked() {
  message.textContent = '剛剛按了按鈕';
}

button.addEventListener('click', showClicked);
```

- `function showClicked() { ... }` 定義動作，光是定義還沒執行。
- `showClicked` 不加括號，代表把函式交給事件系統，等點擊再呼叫。
- `showClicked()` 有括號，是現在呼叫它。不要把它誤放成 `addEventListener` 的第二個參數。
- listener 登記一次即可，不要每點一次又新增一個 listener；否則之後可能一次點擊送出多個請求。

這裡的函式是 JavaScript 可以傳來傳去的值，不需要先包成一個 service class。

### 你現在動手

在 `app.js`：

1. 用實際 id 取得載入按鈕與提示元素。
2. 寫一個具名函式，呼叫時只改提示文字。
3. 在檔案外層登記一次 click listener。

先不要停用按鈕、不要接表格、不要寫 HTTP。文字與外觀可以自己決定；不需要照舊版風格。

### 第一步驗收

- 重整後是原本提示。
- 按按鈕後，提示才改變。
- Console 沒有錯誤。
- Network 沒有因這次點擊出現商品請求。

這一步證明你把「事件在哪裡接上」掌握住了，不代表已完成查詢。

## 3. 第二步：發出一次 GET，先讀懂回應

### 3.1 fetch 與 HttpClient 的不同執行時機

你已知道 Angular HttpClient 的 Observable 訂閱後才開始；原生 `fetch` 不同：**呼叫 `fetch` 就開始請求，回傳一個 Promise。**

```js
const pendingResponse = fetch('/api/products');
```

`pendingResponse` 不是商品陣列，而是「這次操作將來成功或失敗的結果」的 Promise。不要直接對它讀 `.items`。

這一站使用 GET，沒有 body、不產生意圖 key、不送出購買。相對位址 `/api/products` 使用目前頁面的協定、主機與埠；不是讀本機 JS 陣列。

### 3.2 用 async／await 表達先後順序

獨立的 GET 概念例子，不含本作業的 DOM 與狀態處理：

```js
async function inspectProducts() {
  const response = await fetch('/api/products');
  console.log('HTTP 狀態', response.status);

  if (!response.ok) {
    throw new Error('HTTP 查詢沒有成功');
  }

  const data = await response.json();
  console.log('JSON 內容', data);
}
```

逐句理解，不必先背 Promise 的全部方法：

1. `async` 讓這個函式內可以使用 `await`，函式本身回傳 Promise。
2. 呼叫 `fetch` 開始請求。
3. `await` 讓這個 async 函式暫停在這裡，等這次 Promise 的結果；不是讓整個瀏覽器停止工作。
4. 取得的 `response` 是 HTTP 回應物件，可讀 `status` 與 `ok`，此時還不是商品資料。
5. `response.json()` 讀取／解析回應內容，也回傳 Promise，所以這裡再等一次。
6. `data` 才是解析後的 JS 值。**JSON 解析成功，仍不代表它一定有你預期的欄位。**

`response.ok` 只在 200～299 為 true。`fetch` 收到 404／500 通常仍會正常取得 Response，不會只因狀態失敗就自動跳進 catch。因此要自己檢查它。

網路層失敗、`throw new Error(...)`，或 `response.json()` 解析失敗，都可能讓這個 async 函式失敗。

### 3.3 try／catch／finally：哪段什麼時候執行？

這裡先用另一個縮小例子看結構，不是作業完整程式：

```js
async function inspectExample() {
  try {
    const response = await fetch('/api/products');
    console.log(response.status);
  } catch (error) {
    console.error('這次操作失敗', error);
  } finally {
    console.log('這次等待已結束');
  }
}
```

- `try`：嘗試執行裡面的工作。
- `catch (error)`：try 內拋出或 await 等到拒絕時，處理失敗。
- `finally`：正常走完或失敗被處理後，都執行共同收尾。**Promise 如果一直沒結束，還不會走到 finally。**

第二個例子故意沒有完整 HTTP／JSON 檢查；真正作業要把上一節的檢查接入。不能因看到 catch，就以為所有 HTTP 失敗已自動處理。

### 3.4 後端資料外層長什麼樣？

直接開 `/api/products` 觀察，或在 Console 展開這次 `data`。本次只消費 `items`，不是把整個回應當陣列：

```json
{
  "context": { "buyerId": 1, "scopeToken": "每次啟動的識別" },
  "items": [
    { "productId": 101, "name": "示範白米", "unitPrice": 80, "availableQuantity": 20 }
  ]
}
```

這是協助閱讀的縮減例子，scope 字串不是可用值，商品數量也不保證只有一筆。**唯一當前 HTTP 契約仍看後端產生的 OpenAPI**；不要把這個例子當另一份規格或把初始價格硬寫在應用裡。

JS 基本存取：

```js
const example = { items: [{ name: '範例商品', unitPrice: 25 }] };
console.log(example.items);          // 陣列
console.log(example.items.length);   // 1
console.log(example.items[0].name);   // 範例商品
```

- `{ ... }` 建立物件；命名的成員稱為屬性。
- `[ ... ]` 建立陣列；第一筆的 index 是0。
- `example.items` 是取屬性，`items.length` 是數量。
- 空陣列沒有第0筆，不要在確認數量前直接讀 `items[0].name`。

本次不使用 context／scope／productId 做送單或儲存；不要為了看到回應有這些欄位，就一併實作舊功能。

### 你現在動手

把第一步的 click handler 逐步改成 async：

1. 先在點擊時 GET，只在 Console 記錄 status。
2. 加入 `response.ok` 檢查，再解析 JSON、記錄 `data`。
3. 加入 try／catch，失敗時 Console 看得到原因，不留下未處理的 Promise 拒絕。
4. 此時仍不要產生表格列。先知道資料在哪一行真正出現。

不要在檔案底下直接呼叫查詢函式，否則開頁就會查；事件登記處也仍傳函式本身。

### 第二步驗收

- 開頁沒有商品 Fetch/XHR；點一下出現一筆 GET，網址是目前同源的 `/api/products`。
- 能區分 Response 的 `status` 與解析後 `data.items`。
- 試著在 `await` 前後加具名 log，觀察等待順序，再刪掉不需要的診斷輸出。
- Console 沒有未處理錯誤。正常狀況的欄位來自回應，而非程式內硬寫。

## 4. 第三步：用資料建立商品列

### 4.1 先有最小辨識，不把格式錯誤說成沒商品

本次需要使用的欄位只有外層 `items` 與每筆的 `name`、`unitPrice`、`availableQuantity`。先用一般 if 檢查，不建框架，也不搬舊版全部 guards。

| 要檢查的事 | 為什麼？ |
| --- | --- |
| 外層不是 null、是物件，且 `items` 是陣列 | 沒有清單欄位不等於查到空清單 |
| 每筆是可讀屬性的物件 | 不能直接對 null 或其他值取商品欄位 |
| 名稱是字串，去掉頭尾空白後不是空的 | 不顯示沒有名稱的「商品」 |
| 單價是正整數 | 不拿字串、小數或無效值當金額 |
| 可用量是非負整數，允許0 | 缺貨可列出；負數或字串不是有效件數 |

本次不依 productId 選取／送單，不驗未使用的 scope，也不要求拒絕新增的未知欄位。後端是 Java int，但這裡先限定上表需要的可用值，不為回應每個欄位增加一套前端業務規則。

會用到的 JS 工具，先看獨立數值例子：

```js
console.log(typeof '白米' === 'string');  // true
console.log('  白米  '.trim());          // 白米
console.log(Array.isArray([]));          // true
console.log(Number.isInteger(80));       // true
console.log(Number.isInteger('80'));     // false，不自動把字串變成數字
```

- `===`／`!==` 比較值，不做寬鬆的自動轉型。
- `&&` 是而且，`||` 是或者，`!` 是反相；遇到第一個就能確定的結果會短路，不再求值後面的式子。
- `typeof null` 在 JS 也是 `'object'`，所以先排除 null，不能只驗 typeof。
- `.trim()` 只能在確定是字串後呼叫。
- `Number.isInteger` 已會拒絕 `NaN`、無限大與小數，再自行判斷正數或可為0。

先把回應完整檢查過，再開始畫列；任一必要欄位錯誤，整次顯示失敗，不悄悄略過壞商品，也不把 undefined 改成空陣列掩蓋錯誤。

可以寫一個具名的檢查函式；它只檢查資料並回傳結果或拋出明確錯誤，不順便改 DOM 或再 GET。**這是小函式分工，不是要求建立 service／Flow 類別。**

### 4.2 逐筆處理陣列

先用一個和商品無關的例子：

```js
const labels = ['第一筆', '第二筆'];
for (const label of labels) {
  console.log(label);
}
```

`for...of` 每次拿一個陣列元素，放進這次迴圈的 `label`。把它換成有效的商品陣列後，每次的變數就是一個商品物件；不是每次迴圈再查後端。

### 4.3 建立元素、填文字、接到頁面

以下只示範一列的一個儲存格，假設你已取得 `tbody`：

```js
const row = document.createElement('tr');
const cell = document.createElement('td');
cell.textContent = '示範文字';
row.append(cell);
tbody.append(row);
```

`createElement` 先建立尚未接到畫面的元素物件；`append` 把它接到父元素下。每筆商品需要建立自己的 row 及三個 cell，不要所有商品一直重用同一個 row，否則 append 只是移動同一個節點。

作業要把 `'示範文字'` 換成這筆回應的名稱，另外建立價格與數量儲存格。可以用 template literal 組顯示文字：

```js
const amount = 25;
const label = `NT$ ${amount}`;
```

反引號與 `${...}` 用來插入變數；不是單引號包起來就會自動代換。

後端名稱也當普通文字：使用 `textContent`，不要把它拼成 `innerHTML`。例如名稱含 `<strong>`，應顯示該文字，不讓回應內容被瀏覽器解讀成 HTML。

### 4.4 清舊內容與顯示／隱藏

```js
tbody.replaceChildren();  // 移除原本子節點，不是刪除tbody本身
table.hidden = true;      // 隱藏整張表格
button.disabled = true;   // 停用按鈕
```

改為 false 就恢復顯示或啟用。布林屬性用 true／false，**不要寫 `'false'` 字串**。

若 CSS 對 table 指定強制 display，要留意是否覆蓋 hidden；這份起步 CSS 沒有改 table 的 display，先保持這種簡單接法。

不用一次抽一組通用 renderer／狀態管理器。可以先用幾個具名小函式分清「辨識資料」「顯示列」「處理點擊」，等真的看見重複或難讀再調整。

## 5. 把三步組合，補完整操作狀態

這是目前 `loadProducts()` 的操作順序，可以用來對照程式，不是要求重新手寫整段：

1. 點擊函式開始：停用按鈕、移除舊列、隱藏表格、提示載入中。
2. try 中：GET、檢查 HTTP、解析 JSON、辨識消費欄位。
3. 辨識成功後：
   - items 為空：只顯示空資料提示，表格保持隱藏。
   - 有資料：逐筆建列、顯示表格，提示本次筆數或成功。
4. catch 中：顯示安全明確的錯誤提示，表格保持隱藏；Console 可記原錯誤供自己定位。
5. finally 中：恢復按鈕。

把第0節那張行為表逐列走過，確認不是只做 happy path。

### 幾個容易誤認的地方

- **async 不等於自動重試。** 呼叫事件一次仍只應有一次 fetch。
- **finally 不等於立即恢復。** Promise 尚未結束，它還不會執行；沒有自訂逾時是本輪已選的限制。
- **按鈕停用不是後端授權。** 只是讓這個頁面同時間不接受再次點擊；這一站只有 GET，沒有購買。
- **資料不是自動更新畫面。** JS 要明確改提示、建立／移除節點；這次不是 signal／Angular template。
- **重新整理不是清 DB。** 原頁面 JS 記憶體不延續，新頁面重新執行，所以回到尚未載入；商品仍在後端。
- **另一個分頁不是同一份頁面物件。** 本輪不做同步；兩頁各自查同一個後端，可以取得相同資料，但不代表共用同一個 JS 陣列。

起步時的「按鈕尚未接上」說明已由使用者移除。畫面、目前程式與文件應反映相同狀態，不讓過期提示誤導後續閱讀。

## 6. 瀏覽器驗收，不先搭新測試工具鏈

### 6.1 初始與正常查詢

1. DevTools → Network，選 Fetch/XHR，清掉舊紀錄後重整。
2. 確認沒有商品 API 請求，提示是尚未載入。
3. 點一次，確認一筆 GET `/api/products`，檢查 status、Response 的 items。
4. 畫面列數／名稱／價格／可用量對得上這次回應。
5. 再查一次，不累加重複列；改一個顯示格式，能指出自己改了哪段 DOM 程式。

Network 中先前手動開過 API 的紀錄，不能當成這次按鈕真的發了請求；以 Initiator／時間和目前頁面一起核對。

### 6.2 等待中按鈕與提示

在 Network 的 throttling 選單選較慢的網路設定，再點載入，觀察載入提示、舊列移除與按鈕停用。完成後恢復 No throttling；不要因本機回應很快，就假定 loading 程式一定沒有執行。

### 6.3 請求失敗

可在 Chrome／Edge DevTools 使用 Network request blocking，只封鎖商品 API 的 URL，頁面本身照常載入。點載入應顯示錯誤並恢復按鈕；驗完移除規則。

另一個簡單方式是暫時把自己 app.js 的查詢 URL 改成不存在的 `/api/products-missing`，觀察 404 是否被 `response.ok` 檢查擋下，再立即改回。這只改你練習的前端，不必停後端、改 CORS 或動 DB。

如果只靠網路阻擋測過 catch，仍要留意那沒有單獨證明非2xx的 HTTP 分支；404 對照有不同用途。

### 6.4 空資料與格式錯誤：用本機回應覆寫，不改 DB

初始合成資料通常有商品，不要為了測空畫面去 DELETE 商品或改 migration。Chrome／Edge 的 DevTools **Local Overrides** 可以在自己的瀏覽器用本機檔案代替回應內容：

1. 先完成一次正常 GET，在 Network 找到它。
2. 右鍵該 request → **Override content**（不是只改 header）。首次依提示選一個專用本機資料夾並允許存取；不要選 backend、DB 或把它當專案相依。
3. 在 Sources → Overrides 編輯回應檔並保存。
4. 重整頁面，再按載入；初版不會自己 GET。在新 request 的 Response 核對覆寫標記與內容，再看畫面。
5. 每次只改一種資料，分別測下面三項。

| 本機覆寫內容 | 期望畫面 |
| --- | --- |
| `{ "items": [] }` | 合法空清單，沒有可售商品 |
| `{ "items": [{ "name": "測試商品", "unitPrice": "80", "availableQuantity": 2 }] }` | 價格是字串，資料錯誤，不是空清單 |
| `{` | JSON 語法錯誤，查詢失敗 |

這些是本機測試輸入，不是假裝後端真的回過這些內容；也不證明 HTTP 500 的行為。內容覆寫不要當成可以直接改 status code 的功能。

測完取消 Sources → Overrides 的 **Enable Local Overrides**，必要時移除自己建立的覆寫檔，再發一次 GET 確認恢復真資料。覆寫會保留在本機設定／檔案，不能忘記還原後卻誤以為後端資料變了。

選單名稱與位置會隨瀏覽器版本不同，可依 [Chrome 官方 Local Overrides](https://developer.chrome.com/docs/devtools/overrides) 核對；這是開發工具的測試能力，不是應用要實作的 localStorage／sessionStorage。

## 7. 完成這一站，應能自己解釋什麼？

不必默寫所有 API 名稱，對著自己的 app.js 指得出以下位置即可：

- 哪裡取得 DOM 物件、哪裡只登記一次事件？
- 哪一行開始真正的請求，哪一行才拿到解析後資料？
- 為什麼 404 不會只因 fetch 而自動變成失敗？
- 何時清掉舊內容、如何用一筆商品建立一列？
- 為什麼 malformed JSON／缺少 items 不等於沒有商品？
- 按鈕在哪裡停用與恢復，為什麼請求一直不結束還不會恢復？
- 能自己修改一個顯示欄位或提示，不依賴助理重寫整個檔案。

卡住時可以提供：你正在做哪一步、目前那段 JS、預期畫面、Console 錯誤或 Network status。不要貼整份 DB、環境檔或任何真實資料。

**「按鈕能查到商品」與「你能解釋並修改它」是兩項驗收。** 這一站完成後再討論下一站，不自動加購買、恢復或 Angular 重寫。

## 8. 第一站完成範圍與驗證界線

已完成：點擊才 GET、名稱／價格／可用量顯示、必要欄位辨識、整份拒絕無效清單、loading／empty／error，以及按鈕停用／恢復與舊資料清除。仍只有幾個具名函式與 DOM 操作，沒有新增框架或其他業務功能。

證據分開記錄：

- 起步環境曾以自有後端、暫存 DB／隨機埠驗證靜態檔與真商品 API 同源，正常停機、零購買／保留。
- 使用者在瀏覽器成功查詢，並回報已理解 document／DOM 的基本流程。
- AI 補齊既定負向行為後，針對實際 `app.js` 的18項記憶體 DOM／fetch 檢查通過，包括等待、空資料、錯欄位、混合壞資料、HTTP／網路／JSON失敗、不留舊列與重複查詢不累加。

18項是替身檢查，不是18條真瀏覽器案例；未重新驗證所有排版或瀏覽器情境，也未新增永久測試工具鏈或 hosted CI。第6節保留手動驗收方法供需要時使用，不因這一站結束就把未做的驗證標成通過。

本階段到此收尾，不自動新增購買、恢復或 Angular 重寫。掌握原理後使用 AI 處理已確認的實作細節合理，不以全手寫作為完成條件；既有 Angular／後端的測試亦不能代替個人的理解。

## 9. 只用到的官方參考

有疑問再查，不要求先讀完整個 JavaScript 語言手冊：

- [MDN：querySelector](https://developer.mozilla.org/en-US/docs/Web/API/Document/querySelector)
- [MDN：addEventListener](https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener)
- [MDN：async function](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function)
- [MDN：Using Fetch](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch)
- [MDN：textContent](https://developer.mozilla.org/en-US/docs/Web/API/Node/textContent)
- [MDN：replaceChildren](https://developer.mozilla.org/en-US/docs/Web/API/Element/replaceChildren)
- [Chrome DevTools：Local Overrides](https://developer.chrome.com/docs/devtools/overrides)

本教材的框架選擇與功能範圍來自重新確認的共識；上面的語法例子不是舊 Angular 程式的縮寫，也不隱含要恢復舊版所有功能。
