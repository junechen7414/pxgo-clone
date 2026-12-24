# Angular 主線教材：四個延伸主題

這份教材接在 [第 5 站 service 與 DI](angular-products-service.md) 之後，一次講完四個主題。**你可以單章跳讀，也可以只讀地圖。** 先讀 [學習地圖](angular-learning-map.md) 會更清楚各章的位置與依賴。

> **狀態聲明（2026-12-24）：**
> - 原本是純教學文件；**第三章的最小測試設施之後已實作**（見 [測試工具與 angular.json 逐項說明](angular-test-and-config.md)）。第 3.1、3.6、3.7 節描述的是**實作前**的狀態，其餘章節仍未改任何程式。
> - 文中的程式片段是**概念示意**，沒有經過編譯，不是可直接貼上的實作目標；真要實作時會另做可編譯的骨架。
> - 引用「現在的程式」的地方，已對照 2026-12-24 的 `main`（`65d5630`）原始碼。
> - 每章最後的「對應增量」都是**候選**，尚未決定要做。

四章的共同結構：**現況（程式現在怎麼寫）→ 問題（什麼情況下會出事）→ 選項與取捨 → 對應增量（現在不做）。**

---

## 第一章　非同步與錯誤延伸

### 1.1 現況：一次手動查詢

[`app.ts`](../../frontend/src/app/app.ts) 的 `loadProducts()`：

```text
按鈕點擊
  → loading=true；清空 products 與 quantityInputs；message='載入中…'
  → await productsApi.load()
  → 成功：products.set(...)；message=成功／空清單
  → 失敗：message='載入失敗，請稍後再試。'
  → finally：loading=false
```

