# Angular 學習地圖：已走過的路與接下來的主題

這份地圖回答三件事：**走過哪些站、剩下哪些主題、它們彼此依賴什麼。** 它不是關卡表：你可以跳讀、回查，讀的速度由你決定；程式是否實作、什麼時候實作，由你另外決定。

> **狀態聲明（2026-12-24）：** 這是教學與規劃文件，文件本身不改程式。測試設施（vitest、jsdom、`ProductsApi` 的 service 測試）是同一分支上另外的提交，說明見 [angular-test-and-config.md](angular-test-and-config.md)。文中所有「未來增量」都**尚未決定要做**，只是把選項與判斷方式先攤開。

連續的主線教材見 [Angular 主線教材：四個延伸主題](angular-mainline-topics.md)。

## 1. 為什麼改成「教材批次交付、程式增量實作」

先前每讀完一站才給下一站教材，原因是想控制份量、對照實際程式、吸收你的取捨。這些理由仍然成立，但它們適合用來**控制實作範圍**，不需要用來限制閱讀。

| 兩件事 | 怎麼處理 |
| --- | --- |
| 看教材 | 一次給完整的路線與章節，你自己決定讀哪段、讀多快 |
| 改程式 | 仍然一次一個完整行為：先有可編譯的骨架，再補完整行為，驗證過才算完成 |

這兩件事分開以後，教材可以提前說明「為什麼現在要學這個」，也不會因為教材已經寫好，就催著你立刻實作。

## 2. 已完成的 5 站

| 站 | 主題 | 教材 | 現在在程式的哪裡 |
| --- | --- | --- | --- |
| 1 | Plain JavaScript 商品查詢：fetch、DOM、非同步 | [plain-javascript-products.md](plain-javascript-products.md) | `frontend-plain/` |
| 2 | Angular 最小查詢：component、signal、template、HttpClient | [angular-products.md](angular-products.md) | `frontend/src/app/app.ts`、`app.html` |
| 3 | 每列數量與 computed 小計：原生 `validity`、來源與推導 | [angular-quantity-subtotal.md](angular-quantity-subtotal.md) | `app.ts` 的 `rows`、`subtotal` |
| 4 | 父子元件：`input()` 向下、`output()` 向上 | [angular-components.md](angular-components.md) | `quantity-field.ts` |
| 5 | service 與 DI：責任切分、Promise 錯誤契約 | [angular-products-service.md](angular-products-service.md) | `products-api.ts` |

另有 [讀懂本專案的 Angular 前端](angular-frontend.md)，是追讀 `frontend-legacy/` 完整購買流程用的，不在這條線上。

目前 `frontend/` 的結構：

```text
App（畫面狀態：message／loading／products／quantityInputs；推導：rows／subtotal）
 ├─ ProductsApi（取得資料並辨識回應；不持有畫面狀態）
 └─ QuantityField × N（一格數量輸入，回報普通快照）
```

## 3. 還沒學的主題：現況、依賴與順序

下面的「四個延伸主題」就是主線教材的四章。先前規劃的第五個主題 service／DI 已經是第 5 站，不再重複。

| 主題 | 與已完成內容的關係 | 現在程式裡的對應 | 新版目前有沒有 |
| --- | --- | --- | --- |
| 非同步與錯誤延伸 | **延伸**：第 5 站第 7 節講過 Promise／Observable 與拒絕契約 | `loadProducts()` 的 `try／catch／finally` | 有基本流程；沒有取消、逾時、重試 |
| 資料與表單（Forms） | **延伸**：第 3 站講過原生 `validity`，第 5 站講過回應辨識 | `QuantityField` 的原生約束與快照 | 沒有 `@angular/forms` |
| 測試 | **全新** | `products-api.spec.ts` | **已加入最小設施**（2026-12-24）：test target、vitest、jsdom、`ProductsApi` 的 12 項 service 測試；尚無元件測試與真瀏覽器測試。說明見 [angular-test-and-config.md](angular-test-and-config.md) |
| 狀態與流程延伸 | **延伸**：第 2、3 站講過 signal 與 computed | `message`、`loading`、`products`、`quantityInputs` | 有，但同步靠手動 |

### 依賴與觸發條件

這條學習線的目標，是讓新版 `frontend/` 長到接近 `frontend-legacy/` 的規模。所以主題不是排成固定關卡，而是**等對應的功能出現，問題才是真的**才做：

```text
測試 ──→ 已完成最小設施；之後每個增量先寫測試契約（TDD）
非同步與錯誤延伸 ┐
狀態與流程延伸   ┴─→ 共用觸發：第二個載入來源，或請求帶參數（例如門市待揀的分頁與選取）
Forms ──→ 觸發：確認頁、多欄位、跨欄位規則（例如購買流程）
```

- **測試先於其他主題**：它們都會「改既有行為的結構」，沒有永久測試時只能靠暫存腳本與手動確認。
- 非同步與狀態是同一件事的兩面，**共用同一個觸發條件**，到時一起評估。
- 目前 `loadProducts()` 沒有第二個觸發來源，請求也沒有參數，所以競態保護、單一查詢狀態、`quantityInputs` 殘留處理**都決定現在不做**（2026-12-24，見主線教材第一、四章的「決定與觸發條件」）。逾時與重試也決定不做。
- 想往 legacy 的方向長，兩條功能線會依序觸發這些主題：門市待揀（唯讀清單、分頁、選取）與購買（數量、確認、送出、恢復）。細節見主線教材第五節。

## 4. 增量切片的做法

| 主題 | 狀態 |
| --- | --- |
| 測試 | 已完成：`ProductsApi` 的 service 測試與工具鏈 |
| 非同步與錯誤、狀態與流程 | 等「第二個載入來源或請求帶參數」；觸發時先寫測試契約再實作 |
| Forms | 等確認頁等需求；要新增 `@angular/forms` 相依，屬於相依與設計變更 |

每一個切片都要符合現有原則：**先寫失敗的契約測試（TDD），再做最小實作**；一次一個完整行為，驗證過才算完成。

## 5. 這條線刻意不做什麼

- 不把 Router、RxJS 全部運算子、NgRx 等排成關卡。主線只談**目前程式遇到的問題**。
- 不為了「更完整」新增套件或功能；教材可以解釋選項，是否採用要你明確決定。
- 不重寫第 1～5 站。需要時新教材用連結回到舊章節，不重複內容。

## 6. 怎麼使用

1. 先讀這份地圖，決定想往哪個主題走。
2. 主線教材每章都有「現況 → 問題 → 選項與取捨 → 對應增量（現在不做）」，可以單章跳讀。
3. 想實作時，先決定要長出哪個功能；我們先討論取捨並寫成測試契約，確認測試失敗，再做最小實作並驗證。

## 官方參考

- [Angular：Forms 總覽](https://angular.dev/guide/forms)
- [Angular：HttpClient 請求、型別與錯誤](https://angular.dev/guide/http/making-requests)
- [Angular：建立與使用 service](https://angular.dev/guide/di/creating-and-using-services)
