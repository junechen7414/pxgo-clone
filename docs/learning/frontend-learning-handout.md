# 前端學習交接 handout

交接日期：2026-12-20。適用對象：能讀取本 repo 的開發代理，例如 Claude agent、IBM Bob，或接手的開發者。這是**續作快照，不是恢復全部產品開發的授權**；接手時以使用者的新訊息決定當次任務。

## 1. 先知道現在停在哪裡

**最新補正：** 使用者澄清要讓HTML定義真正減少判斷，目前 `readQuantity` 直接讀原生 `validity.valid`／`valueAsNumber`，只補安全整數保護並統一提示；事件保存普通資料，computed不讀DOM。這個簡化版已通過strict build與37項隔離Chromium檢查，依授權推送更新同一個PR #10；最新head／CI以PR Evidence與checks為準，下段34項與舊head均為歷史證據，不沿用為本次結果。

**使用者於2026-12-20授權實作第三站「數量輸入與 computed 小計」；先前文字輸入版已套入App，兩個增量各自strict build與34項隔離Chromium檢查通過，使用者也已試跑並接受本階段切片。現在明確要求改用原生 `type="number"` 簡化定義，並已授權在既有分支提交／推送、建立PR與核對CI；number版已獨立通過strict build與34項隔離Chromium檢查，已依授權推送並建立PR #10，功能head的push／PR CI與下載報告已核；確切提交與證據集中於 [roadmap](../roadmap.md)，後續補紀錄的文件head仍須核最新checks。合併由使用者操作，worktree不提前退休。文字版的試跑不代表number版已獲使用者手動驗收。** 使用者指出狀態驅動畫面已在上一站理解，本次只是應用增量；往後以可跑骨架、完整行為切片與測試／編譯掌握責任和取捨，不逐語法設關，也不一次交付整套陌生前端。切換代理不是重新開工或重新問整套需求。

| 項目 | 已核對狀態 |
| --- | --- |
| 上一站 | plain JS → Angular 商品查詢 → HttpClient 對照已完成 |
| PR #9 | 已合併為 `a308a879ea232c01e1f457652b054de0b0fd2e9c`，main CI、同步及本輪清理已完成，不再重做 |
| 本機 main | 當次Git worktree登記仍為 `a308a87`，未切換或同步 |
| 本輪工作分支 | `worktree-angular-quantity-learning`，本次起始HEAD `c2a0931`；最新發布head與PR／CI見roadmap |
| 本輪工作區 | 當次Git核對為 repo 下 `.claude/worktrees/angular-quantity-learning/`；不是先前快照的restored路徑 |
| 教材提交 | `b7ec5dd3e8e6ba19a56918153a45aaee72c54621`；教材、handout及歷史待辦更正已包含於 `979e40c9cd521e2677c65f66b432ae95011bbeab`，後續交接校正的實際HEAD用Git查核 |
| 遠端 | 沿用 `origin/worktree-angular-quantity-learning`，本輪已授權發布number版實作與文件；實際發布狀態以roadmap與Git核對，不只依分支名稱判斷 |
| 正式 App | 手動商品GET＋原生number約束；事件讀validity／valueAsNumber，只補安全整數保護並保存普通快照，computed組合列／單一小計。不重寫required／min／max／step規則，無效採統一提示；沒有送單或儲存／恢復 |
| 環境 | 本輪已依各自鎖檔重建frontend與legacy相依；legacy只借用既有Playwright驗證，不改其來源或工具鏈。沒有複製秘密或個人設定 |

這個未完成的學習里程碑接續使用**當次Git核實的worktree**。2026-12-18交接曾記錄restored路徑與舊目錄殘留；2026-12-20核對目前登記的學習工作區為上表路徑，不依舊快照搬動或清理目錄。更早的 `frontend-learning-guide` 已退休，不是現在的教材入口。Git worktree顯示 `locked` 時先辨識擁有它的工作階段，不自行unlock、搬動或移除。

