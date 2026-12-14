# Plain JavaScript 商品查詢

第一站的商品查詢實作已完成：按鈕觸發 GET，顯示名稱／價格／可用量，並區分載入、空資料及失敗。開頁不自動查詢，不做購買或儲存；本階段到此收尾，不繼續堆功能。

使用者已試跑正常查詢；等待與負向分支另以18項記憶體 DOM／fetch 替身檢查通過。這不等於所有情境都已在真瀏覽器驗收，驗證界線見下方。

完整概念、小範例與分步驗收見 [商品查詢實作教材](../docs/learning/plain-javascript-products.md)。不用逐節回覆對話；可自行閱讀、實作，再針對卡住的地方提問。

## 目錄與目前版本

```text
frontend-plain/
├── index.html    # 按鈕、提示與初始隱藏的結果表格
├── styles.css    # 基本排版
└── app.js        # 事件、GET、必要欄位辨識及 DOM 更新
```

- 舊 Angular 已保存在 `frontend-legacy/`，新的 Angular 起點位於 [frontend/](../frontend/README.md)。plain JS 本身保持不動，不匯入 Angular 程式，也不用先安裝其相依。
- 這版是與使用者確認範圍後完成的小型查詢；理解原理後可由 AI 協助實作細節，不以全手寫或默寫驗收。
- 只在本機 `local-dev` 合成資料上練習；固定買方不是登入，現在沒有供應保證。

## 啟動：在這份工作區的 repository 根目錄執行

需要既有的 JDK 25。**不用 npm、Angular CLI、Node 開發伺服器或新套件。** 目前的新版檔案位於文件／學習工作分支，請先在該工作區開終端，不要在還沒有 `frontend-plain/` 的舊 main 目錄執行。

### 1. 先建置既有後端 JAR

```powershell
.\backend\gradlew.bat -p backend bootJar --no-daemon --console=plain
```

`bootJar` 只建置，不啟動應用。第一次或後端有修改時需要；之後只改 `frontend-plain/` 的檔案不必重建 JAR。

### 2. 啟動同時提供網頁與 API 的後端

下面是 **PowerShell** 指令，不是 cmd.exe／Git Bash：

```powershell
$sitePath = (Resolve-Path .\frontend-plain).Path + [IO.Path]::DirectorySeparatorChar
$siteUri = ([uri]$sitePath).AbsoluteUri

java -jar .\backend\build\libs\pxgo-backend-0.0.1-SNAPSHOT.jar --spring.profiles.active=local-dev "--spring.web.resources.static-locations=$siteUri"
```

這個 `java` 指令會占用該終端並輸出啟動日誌；這是正常啟動，不是卡住。

- `Resolve-Path` 取得這份工作區的絕對資料夾位置。
- 最後的目錄分隔符保留「目錄」語意；`AbsoluteUri` 轉成 Spring 能讀取的 `file:///.../` 位址，路徑中的空白會被編碼。
- `spring.web.resources.static-locations` 只在這次啟動指定網頁來源，不寫入 YAML，也不改 Java controller。
- **只能指定 `frontend-plain/`，不要指定整個 repo。** 伺服器會公開指定資料夾內的靜態檔，不能把設定、DB 或其他私人檔案放進去。
- `local-dev` 預設每次啟動選一個新的合成 H2 file；不清掉或補回日常 DB、舊 run 檔。停止後保留該檔，不自行刪除。

8081 如果被你原先啟動的後端占用，先在那個終端正常 Ctrl+C／IDE Stop；不要強殺、不要嘗試啟動第二份搶埠。也可以只為這次指令加 `--server.port=8082`，然後網頁與 API 一起使用 8082，不在 JS 硬寫埠號。

### 3. 用瀏覽器開啟

**http://127.0.0.1:8081/**

應看到「商品查詢」、可操作的載入按鈕，以及「尚未載入商品」。按一次才查詢；等待時停用按鈕並清除舊結果，結束後恢復。成功顯示商品，合法空陣列顯示沒有可售商品，失敗或必要欄位無效則顯示錯誤。

在另一個瀏覽器分頁開 http://127.0.0.1:8081/api/products 可先確認 API 有 JSON；這是手動開 API，不是起步頁自動發出請求。

- 網頁與 API 的協定、主機、埠相同，屬於同源。
- `app.js` 使用相對位址 `/api/products`，由目前網站來源決定實際主機／埠，不加 CORS，也不經 Angular proxy。
- 不要直接雙擊 HTML 或改用 Live Server 的另一個埠。那樣會改變來源，不能把隨後的跨來源錯誤當成後端壞了。

### 4. 修改與正常停止

修改並儲存 `index.html`／`styles.css`／`app.js` 後，重整瀏覽器即可。因為靜態來源是外部目錄，不需要重新打包或重啟後端。若仍看到舊內容，開 DevTools → Network，勾 Disable cache 後重整；這個設定通常只在 DevTools 開著時有效。

後端終端用 **Ctrl+C** 正常停止。不要透過 H2 Console 執行 SHUTDOWN，也不要刪 DB 來處理前端問題。

## 本輪不做的事

不新增選量／確認／POST／門市切換、儲存、跨分頁同步、輪詢、自動重試、自訂逾時或取消。初版只有手動 GET；請求未結束就維持載入，瀏覽器回報失敗後顯示錯誤並恢復按鈕。

不新增測試工具鏈。教材保留瀏覽器 Network、狀態畫面及對照程式的手動檢查方式。完成這一站代表目前查詢範圍已實作與檢查，不代表具備完整產品、效能或跨瀏覽器保證。

## 起步環境的驗證範圍

本次已建置未修改的後端 JAR，並以自有暫存 H2 file、JVM home／temp 及隨機本機埠實跑：同一個 Spring Boot 正確提供 HTML／CSS／JS 與商品 API，靜態檔內容與起步原檔一致，重複 GET 前後商品結果相同。檢查結束後透過既有測試 helper 正常關閉自有 Spring／Hikari，exit0；資料庫為零購買、零保留，沒有 POST 或操作日常 DB。

另核對 HTML 結構、教材連結與 JS 範例語法。之後使用者實際查詢成功並確認理解 document／DOM 基本流程，再由 AI 補齊已約定的等待／負向行為，實作保存於 `e28f70f`。

針對實際 `app.js` 的18項暫存記憶體檢查通過：無開頁 GET、等待停用／清舊表、正常及再次查詢、空清單、缺欄位／null／空白名稱／無效價格數量／混合壞資料，以及 HTTP503／網路／JSON 失敗後不留舊結果。這些使用 DOM／fetch 替身，沒有發真請求或驗瀏覽器排版，不能冒稱完整 E2E。沒有新增永久測試工具鏈、重跑舊版完整測試或 hosted CI。
