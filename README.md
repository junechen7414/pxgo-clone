# pxgo-clone

單一自營商家的門市購物練習專案，採「送單確認價格，揀貨確認供應」。沿用既有後端技術基礎，分階段實作。

## 目前階段

[後端](backend/README.md) 使用 Spring Boot、H2 embedded 檔案資料庫與 JPA／Flyway，不需獨立 DB 或容器。骨架的本機／雲端證據見 [骨架驗證紀錄](docs/backend-bootstrap-verification.md)。

目前實作第一個業務切片：**送單受理與帳面保留**。明確啟用 `local-dev` 才載入隔離假資料與固定測試買方，支援逐項全量受理或排除、不可變首次結果、同意圖重播及買方歸屬查詢。[啟動後用 Swagger UI 測試、H2 Console 看資料](backend/README.md#用瀏覽器試跑)。產生的 OpenAPI 是唯一當前 HTTP 契約；實測範圍見 [送單驗證紀錄](docs/purchase-submission-verification.md)，用語見 [領域詞彙](GLOSSARY.md)，後續工作見 [roadmap](docs/roadmap.md)。

[舊版 Angular 前端](frontend-legacy/README.md) 保留商品現價與可用量、缺貨標示、件數上限／即時就地提示、確認小計與首次逐項結果，以及同分頁的原意圖手動恢復；開發與測試採 Angular CLI，沒有全域 store／SSR。它不是新的學習起點；歷史驗證與未完成範圍見 [Angular 驗證紀錄](docs/angular-verification.md)。

`local-dev` 預設每次後端啟動使用新的合成資料檔，舊檔保留、不清庫；要驗同檔跨啟動則明確指定 datasource URL。啟動日誌列出本次 H2 Console 連線URL，避免沿用舊檔誤判結果。

新增門市**唯讀待揀清單與明細**：按購買要求查看所有測試買方仍有效保留的受理項目，名稱／單價使用保存的快照，不因目前下架或改價消失。Angular 的「買方購買／門市待揀」只是本機畫面切換；切換保留原購買頁及意圖，門市查詢不重複送單或改庫存。實測證據見[待揀驗證紀錄](docs/store-picking-verification.md)。

**僅限本機假資料，沒有真正認證，不得直接公開部署或放真實使用者資料。** 門市目前只能讀取，尚無認領、人工供應回報、取消／釋放或自動到期；送單成功不保證供應，也不是可營運 MVP。

## 前端學習

**Plain JavaScript 商品查詢第一站已完成並告一段落**：[執行方式與驗證範圍](frontend-plain/README.md)、[完整分步教材](docs/learning/plain-javascript-products.md)。使用者已試跑正常查詢、複習 document／DOM 原理，再由 AI 補齊已確認的等待與負向行為；18項記憶體 DOM／fetch 檢查通過，不冒稱全情境瀏覽器驗收。保留這個小範圍，不繼續追加功能；教材供對照複習，不要求全部親手默寫。

**第二站的 [Angular 最小商品查詢](frontend/README.md) 已接上 HttpClient、signal 與 template**：`frontend/` 手動載入商品並呈現表格，區分載入／空清單／失敗；舊版完整保存在 `frontend-legacy/`。在工作區根目錄執行 `npm --prefix frontend start`，開 `http://127.0.0.1:4200/`；後端與代理說明見新版 README，不必再搬目錄或執行 `ng new`。

[Angular 商品查詢教材](docs/learning/angular-products.md) 第 3～7 節保留 fetch 起步對照，第 10 節說明目前已採用的 HttpClient／firstValueFrom／await；資料辨識與畫面流程不變，沒有加入 Flow、額外 DI 階層或恢復機制。fetch 基準保存在 `629da4b`，[舊版閱讀教材](docs/learning/angular-frontend.md)另留作參考。新增業務功能繼續暫停。

第三站的 [數量輸入與 computed 小計](docs/learning/angular-quantity-subtotal.md) 已套入 App：HTML定義原生約束，事件讀validity／valueAsNumber並保存普通快照，computed只組合列與單一試算小計；重查清空、reload不保存。這是上一站狀態驅動畫面的應用增量，不逐語法解鎖；以可跑骨架逐段補完整行為並測試／編譯。使用者已試跑並接受先前文字輸入版的階段範圍，現明確要求改用原生 `type="number"` 簡化定義，不再保證保留任意非法原文。目前原生validity簡化版已獨立通過strict build與37項隔離Chromium檢查，不沿用前版結果；範圍與限制見教材第16節，最新發布／CI狀態見 [roadmap](docs/roadmap.md)。PR #10已由使用者合併為 `8b0b6e7`，合併後main CI與本機同步已核對；舊服務已停，本機／遠端分支及worktree登記皆已不存在；僅Windows拒刪的舊空目錄待正常釋放，詳見roadmap。不延伸送單、儲存／恢復、門市或新測試工具鏈。

第四站 [父子元件：資料向下，事件向上](docs/learning/angular-components.md) 已完成：正式App使用 `QuantityField` 的 `input()`／`output()`，狀態仍由App持有，使用者已確認行為不變。PR #11已合併為 `fe8a2e7`，原第4站worktree已退休，不再當成「只有教材」。

第5站先讀 [商品查詢service與DI](docs/learning/angular-products-service.md)：用一個 `ProductsApi.load(): Promise<Product[]>` 封裝HTTP與回傳辨識，App保留畫面狀態及錯誤提示，不新增業務行為。2026-12-23已正式實作：新增 `frontend/src/app/products-api.ts`，**App已改用service**；strict build通過、使用者瀏覽器載入確認正確，另有21項Chrome＋假API畫面回歸通過。新的工作區為 `angular-service-learning`，教材階段的範例契約檢查不當成正式接線驗收。

## 架構評估

[購買流程架構重新評估（離線 HTML）](docs/architecture/purchase-reassessment.html)保留舊建議與 `0403ddd` 程式基準的比較、程式證據、測試缺口及暫緩理由。直接用瀏覽器開啟，不需啟動服務；這是評估紀錄，不代表已核准重構或恢復新增業務功能。

## 開工交接

**換代理／新 session 接續目前前端學習時，先讀 [前端學習 handout](docs/learning/frontend-learning-handout.md)**：包含工作區與教材進度、下一步、合作偏好及安全界線，適用 Claude、IBM Bob 或其他能讀 repo 的工具，不依賴舊對話記憶。

需要追溯原始產品需求與工程起跑背景時，再讀 [舊交接入口](docs/new-requirements-handout/README.md)。Module 地圖只在追溯來源設計時查閱。這是當時的規劃快照，不是目前待執行清單；後續決定與實測狀態以現行 README／roadmap／驗證紀錄為準。

[舊版最小 Chromium E2E](frontend-legacy/README.md#可重現的-chromium-e2e)使用專案鎖定的 Playwright、真後端與每案例獨立 H2 file，驗明確送單、回應遺失後的原意圖恢復，以及門市唯讀查詢／切回買方不重複保留；與 Angular 單元測試、真 HTTP gate 分開。實際通過範圍以驗證紀錄與精確 head 的 CI 為準，不代表多瀏覽器或完整產品驗收。來源 Playwright 專案及舊案例不搬入，也未加入監控容器。

## 開發流程

[開發與提交規範](CONTRIBUTING.md) 說明小步變更、Javadoc／型別可讀性與 Conventional Commits；[CI 與快取](docs/ci.md) 記錄驗證流程及沿用取捨。未完成工作持續保留於 [roadmap](docs/roadmap.md)。

本專案是獨立的學習實作，不是任何業者的官方產品；來源 SpringBoot 與 Playwright 作業及其上下游 CI 保留。