### 換工具不等於自動共享檔案

- **同一台電腦**：讓新工具開啟上述 worktree 根目錄，而不是 main。交接後維持同一份檔案只有一個寫入者。
- **另一台電腦／雲端代理**：取得 `worktree-angular-quantity-learning` 並核對roadmap所記錄的發布head，才能判斷是否含number版；不只取舊教材或main就假設已有新功能。沒有取得所需檔案時回報缺少，不假裝已讀或憑記憶重建。
- 使用者本輪已明確授權**既有學習分支的提交／推送、建立PR與核對CI**，number版已有當次本機驗證，發布／CI實況見roadmap；沒有授權合併main或恢復業務開發。推送保存提交，本機檔案則需 checkout／建立 worktree 才會恢復；`.env`、帳密、token、個人工具設定、DB、node_modules、build與報告都不在備份範圍。
- 不需要這個對話的 transcript、私人記憶、任務編號、暫存路徑或專屬工具才能接手。

## 2. 接手的最短順序

### A. 唯讀確認位置與差異

從開啟的工作區根目錄執行等效的唯讀檢查；以下是 PowerShell 可用的 Git 命令：

```powershell
Get-Location
git status --short --branch
git branch --show-current
git log -5 --oneline
git worktree list
git diff --stat
git diff --cached --stat
```

確認能讀到本 handout、數量教材，以及 `frontend/src/app/app.ts`／`app.html`。若分支、HEAD、未提交內容與快照不同，先辨識使用者的新修改並保留，不能 checkout／restore／reset 回本文件的 SHA。

**完成條件：知道實際所在工作區、目前改動與缺少的檔案；不是把環境強制還原成快照。**

### B. 只讀當次需要的內容

