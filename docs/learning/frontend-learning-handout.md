# 前端學習交接 handout

交接日期：2026-12-22。這是給能讀本repo的開發者／代理的接續快照，不是恢復全部產品或未來無限Git操作的授權。先讀使用者新訊息，再核實際Git與來源，不能用舊文件把現況倒退。

## 1. 目前停在哪裡

**第4站已正式完成並合併；第5站教材已交，2026-12-23 App已正式改用ProductsApi（build通過、使用者瀏覽器載入確認正確、21項畫面回歸通過）；第5站已合併為PR #12，前端改pnpm已合併為PR #13。2026-12-24起教材改為批次交付：先讀 [學習地圖](angular-learning-map.md)，再依興趣跳讀 [主線教材](angular-mainline-topics.md)；程式仍一次一個完整行為，章末的增量都只是候選。**

| 項目 | 當次核對 |
| --- | --- |
| 已完成 | plain JS商品查詢 → Angular／HttpClient → 原生number與computed小計 → QuantityField父子元件 |
| 第4站提交 | `f3f8a0e5abf081adb069068de7d5ef168ba32b23`，已隨PR #11合併為 `fe8a2e78d82d030fa09a5aa853a11861772efd1f` |
| main | 本輪起點為fe8a2e7，本機main乾淨且與已知origin/main一致；已讀實碼確認QuantityField與App接線存在 |
| 第4站驗證 | 其文件記錄strict build與使用者手動確認行為一致；教材原型38項不是正式抽取的自動化回歸。本輪沒有重跑第4站CI或下載報告，不捏造該階段CI數字 |
| 舊工作區 | 使用者確認第4站與清理完成；新工作區建立前，Git只登記main，原angular-component-learning目錄亦不存在。不沿用或重建它 |
| 第5站工作區 | `.claude/worktrees/angular-service-learning/`，分支 `worktree-angular-service-learning`，基準fe8a2e7 |
| 第5站教材 | [商品查詢service與DI](angular-products-service.md)：單一ProductsApi，HTTP／回傳辨識與畫面狀態分工，root實例與每次請求分開理解 |
| 正式App | App＋QuantityField＋ProductsApi（`frontend/src/app/products-api.ts`）。App注入ProductsApi，不再匯入HttpClient，也不再有自己的Product／辨識函式 |
| 本輪證據 | 骨架與完整接線兩個checkpoint的strict build均通過；使用者在瀏覽器按載入確認結果正確。另以Chrome headless對正式build與假API做checkpoint三回歸，21項全過（重查、空清單、格式錯誤、HTTP失敗、選量／小計、無POST，見教材第11節）；教材階段的14項替身契約檢查是另一種證據。無真後端／跨瀏覽器／hosted CI |
| Git狀態 | 使用者於2026-12-23授權將第5站6份教材／狀態文件先提交至本機 `worktree-angular-service-learning`；本次只commit，不push、不建PR。實際提交以Git核對，過去分支發布授權不延伸為本輪自動發布 |

## 2. 接手最短順序

1. 核對位置、分支、HEAD與未保存內容；保留使用者改動：

   ```powershell
   Get-Location
   git status --short --branch
   git log -5 --oneline
   git worktree list
   git diff --stat
   git diff --cached --stat
   ```

   完成條件：知道實際來源與差異，不把本文件SHA當restore／reset目標。退休工作區不是接續入口。

