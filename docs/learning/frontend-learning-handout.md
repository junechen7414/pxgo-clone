# 前端學習交接 handout

交接日期：2026-12-21。給能讀本repo的開發者或代理；這是接續快照，不是恢復全部產品開發或未來無限Git操作的授權。接手先以使用者新訊息與實際Git狀態為準。

## 1. 目前停在哪裡

**第三站已合併，第四站先交教材；正式App尚未抽出子元件。**

| 項目 | 當次核對 |
| --- | --- |
| 已完成階段 | plain JS商品查詢 → Angular商品查詢／HttpClient → 原生number數量與computed小計 |
| PR #10 | 使用者已合併為 `8b0b6e7a4e54c04e68e595bfce96a1b5f86336ee`，完整包含最終head `68ced044fc16d1121c2037ef6d7b3176c30eff9d`，合併當時tree一致 |
| 合併後CI | main Frontend CI `50704621875` success，已下載核legacy161／Chromium3項零失敗／錯誤／略過；新舊build、真HTTP、E2E型別與上傳成功，不算新版37項行為檢查 |
| 本機main | 已fast-forward至 `8b0b6e7`，乾淨且與origin/main一致；未改既有ignored設定 |
| 本輪工作區 | `.claude/worktrees/angular-component-learning/`，分支 `worktree-angular-component-learning`，基準 `8b0b6e7`；不要回到舊數量worktree開工 |
| 第四站 | [父子元件完整教材](angular-components.md)：input／output、唯一狀態、普通payload與樣式範圍；先供自行連讀，不逐語法解鎖 |
| 正式App | 仍為PR #10的一個App，原生validity／valueAsNumber驗證、computed小計；沒有新增子元件、確認頁或POST |
| 本輪檢查 | 新工作區依各自lockfile重建相依；現有App strict build通過。教材骨架與完整目標抽取至暫存副本編譯通過，目標原型38項隔離browser檢查通過，詳見教材第10節；不是正式抽取驗收 |
| Git發布 | 使用者已明確授權將本輪6份教材／狀態文件提交並推送至 `origin/worktree-angular-component-learning`；實際提交與遠端同步以Git核對。本次沒有要求建立PR或合併main，不視為未來無限Git授權 |

Backend CI在PR #10合併時沒有對應路徑變更，不適用；未另跑後端33項測試。先前數量功能的37項本機檢查、舊文字版34項、legacy161／3、這輪教材原型38項是**四種不同證據**，不可混算。

## 2. 舊工作區只剩空目錄待釋放

2026-12-21，使用者已正常停止前後端並明確同意刪除舊遠端分支與worktree。重新核對4200／8081無監聽、沒有可辨識的舊服務程序；舊分支仍為完整合入main的 `68ced04`，沒有新提交、未保存檔案或stash，也沒有其他open PR使用它。

已完成：PR合併與main CI／下載報告核驗、本機main同步；遠端即時查詢已無 `worktree-angular-quantity-learning`（不是本輪再次刪除），本機同名分支及過時的origin追蹤紀錄均已安全刪除。`git worktree remove` 已解除舊Git登記並移除內容，但刪最後目錄時遇Windows `Permission denied`。

**唯一殘留：** `.claude/worktrees/angular-quantity-learning/` 已核對為空目錄，不是可用Git worktree。已停止刪除重試；不force、不改ACL、不強關handle。待相關終端／IDE／工作階段正常釋放後，再做一次非遞迴空目錄移除；不知道占用者時可用Resource Monitor的Associated Handles搜尋確切路徑，不能猜測程序已失效就強停。

清理前ignored僅可重建相依／快取／編譯輸出，未發現個人設定或DB需搬；main原有 `.env`／IDE設定未讀取或修改。新 `angular-component-learning` 工作區與教材完整保留，空目錄殘留不阻擋閱讀或下一個已確認的增量。完整流程見 [工作區收尾](../worktree-cleanup.md)。

## 3. 接手的最短順序

1. 讀 [CONTRIBUTING](../../CONTRIBUTING.md)，核實位置與修改，保留使用者資料：

   ```powershell
   Get-Location
   git status --short --branch
   git log -5 --oneline
   git worktree list
   git diff --stat
   git diff --cached --stat
   ```

   完成條件：知道實際branch／HEAD與未保存內容，不把本文件SHA當reset目標。