1. 先讀 [開發與提交規範](../../CONTRIBUTING.md)。
2. 接續第三站時，完整讀 [數量輸入與 computed 小計](angular-quantity-subtotal.md)，再對照現有 [App](../../frontend/src/app/app.ts) 與 [template](../../frontend/src/app/app.html)。
3. 要啟動／建置時讀 [新版 frontend README](../../frontend/README.md)；要回顧 HttpClient 時讀 [前站教材第10節](angular-products.md#10-現在可以比較-httpclient-了)。
4. 查看跨階段狀態時讀 [roadmap 頂端接續點](../roadmap.md)；舊的產品開工 handout、門市 plan 或架構評估都不是本輪待執行清單。

**完成條件：分清「正式程式已存在」「教材範例」「尚待驗收」，再回答使用者的新問題；不要先重做上一站或直接套用所有範例。**

### C. 接續這個增量時

數量／小計與number欄位已套用並驗證、發布至PR #10，不重貼一遍範例；接續先核最新head、CI與使用者新指示。先對照目前App與實際差異，維持既定範圍，保留商品辨識與HttpClient流程。以完整行為說明改動目的，再由AI補細節，不要求逐段手寫或回覆才能前進。

完成後依教材第11節與本輪number定義驗收，精確回報 build、實際行為與未驗範圍；保留正常查詢與失敗分支。同步文件「已套用／未驗」狀態，將文字版歷史證據、number版新結果與使用者手動試跑分開，不把原文保留當成新版承諾。

**完成條件：使用者能對照資料流、已確認行為有當次證據；不以 build 或既有 legacy 測試代替新功能驗收。**

## 3. 使用者的學習進度與合作偏好

- 用繁體中文溝通。有 HTML／CSS 基礎與瀏覽器 HTTP／render 概念，Java／Spring 的 IoC、DI、Bean 理解比前端深入；JavaScript 仍在補強，不把其當作完全不懂程式，也不假定已熟悉整套 JS／Angular。
- 已透過 plain JS 複習 `document`、DOM、事件與 fetch／await；Angular 階段大致知道元件保存狀態、方法更新 signal、template 呈現 DOM。
- 討論過 HttpClient Observable、訂閱、firstValueFrom 與 await 的執行順序。需要時對照具體程式再解釋，不因讀過官方文件就推論已熟悉 RxJS。
- 教材放本 repo 的 `docs/learning/`、納入 Git、可一次自行閱讀。保留使用者自己改過的排版／內容；不每小節問答解鎖、不強迫全手寫或閉卷默寫。
- **理解原理後用AI完成實作細節是使用者明確認同的方式**；但AI已做完或測試通過，不等於使用者已學會。
- 2026-12-20明確調整：學習目標可往上抽象到責任、取捨與驗證。先有可跑骨架，再一次補一個完整行為並測試／編譯；骨架不等於預造空service。前次問題是規格談完便一次生成整套陌生前端，不是AI代寫本身。
- 已從動態呈現與依狀態disable按鈕理解「狀態驅動畫面」。computed是多來源推導與快取的延伸，不包裝成全新起點；常規欄位／語法不逐項設學習關卡。使用者實際試跑後也確認數量／小計作為本階段合理；完整且可觀察、可驗證的行為可以是切片，不要求每次都有全新原理，也不推論使用者已熟悉全部Angular。
- 以目前資料與執行順序說明真正新增的差異，遇到需求才引入抽象。現在不用一整套Flow、DI scope、effect、恢復與多頁架構當前置知識。
- 旁問先回答再回主線。使用者問過前端單元／元件／E2E 測試，認為測試不可取代、後續要學；**沒有因此要求現在搭新測試工具鏈**。
- CLI 預設生成不構成採用理由。維持用途清楚的最小檔案與相依，不自行加 formatter／linter、UI kit或無用途設定。
- 清楚區分「教材交付」「功能實作」「試跑」「里程碑收尾」。使用者已兩次糾正把收尾縮成 commit／push 就結束；真正進入收尾時依第6節接完整流程。

## 4. 第三站的既定範圍

本節是接手摘要；實作步驟、程式範例與驗收以 [數量教材](angular-quantity-subtotal.md) 為準，不另造第二套課程。

- 每個已載入商品一個數量欄位，初始 `0` 表示未選；表格下只有一個試算小計。
- 數量為 `0` 到**本次GET顯示的可用量**之間的安全整數。HTML約束是規則來源，事件讀 `validity.valid`／`valueAsNumber`，只補安全整數保護；signal保存普通 `{ raw, quantity, error }` 快照，不保留DOM或ValidityState。無效統一提示，不截值或偷偷補0。
- 任一列無效就沒有有效小計，不能只算其他合法列；全0則是有效的 `NT$ 0`。
- 輸入事件擷取原生驗證後更新signal，computed只組合畫面列與小計，不讀DOM；輸入不發HTTP，不用effect複製總額。
- 再按載入時清掉舊商品與數量，新結果從0開始；reload回到未載入、不自動GET、不保存或恢復。
- 使用者本輪明確要求原生 `type="number" min="0" [attr.max]="row.product.availableQuantity" step="1" required`，保留numeric鍵盤提示，使用原生鍵盤／spinner步進，不加自訂加減鈕。這些屬性描述瀏覽器限制，不保證手動輸入永遠有效；瀏覽器可能阻擋或清空任意文字，不再承諾保留 `abc`、`+` 等非法原文。
- 不再採嚴格正則／純數字字串文法；`2.0`、`2e1` 若轉成範圍內安全整數可有效，真正的小數值、空白、負數、非數字或超量仍無效。這是縮小輸入定義的明確取捨，不重開整套購買需求。

**試算只是瀏覽器計算，沒有保留庫存、確認價格或保證供應。** 這一站不加送單、購物車／確認頁、儲存／恢復、門市、搜尋／排序、輪詢、重試、自訂逾時或測試工具鏈；不增加 Forms、service、Flow、Router或狀態庫。新增業務持續暫停，恢復需使用者另行明確指示。

## 5. 已驗證什麼，還沒驗證什麼？

| 證據 | 意義與限制 |
| --- | --- |
| PR #9 合併後 main | 前一輪已核 Backend `50027715913`／Frontend `50027715819` success，下載確認後端33／legacy Angular161／Chromium3項零失敗、錯誤、略過；核驗與工作區退休已完成，這次沒有重跑 |
| 上一站 HttpClient 商品查詢 | 有獨立25項暫存Chromium檢查與桌面／手機檢視；那不是新數量功能的證據 |
| 教材提交 `b7ec5dd` | 本機 `npm --prefix frontend ci --no-fund --no-audit` 與現行 App 的 strict production build 通過，manifest／lockfile未改 |
| 教材實際片段 | 暫存副本通過 Angular22.3.0／TypeScript6.0.3 的 strict TypeScript／strictTemplates 編譯；25項數量辨識／signal／computed計算與狀態檢查、當時五份文件54個本機連結目標通過 |
| 教材階段未做 | 範例尚未套入真 App，未驗新數量欄位的瀏覽器互動、網路次數或手機排版；未新增永久測試、未啟動後端、未操作DB或停止使用者程序 |
| 發布與恢復（2026-12-18） | 依當時授權推送學習分支、核對遠端提交，從同分支恢復追蹤檔案；當時沒有重跑應用驗收，不能當本次功能證據 |
| 數量實作：文字版歷史（2026-12-20） | 該版輸入／驗證及小計／清空兩增量各自strict build通過；實際production畫面的34項隔離Chromium檢查全過，桌面／手機截圖已檢視。17個API請求全為明確商品GET，編輯不發HTTP／POST；API為該context內替身，未重驗Spring／CLI proxy／DB或hosted CI。不是number版的證據，詳見教材第14節 |
| 使用者試跑與本輪授權 | 使用者已操作先前文字版並接受本階段切片，沒有宣稱其逐項驗完自動檢查。其後明確要求number欄位並授權既有分支提交／推送、建PR與核對CI；未授權合併。沒有新增永久測試工具，本機未重跑legacy；本輪hosted CI結果另見roadmap |
| 第一個number版歷史證據 | strict production build與34項隔離Chromium檢查通過，含原生約束與上下步進／邊界；17個API請求全為明確商品GET，桌面1280／375寬度已檢視。API為browser替身，未在本機重驗後端／proxy或實體手機；詳見 [教材第15節](angular-quantity-subtotal.md#15-2026-12-20改用原生-number-與發布)。最新發布head、PR與CI集中於roadmap；尚無number版人工試跑確認，合併留給使用者 |

最新原生validity簡化版的37項檢查與限制見 [教材第16節](angular-quantity-subtotal.md#16-2026-12-20讓原生約束真正接手驗證)，含暫改HTML約束確認合法性確由原生規則決定；沒有把if搬到其他方法。先前head的CI不代替本次最新head。

教材檢查是本機暫存檢查，腳本／原始報告不是 repo 的永久測試，也不是新代理必須取得的前置。需要驗證後續改動時，用實際檔案與當次情境重新建立適當檢查，不能把找不到舊 scratch 當成理由跳過驗證。既有 legacy gates 保留，但不是新版行為驗收。

版本與命令以 `frontend/package.json`、lockfile、`.node-version`及README為準。教材準備與2026-12-20實作均使用Node24.22.3、npm11.19.1、Angular22.3.0、TypeScript6.0.3；本輪依各自鎖檔安裝新版與legacy相依，只借用既有Playwright1.65.2。保留 `dts-resolver` 棄用與4項install-scripts提示，未批准腳本、升級或改manifest／lockfile。build編譯後退出，不會啟站。

## 6. 操作與 Git 安全界線

### 工作與驗證

- 同一學習任務先確認並沿用目前隔離 worktree；其他新任務另建專用worktree。保留未提交的使用者修改、既有教材編排與仍有價值的文件。
- 維護範圍限本 repo 已確認的學習工作。來源 SpringBoot／Playwright repos、其 CI、資料與容器不改；課程 repo僅在需要時唯讀參考。
- `.env`、帳密、token與個人工具設定留在本機ignored；秘密由使用者本地提供。不要讀取／複製 main 的秘密到新worktree，不在文件或版控放個人絕對路徑。
- 日常DB、已套用V1／V2、既有Oracle與舊資料都保留。資料庫不執行 clean／baseline／重置；Git不以 clean、hard reset或廣泛restore解決交接差異。
- 必須啟動驗證時，只用自有全新暫存H2、隨機loopback埠、隔離JVM home／temp與browser context；不使用個人瀏覽器profile。先確認既有4200／8081服務，不重複啟動或強殺。
- 只正常停止自己建立且已核對的程序；使用者服務由使用者在原終端Ctrl+C／IDE Stop。Spring正常停止核PID與datasource，使用既有停止方式並核shutdown／exit，不用taskkill／SIGTERM冒充正常停止，也不增加正式shutdown端點。
- 工具或權限拒絕時改為回報限制，不換工具、script或其他代理代做。Windows鎖定時停止刪除重試，不force-remove、改ACL或強關handle。

### 提交、發布與收尾

- 舊教材與 handout 已保存於遠端學習分支；**分支備份不等於未來無限 Git 授權**。接手先讀CONTRIBUTING並依使用者當次指示；本輪使用者已明確授權既有分支提交／推送、建PR與核對CI，但handout本身不授權新代理自動commit、push、建PR或合併。
- 不push main／master、不force-push、不amend、不跳過hooks、不代merge；保留使用者的Git操作決定。
- 進入使用者確認的里程碑收尾後，主動銜接PR、最新head CI、使用者合併、合併後main核驗、本機同步與安全退休，依 [工作區收尾流程](../worktree-cleanup.md)。有人類關卡就明說還需要哪一個動作，不把push-only或PR ready當成全部完成。
- **number版已有當次本機驗證，本輪依明確授權完成既有分支提交／推送、PR與最新head CI核對；實際進度見roadmap。** 文字版試跑不沿用為新版人工驗收。合併由使用者決定，之後接main CI核驗、本機同步與安全退休；目前保留worktree，不提前合main或清理。結束對話與移除工作區是不同動作；轉交其他工具時保留工作區，不能把停止session解讀成刪除檔案。
- 2026-12-18已核對早期 `bootstrap-backend`／`h2-console-prefill` 均不存在，歷史清理任務結案；數量文字版已有當次歷史證據，number版需另驗，不重開舊清理、不自動擴展下一個功能。

## 7. 給新代理的起始訊息

先讓工具開啟正確worktree，或實際附上文件，再貼下面這段；僅提到檔名不會自動傳送檔案：

> 請先完整閱讀 `docs/learning/frontend-learning-handout.md`，再依我接著的問題延續前端學習。數量／computed小增量的文字版已通過本機檢查與使用者試跑；本輪已要求改用原生number欄位，並授權既有分支提交／推送、建PR與核對CI，number版已獨立通過strict build與34項隔離Chromium檢查，最新發布head、PR與CI證據見roadmap。文字版試跑不當作新版人工驗收，合併由我操作；接手仍以我的新指示為準。先核對實際工作區與差異，以完整行為切片說明責任、取捨與驗證，不逐語法設關，也不一次擴展整套前端。不重做PR #9或自動恢復業務開發。這次我要接續的是：〔填入問題或試跑回饋〕。

若只有本handout而沒有repo存取，代理仍可理解背景與討論方向，但不能聲稱已檢查程式、實作或執行測試。可攜的是文件與明確狀態，不是舊session的權限、記憶或執行環境。