第 5 站已經講過：失敗要讓 Promise 拒絕，不能回傳 `[]`（見 [第 7 節](angular-products-service.md#7-promiseobservable與錯誤只把熟悉的路徑移到合適位置)）。這章接著問：**如果請求不只一個、或等很久，會發生什麼？**

### 1.2 為什麼現在是安全的，以及這份安全放在哪裡

[`app.html`](../../frontend/src/app/app.html) 的按鈕是 `[disabled]="loading()"`。請求進行中使用者按不到第二次，所以**現在不會有兩個請求同時存在**。

要注意的是：**這份保護在 template，不在 `loadProducts()` 這個方法裡。** 方法本身沒有任何「已經有請求在跑」的判斷。只要未來多一個觸發來源（自動重試、輪詢、切換門市、別的元件呼叫），這個前提就消失了。

### 1.3 問題：競態（race）

與 Spring 對照：兩個執行緒各自發出請求，**後完成的那個覆蓋共用狀態**，而不是後發出的那個。

```text
t0  請求 A 發出（慢）
t1  請求 B 發出（快）
t2  B 回來 → products = B 的結果        ← 這是使用者要的最新結果
t3  A 才回來 → products = A 的結果      ← 舊資料把新資料蓋掉
```

HTTP 不保證回應順序。這種錯誤很難在開發時重現（本機後端太快），上線後才偶發。

### 1.4 選項與取捨

| 作法 | 做法 | 優點 | 代價 |
| --- | --- | --- | --- |
| A. 方法層「進行中就忽略」 | 方法入口檢查 `loading()`，已在跑就直接 return | 最簡單；保護不再只靠 template | 使用者無法「改要最新」；只解決同時存在，不解決「想取代舊請求」 |
| B. 序號（最新者勝） | 每次呼叫遞增序號，回來時序號不是最新就丟棄結果 | 舊回應不覆蓋新結果；不需改 Observable | 舊請求仍在跑，浪費頻寬；要小心 `finally` 不要誤關新請求的 loading |
| C. 取消舊請求 | 保持 Observable，用取消語意（如 `switchMap`、`takeUntilDestroyed`）讓新請求取代舊請求 | 真正停止舊請求；元件銷毀時也能一併停止 | 要改 `firstValueFrom` 的寫法，引入訂閱管理；學習成本最高 |

第 5 站的 `firstValueFrom` 訂閱後**沒有取消路徑**：一旦呼叫就會等到第一個值或錯誤。教材當時已註明「沒有新增訂閱管理、取消、重試或逾時」，所以選項 C 需要改變這個選擇，不是順手加一行。

序號（選項 B）的概念示意：

```ts
// 概念示意：未編譯，不是實作目標
private latestRequest = 0;

async loadProducts(): Promise<void> {
  const requestId = ++this.latestRequest;
  // ... 開始載入
  try {
    const products = await this.productsApi.load();
    if (requestId !== this.latestRequest) return; // 已有更新的請求，丟棄這份舊結果
    // ... 套用結果
  } catch (error) {
    if (requestId !== this.latestRequest) return;
    // ... 顯示失敗
  } finally {
    if (requestId === this.latestRequest) this.loading.set(false);
  }
}
```

注意 `finally` 也要判斷序號，否則舊請求結束時會把新請求的 loading 關掉。**這正是「看起來只多三行，其實要想清楚每個出口」的例子。**

### 1.5 元件銷毀後才回來的回應

對一個已銷毀的元件寫 signal 通常不會出錯，但請求仍白白完成。目前只有一個根元件、不會被銷毀，所以現在不是問題；一旦有 Router 或條件顯示的元件，才需要考慮。這是選項 C 的另一個理由，而不是現在就要做的事。

### 1.6 逾時與重試

- Angular 的 `HttpClient` **沒有預設逾時**。網路卡住時，畫面會一直停在「載入中…」且按鈕被停用。
- **GET 重試通常是安全的**（沒有副作用）；**POST 重試不一定安全**（可能重複建立）。`frontend-legacy/` 的購買流程就是為了這件事：逾時 15 秒、**不自動重試**，用同一把 key 讓使用者手動確認，詳見 [legacy README 的「回應遺失或重新整理」](../../frontend-legacy/README.md#回應遺失或重新整理)。
- 目前新版只有 GET 查詢，並刻意「不自動重試」，這是範圍決定，不是遺漏。

### 1.7 錯誤要分到多細？

現在所有失敗都顯示同一句「載入失敗，請稍後再試。」。這樣夠用，因為對使用者而言可做的動作只有「再按一次」。

何時才值得分類：失敗類型會**導致不同動作**時，例如網路中斷（可重試）、伺服器錯誤（稍後再試）、回應格式錯誤（重試也沒用，應通報）。沒有不同動作就不必分，否則只是增加分支與測試。官方對未處理錯誤的建議見 [Unhandled errors in Angular](https://angular.dev/best-practices/error-handling)。

### 1.8 對應增量（候選，現在不做）

**切片：** `loadProducts()` 對「過期回應不得覆蓋新結果」有明確保護。

- 先決定選項 A、B、C 哪一個，以及這個保護是否需要有第二個觸發來源才有意義（目前沒有，所以也可以決定「暫不做」）。
- 驗證方式：用可控制延遲的假 API，讓第一個請求比第二個晚回，確認畫面是第二個的結果、loading 狀態正確、按鈕狀態正確。這種驗證在目前沒有永久測試時只能用暫存腳本，與第三章連動。

---

## 第二章　資料與表單（Forms）

### 2.1 現況：原生約束加子元件快照

[`QuantityField`](../../frontend/src/app/quantity-field.ts) 用原生 `<input type="number">` 的 `min`、`max`、`step`、`required`，讀 `validity.valid` 與 `valueAsNumber`，向父層回報普通快照 `{ raw, quantity, error }`。詳見 [第 3 站第 16 節](angular-quantity-subtotal.md#16-2026-12-20讓原生約束真正接手驗證)。

新版的 [`package.json`](../../frontend/package.json) **沒有** `@angular/forms`；沒有用任何 Angular 的表單系統。

### 2.2 Forms 系統到底解決什麼

它不是「讓 input 能運作」，而是把這些事集中管理：

| 能力 | 意思 |
| --- | --- |
| 欄位狀態 | 是否被碰過（touched）、是否改過（dirty）、是否有效 |
| 集中驗證 | 規則寫在一處，不散在事件處理與 template |
| 跨欄位規則 | 例如「總數量不得超過某個上限」「兩個欄位至少填一個」 |
| 提交流程 | 提交中、提交失敗、避免重複提交 |
| 非同步驗證 | 例如到後端查名稱是否重複 |

**對照現在的需求：** 每列只有一個數量欄位，規則是 min／max／step／required，原生約束已涵蓋。上面五項裡，目前**一項都沒有真的需要**。

### 2.3 Angular 現在有幾套

依官方文件，Angular 有三套彼此並存的表單系統：

| 系統 | 官方說明的定位 |
| --- | --- |
| Template-driven forms | 以 template 為主的簡單表單 |
| Reactive forms（含 [strictly typed](https://angular.dev/guide/forms/typed-forms)） | 以程式建模的表單，成熟、型別化 |
| Signal Forms | 以 signal 為基礎；Angular v21 起提供，包含在 `@angular/forms`，由 `@angular/forms/signals` 匯入；v22 的官方文件導覽標為 **New** |

官方的 Signal Forms 概觀寫到：它**適合以 signals 為主的新應用**；已經使用 Reactive Forms 的應用，Reactive Forms「仍是穩健的選擇」。

**這份教材不替你下結論該選哪一套。** 本專案已是 signal 為主，所以 Signal Forms 概念上相近；但它的穩定程度與 API 細節，採用前請以 [官方 Signal Forms 概觀](https://angular.dev/guide/forms/signals/overview) 與 [比較頁](https://angular.dev/guide/forms/signals/comparison) 的當時內容為準，我沒有在本專案實際跑過它。

### 2.4 兩個「驗證邊界」不要混在一起

第 5 站講過 TypeScript 型別不驗證網路回應，所以 `ProductsApi` 有執行期辨識。**表單驗證是另一個邊界：**

| 邊界 | 擋的是什麼 | 現在誰負責 |
| --- | --- | --- |
| 回應邊界 | 後端回來的資料格式是否可信 | `ProductsApi` 的 `readProducts` |
| 輸入邊界 | 使用者輸入是否合規 | 原生 `validity` ＋ `QuantityField` |

引入 Forms 後，驗證規則會搬進 Forms 系統；**但回應邊界仍然需要**，Forms 不會替你檢查後端回應。常見錯誤是以為「前端有 Forms 驗證了，後端回應就可以信任」。

### 2.5 何時才值得採用

出現下列任一情況再評估，而不是先裝起來：

1. 有**確認頁**或提交流程（多個欄位要一起驗證、一起提交）。
2. 需要**跨欄位規則**（例如買方資訊、總額上限）。
3. 需要表示 touched／dirty 以決定何時顯示錯誤。
4. 欄位數量由資料決定（例如每個商品一列、需要成組管理），而且逐列手動保存快照開始失控。

採用要新增 `@angular/forms` 相依並改寫 `QuantityField` 的資料流，屬於**相依與設計變更**，必須由你明確決定。

### 2.6 對應增量（候選，現在不做）

**切片：先不做。** 在出現確認頁之類的需求前，現有的原生約束加快照就是對的選擇。真的需要時再開一個專門評估的增量：先在隔離環境用最小例子比較兩套方式，再決定採用。

---

## 第三章　測試

### 3.1 現況：新版沒有永久測試（實作前；已於 2026-12-24 補上，見 [說明文件](angular-test-and-config.md)）

- [`frontend/package.json`](../../frontend/package.json) **沒有** `vitest`、`jsdom`、`test` script；`angular.json` 也沒有 test target。
- 第 5 站的「21 項畫面回歸」是**暫存腳本**，用假 API 與 Chrome headless 跑，**沒有進 repo**，也不會在 CI 重跑。
- 舊版 `frontend-legacy/` 有完整測試：`ng test` 使用 Vitest 與 jsdom，161 項前端測試加 3 項 Chromium E2E，另有真後端 HTTP 整合檢查。

所以新版現在的狀態是：**程式有被驗證過，但驗證不能重複執行。** 一旦重構（第一章與第四章都會），就只能再寫一次暫存腳本。

### 3.2 這個 App 有哪幾層可以測

| 層次 | 驗什麼 | 常用工具 | 本專案的實例（legacy） |
| --- | --- | --- | --- |
| 純函式 | 辨識、計算的輸入輸出 | 單純的 `expect` | `readProducts` 這類函式 |
| service ＋ 假 HTTP | 請求有沒有發、回應如何轉換、失敗是否拒絕 | `HttpTestingController` | [`purchase-api.spec.ts`](../../frontend-legacy/src/app/purchase/services/purchase-api.spec.ts) |
| 元件 | template 綁定、事件、`input()`／`output()` | `TestBed` | `purchase-page.spec.ts` 等 |
| 真瀏覽器 | 端到端行為、真排版 | Playwright | `frontend-legacy/e2e/` |
| 真後端契約 | 前端能否辨識真實回應 | 自訂 HTTP gate | `frontend-legacy` 的 `test:integration` |

**層次越上面越接近真實，也越慢、越難定位失敗原因。** 好的組合是：大量便宜的下層測試，加少量昂貴的上層測試，各自驗不同的風險。

### 3.3 看一個真實的 service 測試

legacy 的 `purchase-api.spec.ts` 開頭是這樣設定的（摘錄自該檔實際內容）：

```ts
TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
api = TestBed.inject(PurchaseApi);
http = TestBed.inject(HttpTestingController);
// 每個案例後執行：afterEach(() => http.verify());
```

之後的每個案例都是同一個節奏：

```text
Arrange：呼叫 service，訂閱結果
Act：    http.expectOne('<url>').flush(<假回應>)
Assert： 檢查結果是成功還是錯誤
```

`http.verify()` 會確認**沒有多出來的、未被預期的請求**。對應到第 5 站的契約，就是「建構時零請求、一次 load 只一次 GET」。

### 3.4 好的測試問的是「契約」，不是「實作」

以 `ProductsApi` 為例，值得驗的是第 5 站已經寫下的契約：

| 契約 | 測試要證明什麼 |
| --- | --- |
| 成功回傳整份有效清單 | 正常回應轉成 `Product[]` |
| 空清單是成功，不是錯誤 | 回 `[]` 並且**不是** rejection |
| 格式不符整份拒絕 | 缺欄位、重複 ID、空白名稱、負可用量等，Promise 拒絕 |
| HTTP／JSON 失敗拒絕 | 500、非 JSON 都拒絕，不回 `[]` |
| 每次 `load()` 重新請求 | 兩次呼叫兩次 GET，不讀快取 |

這些就是第 5 站那 21 項回歸裡「service 層」的部分。把它們改成永久的 service 測試，**比每次手動跑瀏覽器便宜得多**。

### 3.5 替身的邊界：測到的是什麼、沒測到的是什麼

`HttpTestingController` 的回應是**測試自己寫的**。它證明「前端對這份假回應的處理正確」，**不證明真後端真的回這個格式**。這是兩種不同的證據：

- 契約是否一致 → 要靠真後端的整合檢查（legacy 已有 `test:integration`）。
- 畫面行為是否正確 → 要靠元件測試或瀏覽器測試。

第 5 站的回歸腳本同樣是「假 API ＋ 單一瀏覽器」，所以文件才特別註明限制。**不要因為測試全綠，就說「已確認和後端一致」。**

### 3.6 加測試要做的決定（屬工具鏈變更）

要讓新版有永久測試，至少要做這些，每項都會動到 repo：

1. 新增 `vitest`、`jsdom` 相依（legacy 已使用，可沿用同版本）。
2. 在 [`angular.json`](../../frontend/angular.json) 加 test target，並加 `test` script。
3. 決定測試檔放哪裡（legacy 是「測試隨被測檔案放置」）。
4. 把 `pnpm --dir frontend test` 接進 CI 的 [`frontend-ci.yml`](../../.github/workflows/frontend-ci.yml)。

另外目前前端使用 pnpm，且 `pnpm-workspace.yaml` 把依賴的 install scripts 明確設為不批准；新增相依後需確認不會因此要求新的 build script 決定。

**所以第一個測試增量應該是「建立測試設施加一個最小的 service 測試」**，而不是一口氣補完所有測試。

### 3.7 對應增量（候選，現在不做）

**切片：** 為 `ProductsApi` 加永久的 service 測試（對應 3.4 的五項契約）。

- 完成條件：`pnpm --dir frontend test` 能在乾淨環境執行並通過；CI 有對應步驟；`ng build` 不受影響。
- 驗證方式：除了測試通過，也要**故意讓一個契約失敗**（例如暫時讓 `load()` 在錯誤時回 `[]`）確認測試會變紅，證明測試真的有在檢查。

---

## 第四章　狀態與流程延伸

### 4.1 現況盤點

[`app.ts`](../../frontend/src/app/app.ts) 目前有這些狀態：

| 種類 | 內容 | 誰改變它 |
| --- | --- | --- |
| 來源（保存） | `products` | `loadProducts()` |
| 來源（保存） | `quantityInputs` | `setQuantity()`、`loadProducts()`（清空） |
| 畫面狀態（保存） | `message`、`loading` | `loadProducts()` |
| 推導（computed） | `rows`、`subtotal` | 自動，由來源算出 |

第 3 站的原則是：**能推導的就推導，不要再保存一份。** `rows` 與 `subtotal` 符合這個原則。這章看的是**不能推導、必須保存的那幾個**，是否彼此一致。

### 4.2 風險一：`message`、`loading`、`products` 要手動同步

`loadProducts()` 在不同時間點分別設定這三個值：

```text
開始：loading=true,  products=[],   message='載入中…'
成功：loading=false, products=資料, message='載入成功…／目前沒有…'
失敗：loading=false, products=[],   message='載入失敗…'
```

這是**三個獨立 signal，靠程式碼紀律同步**。只要某個出口漏設一個，就會出現不合法組合，例如 `loading=false` 但 `message` 仍是「載入中…」。目前正確，因為只有一個函式在改它們，且有 `try／catch／finally` 兜底；一旦多一個改變來源（第一章的競態保護就是），出錯機會就變多。

### 4.3 選項：把互斥狀態合成一個值

「載入中、成功、空清單、失敗」其實**一次只會是其中一種**。與其用三個 signal 拼湊，不如用一個**互斥的狀態型別**：

```ts
// 概念示意：未編譯，不是實作目標
type ProductsState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; products: Product[] }   // 空陣列代表「空清單」
  | { status: 'error' };

readonly state = signal<ProductsState>({ status: 'idle' });
readonly loading = computed(() => this.state().status === 'loading');
readonly message = computed(() => { /* 由 state 推導 */ });
```

好處：**不合法的組合在型別上就無法表達**（例如「loading 時還有 products」），`loading` 與 `message` 變成推導，不再需要同步。

代價：template 與測試要跟著改；要想清楚「空清單」是 `ready` 的一種還是獨立狀態；以及這是否讓簡單流程變複雜。**這不是必做的最佳實踐**，只在不同步已經造成實際問題或風險時才值得。

### 4.4 風險二：`quantityInputs` 是另一份獨立保存

`quantityInputs`（以 `productId` 為 key）與 `products` **是兩份獨立的資料**，目前靠 `loadProducts()` 第 51 行手動清空來保持一致：

```text
this.products.set([]);
this.quantityInputs.set({});   ← 如果忘記，舊 productId 的數量會殘留
```

若未來有第二個地方會替換 `products`（例如依門市切換、局部更新），而沒有同步清空，**使用者之前輸入的數量會沿用到新商品清單**，而且小計可能悄悄算錯。

| 作法 | 說明 |
| --- | --- |
| 維持現狀 | 只有一處替換 `products`，由 `loadProducts()` 負責清空；簡單、現在正確 |
| 綁在同一個快照 | 把數量輸入放進「本次查詢結果」裡，整份一起替換，不可能殘留 |
| 推導時過濾 | `rows` 只取 `products` 中存在的 `productId` 的輸入，殘留值也不會影響結果 |

### 4.5 何時推導、何時保存

| 問題 | 答案 |
| --- | --- |
| 這個值能由其他值算出來嗎？ | 能 → `computed`，不要存 |
| 它是使用者輸入或外部事件的結果嗎？ | 是 → 保存為來源 |
| 幾個值**一次只會有一個成立**嗎？ | 是 → 考慮合成一個互斥狀態 |
| 兩個值是否「必須一起改變」？ | 是 → 放進同一個值，或由同一個方法集中修改 |

### 4.6 流程（Flow）什麼時候才需要

`frontend-legacy/` 的 `PurchaseFlow` 管理「選擇 → 確認 → 送出 → 結果待確認 → 恢復」這種**多階段、可中斷、有副作用**的流程，必須保存原意圖與 key，才能在回應遺失時安全恢復。

新版目前只有「查詢」與「試算」，**沒有多階段，也沒有副作用**，所以不需要 Flow。等到有確認頁、提交與恢復時，才是需要的時機。提早引入只是增加無用的抽象。

### 4.7 對應增量（候選，現在不做）

**切片：** 把 `message`、`loading`、`products` 合成單一查詢狀態，讓不合法組合無法表達。

- 完成條件：畫面行為與第 5 站回歸的 21 項**完全一致**（這是純重構，不改任何可見行為）；`App` 不再有三個需要手動同步的 signal。
- 驗證方式：先有第三章的永久測試或至少能重複跑的回歸，再做這個重構，否則「行為不變」無法證明。

---

## 五、四章之間的關係與下一步

```text
第三章 測試  ──→ 讓第一章、第四章的重構「行為不變」可驗證
第一章 非同步 ──→ 產生第二個請求來源 → 讓第四章的狀態同步變成真實問題
第四章 狀態   ──→ 單一狀態讓第一章的競態保護更容易寫對
第二章 Forms  ──→ 等確認頁等需求出現才評估
```

建議的第一步是**第三章的最小測試設施**，原因是其他章節的重構都需要它當安全網。但這只是建議；你可以選任何一章，我會先做可編譯的骨架，驗證後再補完整行為。

## 官方參考

- [Angular：Forms 總覽](https://angular.dev/guide/forms)
- [Angular：Signal Forms 概觀](https://angular.dev/guide/forms/signals/overview)
- [Angular：Signal Forms 與其他表單系統的比較](https://angular.dev/guide/forms/signals/comparison)
- [Angular：Strictly typed reactive forms](https://angular.dev/guide/forms/typed-forms)
- [Angular：HttpClient 請求、型別與錯誤](https://angular.dev/guide/http/making-requests)
- [Angular：Unhandled errors in Angular](https://angular.dev/best-practices/error-handling)
- [RxJS：firstValueFrom](https://rxjs.dev/api/index/function/firstValueFrom)

範例概念以本專案鎖定的 Angular 22.3.0／RxJS 7.8.2 為準；未新增任何相依，也未升級任何版本。