2. 接續第四站先讀 [Angular父子元件](angular-components.md)，對照 [App](../../frontend/src/app/app.ts)／[template](../../frontend/src/app/app.html)。需要原生驗證背景再讀 [數量教材第16節](angular-quantity-subtotal.md#16-2026-12-20讓原生約束真正接手驗證)。

   完成條件：分清正式App、教材骨架、完整目標範例與當次驗證，不因範例已編譯就宣稱正式重構完成。

3. 使用者讀完、要求套用時，按第四站兩個checkpoint接續：先未接線骨架build，再一次搬完整欄位並接線／build／驗行為；**不是本輪已做**。不趁「繼續學習」一次完成整套陌生前端。

   完成條件：App仍持有商品、輸入快照與小計；子層收值／回報普通payload，無DOM穿透、雙份狀態或驗證重複；既有可觀察行為有當次證據。

4. 要啟動時讀 [frontend README](../../frontend/README.md)，先核當下4200／8081使用者與工作區，不沿用已停的舊worktree；不為看教材重啟後端或碰DB。不要複製main秘密、個人設定或舊node_modules。

   完成條件：啟動的是要驗的工作區與自有資源，不停使用者程序，不將本機替身檢查冒稱真後端驗收。

## 4. 學習方式與已知理解

- 繁體中文溝通；使用者有Java／Spring IoC、DI、Bean基礎，JavaScript／Angular仍在補強，不當完全不懂程式，也不推定已掌握所有前端。
- 已複習document、DOM、事件、fetch／await；理解元件狀態驅動畫面、停用按鈕與動態呈現。HttpClient／firstValueFrom／Observable有具體對照，仍可就實碼時序再問。
- 教材放 `docs/learning/`、可一次自行連讀；保留使用者編輯，不每小節問答解鎖、不要求全親寫或閉卷默寫。理解原理後由AI補接線細節，是使用者認同的合作方式。
- 先有可跑骨架，再以完整行為切片測試／編譯。切片可應用既懂原理，不必每次都發明新概念；目標是能判斷責任、取捨與證據，不是完成檔案數。
- 「用定義減少判斷」要真的刪除重複邏輯。原生HTML約束已驗證，就讀其結果，不只換number外觀或把if搬到另一個方法。
- 測試不可取代，但先前順口詢問測試不等於立即搭新測試工具鏈。第四站仍用現有工具與暫存檢查，不自行加formatter／linter、UI kit或無用途CLI產物。
- 清楚區分教材、正式實作、使用者試跑、PR／CI、合併後核驗與安全退休；不要把push-only或PR ready當全部收尾。

## 5. 第四站範圍與不做事項

建議只將現有數量欄位做成一個standalone Angular子元件，以學 `input.required<T>()`／`output<T>()`、父層imports與單向資料流；這是有明確學習目的的抽取，不宣稱目前小App必須分層。

- App保有HttpClient、products／loading／message、按商品ID的唯一輸入signal、rows／subtotal與重查清空。
- 子層接收名稱／ID／上限／目前快照，負責label、number input、原生驗證、錯誤／ARIA與局部樣式，只emit普通QuantityInput，不保存第二份可寫狀態。
- 正式實作要驗原生約束、鍵盤步進、焦點／DOM實例、小計、錯誤修正、重查／reload、零自動請求與排版；不只驗正常輸入。
- 目前只有教材；不新增確認／購物車頁、POST、門市、搜尋排序、儲存／恢復、輪詢、重試或自訂逾時；不加Forms、service／Flow、Router、effect、狀態庫或新工具鏈。業務功能繼續暫停。

前端試算／驗證不是保留庫存、安全邊界或確認價格與供應；不得公開部署或放真實資料。

## 6. Git與操作安全

- 每個獨立學習任務使用專用worktree。本輪新工作區未複製秘密；必要本機設定只留ignored，不入Git。
- Git提交／推送／PR依使用者當次授權；先前PR #10已合併，不再追加提交到舊分支。不push main／master、不force-push、不amend、不跳hooks、不代merge。
- 日常DB、既有V1／V2、來源SpringBoot／Playwright repos與容器不改。不執行clean／baseline／重置，不用hard reset、廣泛restore或stash解決交接。
- 只正常停止自己啟動且已核對的程序；使用者服務由使用者在原終端停止。權限拒絕不繞過；舊目錄Windows拒刪的殘留見第2節，不反覆重試或強關handle。
- 新教材交付不等於要立刻PR／合併或退休。結束session不等於刪worktree；教材與未提交內容須保留，轉交其他工具也不自動共享檔案。

## 7. 給新代理的起始訊息

先開本輪工作區，再貼下面這段；單獨檔名不會自動傳送檔案：

> 請讀 `docs/learning/frontend-learning-handout.md`，核對實際worktree與未保存內容。PR #10已合併，main CI與同步已核；舊本機／遠端分支及worktree登記均不存在，只剩Windows拒刪的空目錄待正常釋放，不強清。現在接續 `angular-component-learning` 的父子元件教材，正式App尚未抽取；以完整行為切片講清楚Interface與唯一狀態，不一次生成整套前端，也不自動恢復業務開發。這次我要接續的是：〔填入教材疑問或明確實作要求〕。

若沒有repo存取，可討論概念，但不能聲稱已核程式／執行測試；文件可攜不等於舊session的權限與執行環境可攜。
