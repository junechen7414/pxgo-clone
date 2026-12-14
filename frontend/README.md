# Angular 最小商品查詢

這是重新建立的最小 Angular 學習環境；原本的購買／門市 Angular 完整保存在 [frontend-legacy/](../frontend-legacy/README.md)，plain JS 完成品在 [frontend-plain/](../frontend-plain/README.md)。現在不需要再搬目錄或執行 `ng new`。

目前已接上 **按鈕 → 原生 fetch → 資料辨識 → signal → template**：手動 GET 商品、顯示名稱／整數單價／可用量，並區分載入中、成功、空清單與失敗。開頁與 reload 不自動查詢，不做送單或儲存。

[Angular 商品查詢教材](../docs/learning/angular-products.md) 第 3～7 節可對照目前程式；第 10 節是下一步 HttpClient 的最小替換說明，**目前應用仍保留 fetch，作為比較基準**，不先引入自訂 service 或舊版 Flow。

## 現在看哪些檔案？

```text
frontend/
├── package.json / package-lock.json  固定相依與操作指令
├── angular.json                     CLI 建置／本機代理設定
├── proxy.conf.json                  /api/** → 127.0.0.1:8081
└── src/
    ├── main.ts                      啟動 App
    ├── index.html                   放置 app-root
    ├── styles.css                   全域基本樣式
    └── app/
        ├── app.ts                   查詢方法、三個 signal 與必要資料辨識
        ├── app.html                 點擊／停用綁定、狀態提示與商品表格
        ├── app.css                  本頁排版
        └── app.config.ts            CLI 的全域錯誤監聽設定
```

standalone、strict TypeScript／strictTemplates、CSS；沒有 Router、SSR、Forms、自訂 service／Flow、HttpClient、effect 或狀態庫，也沒有 formatter／linter。未使用的 CLI 測試設定與 IDE 範本不保留。第一個查詢對照先沿用原生 fetch，不一次更換所有機制。

## 啟動：在這份工作區的 repo 根目錄

開啟的是**同時包含 `frontend/`、`frontend-legacy/`、`frontend-plain/` 與 `backend/` 的工作區**。主目錄或另一個 worktree 不會因名稱相同就自動擁有本輪修改。可先確認：

```powershell
Get-Location
Test-Path .\frontend\src\app\app.ts
Test-Path .\frontend-legacy\angular.json
Test-Path .\frontend-plain\app.js
```

需要 JDK25，以及相容的 Node；本輪沿用 Node24.22.3、npm11.19.1與 Angular22.3.0。新環境首次相依安裝由本輪準備；之後重新 clone／換工作區才需要：

```powershell
npm --prefix frontend ci --no-fund --no-audit
```

不用全域 Angular CLI，不必重跑生成指令，不搬用 legacy 的 node_modules 或 lockfile。瀏覽器測試工具僅在 legacy，沒有裝入新的學習應用。

### 終端一：既有後端

如果你的 local-dev 後端已在8081執行，可繼續使用，**不要再啟動第二份**。否則從工作區根目錄：

```powershell
.\backend\gradlew.bat -p backend bootRun --args='--spring.profiles.active=local-dev'
```

預設每次啟動選新的合成 H2 file，不清日常 DB 或舊 run 資料。Swagger／Console 的操作與限制仍見 [backend README](../backend/README.md)。

### 終端二：新版 Angular

```powershell
npm --prefix frontend start
```

開 **http://127.0.0.1:4200/**。應看到商品查詢與「尚未載入商品」，不是完整購買／門市畫面。按「載入商品」才發一次 GET；等待時停用按鈕並清掉舊表格，完成後恢復。

- 改 App／template／CSS 並儲存，CLI 會重新編譯，不需重建後端。
- 網站在4200；`/api/products` 先到4200，再由 CLI 代理到8081。已接好 proxy，不需改 CORS 或在 JS 寫死後端主機。
- 直接開 **http://127.0.0.1:4200/api/products** 可以檢查代理 JSON；這是你手動讀 API，不代表起步 App 會自動 GET。
- 4200或8081已被占用時先確認既有程序。不要強殺別人的服務，也不要接受自動改埠後仍開舊網址；可先在自己啟動的終端正常 Ctrl+C。
- 兩個終端都用 Ctrl+C 正常停止。本輪驗證只停止驗證自己建立的程序，不會停止你已開的服務。

## 建置與測試的界線

```powershell
npm --prefix frontend run build
```

這會以 strict TypeScript／template 編譯新起點並退出，產物在 `frontend/dist/pxgo-frontend/browser/`，**不是啟動網站或完成商品查詢驗收**。不要用它取代 `npm start`。

新版沒有配置永久 test target，不提供空的 `npm test` 冒充驗證。舊版的161項 Angular、真 HTTP 與3項 Chromium 仍在 legacy，參見 [legacy 操作說明](../frontend-legacy/README.md)。CI 同時建置新版並保留舊版全部 gates；沒有因為換目錄而刪測試或 skip。

本次 fetch 版本已通過 strict build，以及25項暫存 Chromium 檢查：初始零 GET、點擊一次真 GET、等待時停用／清舊結果、再次查詢不累加、空清單、必要欄位與重複 ID 拒絕、HTTP503／網路／JSON 失敗、失敗後可手動恢復、reload 不自動查詢，以及零可用量與商品名純文字呈現。桌面／手機截圖已檢視。

正常查詢經真 CLI proxy 連到自有 Spring Boot／暫存 H2；負向回應只攔截該獨立 browser context，沒有改 DB 或日常服務。自有 serve 與 JVM 均正常關閉，Spring／Hikari shutdown、exit0，DB 最後零購買要求、零保留。第一次檢查曾因缺少提示區而失敗，補回 template 的 `message()` 綁定後通過；不是忽略失敗或刪斷言。這些是本機暫存檢查，不是已加入 repo 的永久新版 E2E，也不能冒稱 hosted CI 已驗完整新版行為。

## 這輪不加入什麼？

只做已確認的手動商品 GET。沒有選量、送單、門市切換、儲存／恢復、跨分頁同步、輪詢、重試或自訂逾時。業務功能仍暫停，這個環境不是可營運版本，不得公開部署或放真實資料。