2. 讀 [CONTRIBUTING](../../CONTRIBUTING.md)、[第5站完整教材](angular-products-service.md)，再對照 [App](../../frontend/src/app/app.ts)。父子流程有疑問才回 [第4站](angular-components.md)；原生驗證背景見 [第3站第16節](angular-quantity-subtotal.md#16-2026-12-20讓原生約束真正接手驗證)。

   完成條件：分清正式App實況、教材目標與已做檢查，不把使用者單次載入確認說成完整回歸。

3. checkpoint三已完成：正常、空清單、格式錯誤、HTTP失敗、重查與選量／小計行為共21項通過。

   完成條件（已達成）：App不知道JSON包裝與HTTP細節；service不持有畫面signal或吞錯，QuantityField不變。剩下只有使用者決定是否commit／發布。

4. 要建置／啟動時看 [frontend README](../../frontend/README.md)，在目前工作區操作，先核4200／8081，不搬其他worktree的node_modules或main秘密，也不為教材啟動後端或碰DB。

   完成條件：驗的就是當次檔案／自有資源；替身契約檢查與真HTTP／瀏覽器證據清楚分開。

## 3. 第5站的Interface與範圍

`ProductsApi.load(): Promise<Product[]>`：每次明確呼叫查詢一次，成功回傳整份已辨識清單；HTTP／JSON／必要欄位或重複ID失敗時Promise拒絕，不能偷偷回空陣列或部分資料。

- service：`@Injectable({ providedIn: 'root' })`、注入HttpClient、相對GET、firstValueFrom、Product與原有readProducts／isProduct；不因移動而改驗證政策。
- App：注入ProductsApi，維持products／loading／message、quantityInputs、rows／subtotal、開始清空、catch／finally與UI提示。
- QuantityField：維持input／output普通快照、HTML原生約束、統一錯誤與局部樣式，不發HTTP。
- root共享的是無狀態service物件，不是HTTP回應；建構不發請求，每次load重新訂閱。維持現有Promise／await，不改成整套RxJS狀態流。
- 本站不加確認頁、POST、購物意圖、購物車、門市、儲存／恢復、輪詢、搜尋排序、重試／逾時或任何新業務。不加Forms、Flow、store、effect、interceptor、通用Repository或測試／格式工具鏈。

單一service是有學習目的的module抽取，不是所有方法都要注入class，也不因root可共享就建立全域狀態。HttpClient型別參數不會驗證網路資料；不要將上一站「讀原生驗證以免重複if」誤用成刪除未知HTTP資料的唯一辨識。

## 4. 學習方式與已知理解

- 繁體中文；使用者有Java／Spring IoC、DI、Bean基礎，JS／Angular仍在補強，不當完全沒有後端基礎，也不推論已熟悉全套前端。
- 已學document／DOM／事件／fetch／await、狀態驅動畫面、HttpClient／firstValueFrom具體時序，並完成QuantityField父子input／output。接續講真正的責任變化，不逐語法設關或反覆重教同一概念。
- 教材放 `docs/learning/`，可一次自行連讀，保留使用者編輯；閱讀後有問題再談，不每節回覆解鎖、不要求全親寫或閉卷默寫。理解原理後讓AI補接線細節是使用者同意的方式。
- 先有可執行骨架，再以完整行為切片測試／編譯；切片可應用既懂原理，不要求每次都有全新概念，也不一次交付整套陌生前端。
- 「用定義減少判斷」要真的移除重複規則，不只換UI或把if搬家；同時辨識哪個來源實際提供執行期保證，不只相信TypeScript宣告。
- 測試重要但順口提問不等於同意切換學習主線／搭工具鏈。現有工具與暫存檢查可以使用，不加formatter／linter、UI kit或無用途CLI設定。
- 教材、正式實作、使用者試跑、PR／CI與合併後安全退休分開回報；push-only不是整輪收尾，AI完成不代表使用者已學會。

## 5. 歷史與目前證據怎麼用

- 第3站PR #10合併／main核驗及原生驗證37項是既有歷史，不算第5站證據；更早文字版34項也不再是現行輸入契約。
- 第4站的38項是當時抽取教材的隔離原型；正式抽取的文件另記strict build與使用者確認。本輪只核其程式與PR #11已合併，不聲稱重做CI／全部清理。
- 第5站教材階段14項只驗service／DI與受控HttpClient替身，詳見 [教材第10節](angular-products-service.md#10-本輪教材核對不是正式service驗收)。正式接線的證據是strict build、使用者瀏覽器載入確認，以及教材第11節的21項Chrome＋假API回歸；沒有改DB。
- legacy161／Chromium3屬舊應用保護，不能當新版service或QuantityField的行為驗收；hosted CI必須對應實際head與下載報告，沒有查的就不宣稱。

## 6. Git與操作安全

- 當次新任務用新worktree；第4站已完成，不再往舊分支追加提交。main原有本機設定不讀取／複製，必要設定只留ignored，不入Git。
- 提交／推送／PR依使用者當次授權；本次僅獲第5站文件本機commit授權，未獲push或PR指示。不push main／master、不force-push、不amend、不跳hooks、不代merge。
- 日常DB、既有V1／V2、來源SpringBoot／Playwright repos與容器不改；不clean／baseline／重置，不用hard reset、廣泛restore或stash解決交接。
- 只正常停止自己建立且核對的程序，使用者服務請對方在原終端停止；權限拒絕不繞過。Windows鎖定不force、不改ACL或強關handle。
- 使用者確認第4站已清理，Git也無其登記／目錄，不重開已完成工作。較早quantity同名路徑目前仍被啟動環境引用、非worktree，本輪不清理它，不拿它做第5站cwd。
- 新教材與未提交內容須保留；結束session不等於刪worktree。若要發布備份、PR或退休，依當次指示與 [收尾流程](../worktree-cleanup.md)進行。

## 7. 給新代理的起始訊息

先開本輪工作區，再貼下段；只有檔名不會自動傳送內容：

> 請讀 `docs/learning/frontend-learning-handout.md`，核對實際worktree與未保存內容。第4站QuantityField已隨PR #11合併，使用者確認完成／清理，不重做。現在接續angular-service-learning的第5站：ProductsApi已封裝HTTP與資料辨識，App已改注入它並保有畫面狀態；build通過、我在瀏覽器載入確認正確，checkpoint三的21項Chrome＋假API回歸已通過。先理解每次load的契約、DI實例與請求的差別，再依我的新指示做一個可編譯／可驗證增量，不自動增加業務或工具鏈。這次要接續的是：〔填入閱讀疑問或明確實作要求〕。

沒有repo存取時可討論概念，但不能聲稱已核程式／執行測試；文件可攜不等於舊session權限、暫存或執行環境可攜。
