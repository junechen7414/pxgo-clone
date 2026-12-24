# 開發階段與待辦

這是跨階段的工作狀態，不是 HTTP 規格。階段有驗證證據才標完成；API 契約以執行中的 OpenAPI 為準。

## 目前接續點（2026-12-22）

- **第4站已完成，不再重做教材骨架。** `QuantityField`與App的正式接線已隨 [PR #11](https://github.com/junechen7414/pxgo-clone/pull/11) 合併為 `fe8a2e78d82d030fa09a5aa853a11861772efd1f`，實作head `f3f8a0e5abf081adb069068de7d5ef168ba32b23`；本輪核對main原始碼與PR metadata均一致。其文件記錄strict build與使用者手動確認行為不變，使用者另確認第4站與工作區清理完成；本輪沒有重跑該站hosted CI，不虛列新CI或自動化回歸數字。
- 建立第5站前，Git只登記main，原 `angular-component-learning`目錄不存在，本機main乾淨並位於fe8a2e7。新工作區為 `.claude/worktrees/angular-service-learning/`、分支 `worktree-angular-service-learning`，同樣以fe8a2e7為基準；不沿用已退休工作區。較早quantity同名路徑仍被本次啟動環境引用但非worktree，本輪不處理或刪除它，不以其存在否定第4站退休結果。
- **第5站已正式實作**：[商品查詢service與DI](learning/angular-products-service.md)。單一 `ProductsApi.load(): Promise<Product[]>`封裝HTTP與整份回傳辨識；App維持載入／提示、商品／數量與小計，QuantityField不變。學root實例與每次請求、Promise錯誤契約、型別與執行期辨識的差別；不新增確認頁、POST、快取、全域狀態或工具鏈。
- 2026-12-23：新增 `frontend/src/app/products-api.ts`，App改注入ProductsApi並刪除自身的Product／readProducts／isProduct與HttpClient／firstValueFrom匯入。checkpoint一（骨架）與checkpoint二（完整接線）strict build均通過；使用者於瀏覽器按載入確認結果正確。checkpoint三完整回歸已用Chrome headless對正式build與假API逐項驗證，21項全過（重查、空清單、格式錯誤、HTTP失敗、選量／小計、無POST；詳見教材第11節）；非真後端／跨瀏覽器，也無hosted CI。設定／manifest／lockfile／後端均未改動。
- **已合併：** 第5站為 [PR #12](https://github.com/junechen7414/pxgo-clone/pull/12)（`fcd46c1`），前端與 legacy 改用 pnpm 為 [PR #13](https://github.com/junechen7414/pxgo-clone/pull/13)（`65d5630`，main Frontend CI success）。兩個舊工作區的Git登記與分支均已清理；`.claude/worktrees/` 下兩個空目錄（`angular-quantity-learning`、`angular-service-learning`）因Windows占用待使用者關閉相關session後手動刪除。
- **教材改為批次交付（2026-12-24）：** 新增 [學習地圖](learning/angular-learning-map.md) 與 [主線教材：四個延伸主題](learning/angular-mainline-topics.md)（非同步與錯誤、Forms、測試、狀態與流程）。這是教學文件，沒有改程式、設定或相依，也沒有執行程式；章末的「對應增量」都是候選，**尚未決定實作**。換代理先讀 [最新handout](learning/frontend-learning-handout.md)。

## 2026-12-21：第四站教材準備快照（歷史）

- **PR #10已由使用者合併**，merge commit `8b0b6e7a4e54c04e68e595bfce96a1b5f86336ee`；已核對最終原生validity head `68ced044fc16d1121c2037ef6d7b3176c30eff9d`完整包含於main，合併當時tree一致，不再待使用者合併。原生驗證簡化版的37項本機行為檢查仍是新版證據，見 [教材第16節](learning/angular-quantity-subtotal.md#16-2026-12-20讓原生約束真正接手驗證)。
- 該merge commit的 [main Frontend CI 50704621875](https://github.com/junechen7414/pxgo-clone/actions/runs/50704621875) success，下載核legacy161／Chromium3項零失敗、錯誤及略過；新舊strict build、真HTTP、E2E型別與報告上傳全過，HTTP與3個E2E有Spring／Hikari正常shutdown，E2E各PID且exit0，artifact僅9份XML／log。這不是新版37項的替代，也不是重跑後端33項；Backend CI無對應路徑變更，不適用。本機main已fast-forward到同一merge，原有本機設定未讀取或修改。
- **舊Git登記與分支已清理，只剩空目錄**：使用者已停止服務並明確同意刪除；再核4200／8081無監聽、舊head仍為已合入main的68ced04，無新提交／未保存檔／stash，ignored僅可重建輸出，沒有需搬的設定／DB。即時遠端查詢已無 `worktree-angular-quantity-learning`，本機分支及過時origin追蹤紀錄均已安全刪除。正常 `git worktree remove` 已解除登記並移除內容，但Windows拒刪最後的 `.claude/worktrees/angular-quantity-learning/`；已核為空目錄，停止重試，不force／改ACL／強關handle。唯一待辦是相關終端／IDE／工作階段正常釋放後非遞迴移除空目錄，見 [收尾流程](worktree-cleanup.md)；不影響新學習工作區。
- **第四站先交教材**：[父子元件：資料向下、事件向上](learning/angular-components.md)。新工作區 `.claude/worktrees/angular-component-learning/`，分支 `worktree-angular-component-learning`，基準 `8b0b6e7`。正式App未改，範例說明如何把現有數量欄位交給一個standalone子元件；App仍持有唯一狀態與小計，子層input／output只傳普通資料。骨架與完整目標從教材抽取至暫存副本，strict編譯通過，目標原型38項隔離browser檢查全過（含同一input實例／焦點保留），桌面／375寬度已檢視；這不是正式抽取或新hosted CI。現有App build也通過，未改manifest／lockfile、CLI／CI、後端或工具鏈。
- 下一步先讀第四站完整材料，疑問再談Interface與取捨；使用者要求套用後，先未接線骨架build，再一次搬完整欄位／接線並驗行為。不是現在完成整套重構，也不恢復確認頁、POST、儲存／恢復、門市或其他業務。換代理先讀 [最新handout](learning/frontend-learning-handout.md)；下方2026-12-20快照是發布歷史，不是當前待辦。

## 2026-12-20：數量學習發布快照（歷史）

- **最新原生驗證簡化：** 使用者澄清「用定義減少判斷」後，`readQuantity` 已改讀 `validity.valid`／`valueAsNumber`，只補安全整數保護與統一提示，刪除重複的空白／非負／整數／上限分支。事件保存普通快照，computed只組合列與小計；strict build與37項當次隔離Chromium檢查通過，含改變HTML min／max／step以確認原生規則決定試算。17個API請求全為明確GET，無POST或未捕捉例外，桌面／手機寬度已檢視。細節見 [教材第16節](learning/angular-quantity-subtotal.md#16-2026-12-20讓原生約束真正接手驗證)；依授權推送更新PR #10，最新head CI證據以PR Evidence／checks為準。下方d315926／34項屬前版歷史，不冒稱本次已驗；不代merge或提前清理。

- 商品查詢學習已隨 [PR #9](https://github.com/junechen7414/pxgo-clone/pull/9) 合併為 `a308a879ea232c01e1f457652b054de0b0fd2e9c`。前一輪已核對合併後 main 的 Backend CI `50027715913`／Frontend CI `50027715819` 皆 success，下載確認後端33／legacy Angular161／Chromium3項零失敗、錯誤及略過；新版行為仍以其獨立25項本機檢查為證，不把 legacy 案例算入新版。
- #80～#82已完成：本機 main 同步、學習分支與 `frontend-learning-guide` 工作區已退休；最後空目錄由使用者刪除並核對不存在。不再沿用已刪工作區，下方發布／HttpClient小節是當時的歷史紀錄，不是待處理 PR 或清理。
- 第三站「每列數量輸入＋一個 computed 試算小計」已於2026-12-20套入現有App。先前文字輸入版的兩個增量各自strict build通過，實際production畫面通過34項隔離Chromium檢查；API為browser context內合成替身，沒有重驗Spring／CLI proxy或DB。使用者已試跑並接受該版的階段範圍，現明確要求改用原生 `type="number"` 簡化定義，使用原生步進、不保證保留任意非法原文。**number版已獨立通過strict build與34項隔離Chromium檢查**（原生步進、範圍／整數／空白與原有重查／失敗流程）；API為browser替身，17個請求全是明確商品GET，無POST或未捕捉頁面例外，桌面／手機寬度已檢視。文字版試跑不冒稱number版人工驗收；細節見 [教材第15節](learning/angular-quantity-subtotal.md#15-2026-12-20改用原生-number-與發布)。沒有新增送單、儲存／恢復、門市或工具鏈。
- 換代理／新session先讀 [前端學習handout](learning/frontend-learning-handout.md)。當次Git核對的工作區是 `.claude/worktrees/angular-quantity-learning/`、分支 `worktree-angular-quantity-learning`、起始HEAD `c2a0931`；不是舊交接快照中的restored路徑，不據舊文件清理任何目錄。教材與舊交接已依過去授權備份至遠端；依當次授權已將number版功能提交 `d3159265d6915e186d2e49c205ee27f64fc4eeb9` 推送至既有分支並建立 [PR #10](https://github.com/junechen7414/pxgo-clone/pull/10)。該head的 [push Frontend CI 50606378407](https://github.com/junechen7414/pxgo-clone/actions/runs/50606378407) 與 [PR Frontend CI 50606440741](https://github.com/junechen7414/pxgo-clone/actions/runs/50606440741) 均success；下載兩份artifact確認legacy單元161／Chromium3項零失敗、錯誤與略過，新舊strict build、真HTTP整合、E2E型別與報告上傳均成功。HTTP與3個E2E自有JVM的日誌皆有Spring／Hikari正常關閉，E2E各自不同PID且exit0；artifact僅9份XML／log，未含DB／秘密／helper產物。CI的legacy案例不算新版數量行為測試，後者以獨立本機34項為證。Backend CI因本輪沒有對應路徑變更而不適用，未另跑後端33項測試。此後補發布紀錄的docs-only提交與功能head分開，不把上述run冒稱為新head的結果；合併前仍以PR最新head checks核對。合併留給使用者，之後接main核驗與安全退休，不提前刪工作區或恢復業務開發。
- 使用者確認可提高學習抽象層次：先有可跑骨架，再以完整行為切片增量測試／編譯；狀態驅動畫面在上一站已建立，不逐語法或欄位設關。AI補常規細節，學習聚焦責任、取捨與驗證。實際試跑後使用者也確認數量／小計作為本階段合理；「不逐語法設關」不是否定這個完整行為切片。number版已發布至PR #10，功能head的push／PR CI與下載報告已核；下一步核對最終文件head checks，讓使用者決定合併，再接main核驗與退休。下一個切片另行討論，不自動開工。
- 早期清理待辦已於2026-12-18核對：`bootstrap-backend`／`h2-console-prefill` 均不存在，#48與#47結案；這是歷史狀態，不重開舊清理。

| 狀態 | 階段 | 完成條件／下一步 |
| --- | --- | --- |
| 完成 | H2 後端骨架 | `30bf530` 已推送，Backend CI run `45954251478` 成功；紀錄提交 `b372a3d` |
| 完成此切片 | 送單受理／保留 | 使用者試跑後接受本階段先保留回應結構；功能提交 `984c1c8` 已推送，CI run `46347701017` 驗19項測試通過，不代表人工供應產品完成 |
| 完成 | Javadoc 優先與可讀性 | IDE hover契約、entity／service／controller／dto分類、fixture SQL與submit整理；Javadoc生成無警告 |
| 完成 | Swagger UI／H2 Console／banner | local-dev兩個網頁均已真Edge操作；同執行中DB查詢、Console登入中正常關閉與檔案釋放通過 |
| 完成 | OpenAPI 單一 HTTP 契約 | 移除重複規格檔，產生文件與HTTP一致性測試通過；只保留操作與實測證據 |
| 完成 | 後端提交／CI | `984c1c8` 與 hosted CI SHA 一致；下載XML確認19 tests全通過，沒有合併main |
| 完成 | 獨立 CI 維護 | `8bcbd9c` 已推送，CI run `46349058932` 的19項測試、Javadoc、打包與報告上傳成功；Basic cache實際為唯讀且0還原／0保存 |
| 完成 | workflow 與提交規範 | CONTRIBUTING 與 docs/ci.md 已隨獨立CI維護提交，保留來源可取原則、Conventional Commits及單一快取責任，不搬舊副作用 |
| 完成 | 里程碑與 compact | 已 compact 並核准下一階段計畫；PR #1 已由使用者合併，merge commit `1f89b3f`，原分支與 worktree 保留 |
| 已合併此切片 | Angular 最小架構與接後端 | Angular＋TypeScript＋CLI；standalone、signals、typed reactive forms、HttpClient。商品讀取／開發 scope、確認送單、結果與同分頁原意圖恢復已接真後端；沒有全域 store／SSR。後端24 tests、Angular31 tests與production build通過，實際證據見 [Angular驗證](angular-verification.md) |
| 本機畫面已驗，待使用者回饋 | 回傳結構與錯誤呈現 | 保留直接 receipt 與兩層 code／message／errors[]；摘要與欄位細節分開，正常逐項排除不當系統失敗。本機真瀏覽器混合／全排除／不明後恢復及手機寬度已驗，不代表所有錯誤畫面都已人工驗收 |
| push／PR CI已驗 | Angular CI與HTTP整合 | push head `18df911`及PR #2 head `27483d4`的兩份CI皆success；PR run `46583594887`／`46583594908`下載XML確認24／31 tests全通過，Javadoc／打包／strict build／真HTTP整合成功；不是browser E2E，合併前仍核對最新head |
| 已合併此切片 | 乾淨 local-dev 與庫存 UX | PR #3 head `a0fc3a1` 的後端26／Angular47 tests與兩份PR CI通過；2026-12-03由使用者合併為 `34ddc7c`，main兩份CI亦成功。每啟動新file、缺貨／上限即時提示、明確新測試與Swagger範例；詳見 [驗證紀錄](angular-verification.md#2026-12-02乾淨-local-dev-與庫存-ux) |
| 已合併此切片 | Flyway／H2 驗證版本警告 | #41／#49：PR #4 head `24af58a` 的後端26／Angular47 tests與CI通過，使用者合併為 `c8a93be`，main兩份CI亦成功。Flyway13.13.0、H2／Boot不變；跨版同檔歷程／資料快照一致，詳見[後端驗證](backend-bootstrap-verification.md#2026-12-03flywayh2-驗證版本警告維護) |
| 已合併此切片 | H2 Console 本輪連線預填 | #52／#53：PR #5 head `0c96097` 的28／47 tests與CI通過；使用者合併為 `f0846bb`，main Backend `47073094756`／Frontend `47073094700` 亦成功。詳見[工具驗證](purchase-submission-verification.md#2026-12-03h2-console-本輪連線預填) |
| 已合併並收尾 | 固定收尾流程 | PR #6 head `688b0e1` 已由使用者合併為 `fcef8b9`；純文件CI不適用，本機main同步、文件worktree／分支正常退休。小改或純文件可直接main，較大工作走分支／PR |
| 已合併並收尾 | 前端品質與可重現E2E | PR #7 最終 head `744d7a2` 的91／2 tests及 push／PR CI均已驗；2026-12-08使用者合併為 `c28226a`，main Frontend CI `48049037873` 成功，Backend path filters不適用。browser-e2e工作區／分支正常退休 |
| 已合併並收尾 | 門市唯讀待揀清單與明細 | #64～#68：使用者已合併[PR #8](https://github.com/junechen7414/pxgo-clone/pull/8)為 `0403ddd` 並刪遠端分支；main Backend `48490942531`／Frontend `48490942592` success，下載核33／161／3項全過。本機main同步，對應worktree／分支已退休；仍只有唯讀待揀，見[驗證](store-picking-verification.md) |
| 唯讀重評估完成 | 購買流程架構檢視 | #63／#70：[離線HTML](architecture/purchase-reassessment.html)已保存結論與證據；receipt辨識集中仍為小型維護候選、選量表單抽離暫緩，不直接重構 |
| 第一站完成並告一段落 | Plain JavaScript 商品查詢 | #71～#75：[執行方式與驗證界線](../frontend-plain/README.md)、[教材](learning/plain-javascript-products.md)。正常查詢由使用者試跑，理解DOM原理後由AI補齊既定等待／負向行為；18項記憶體DOM／fetch檢查通過，非完整瀏覽器驗收。不加新功能、不要求全手寫 |
| 已合併並收尾 | Angular 最小商品查詢 | #76～#82：[新版](../frontend/README.md#2026-12-17httpclient-對照收尾)已由 fetch 換成 HttpClient／firstValueFrom／await，資料辨識與 signal／template 不變。使用者試跑、strict build與25項暫存Chromium檢查通過；[教材第10節](learning/angular-products.md#10-現在可以比較-httpclient-了)已同步。PR #9已合併為 `a308a87`，main CI與本機退休已完成，見上方接續點；fetch基準 `629da4b` 保留 |
| 已合併並核main，僅殘留空目錄 | 數量輸入與 computed 試算小計 | PR #10合併 `8b0b6e7`，main CI與本機同步已核，新版以37項獨立本機檢查為證。舊服務已停，遠端不存在，本機分支／origin追蹤／worktree登記已移除；Windows拒刪的空目錄待正常釋放後非遞迴移除，詳頂端 |
| 已實作、合併，使用者確認收尾 | 父子元件與狀態所有權 | PR #11合併fe8a2e7、實作f3f8a0e；正式QuantityField與App接線存在，文件記錄strict build及使用者手動確認。使用者確認第4站／worktree清理完成；本輪已核Git無該worktree／目錄，不重做、不冒稱重跑CI |
| 已實作並回歸驗證 | 商品查詢service與DI | [第5站](learning/angular-products-service.md)：單一ProductsApi接手HTTP／回傳辨識，App保有UI狀態。正式接線strict build通過、使用者瀏覽器載入確認正確；Chrome headless＋假API的21項畫面回歸全過；教材階段另有14項DI／HttpClient替身契約檢查。無真後端／跨瀏覽器／hosted CI驗證 |

## 2026-12-14：學習分支發布與進度

- 已推送 `worktree-frontend-learning-guide` 並設定 upstream；目前未建立 PR、不合併 main、不退休仍在學習的 worktree。正式程式驗證 head 為 `629da4ba9294d49d2c84492a24f606250bb1d9bf`。
- 該 head 的 [Backend CI 49260252583](https://github.com/junechen7414/pxgo-clone/actions/runs/49260252583) 與 [Frontend CI 49260252640](https://github.com/junechen7414/pxgo-clone/actions/runs/49260252640) 皆 success；下載 XML 確認後端8 suites／33 tests、legacy Angular161、Chromium3，零失敗／錯誤／略過。新舊 strict build、真 HTTP、E2E 型別檢查及報告上傳均成功；3個 browser case 的自有 JVM 均有正常 exit0 紀錄，HTTP 與 browser 日誌都有 Spring／Hikari shutdown，報告不含 DB／環境檔／helper 產物。
- 新版商品查詢行為以本機25項獨立 Chromium 檢查為證，**不把 CI 的 legacy161／3算成新版案例**。正常 GET 經真 CLI proxy／暫存後端；負向回應只攔截該 browser context，桌面／手機截圖已檢視，沒有新增永久測試框架。
- 下一步可只比較 fetch 與 HttpClient：保留資料辨識、signals、template、catch／finally，不新增 service、Flow、interceptor 或業務功能。這輪沒有替換 App 的 HTTP client。
- 本節是完成 CI 後的文件紀錄；後續 docs-only 提交不在 workflow path filters 時，不將 `629da4b` 的結果冒稱為文件提交另跑過的 CI。

## 2026-12-17：HttpClient 學習階段收尾

- 使用者已將目前 App 改為 HttpClient／firstValueFrom／await，試跑正常查詢並確認這一站可收尾；保留原有驗證函式、三個 signal 與 template，不新增功能或相依。
- 當前版本重新通過 strict production build 與25項暫存 Chromium 檢查，正常資料走真 CLI proxy／自有後端／暫存 H2，負向只攔截獨立 browser context；桌面／手機截圖已檢視，自有 serve／Spring／Hikari 正常關閉、exit0，DB 零購買與零保留。不是以 fetch 基準的綠燈取代此次驗證。
- 教材與 README 已對齊 HttpClient 現況，同時保留 `629da4b` 的 fetch 比較點。測試的重要性保留於後續學習安排，不因順口提問就在此新增永久測試工具鏈，也不恢復新增業務功能。
- HttpClient 程式 head `97027ee0684e4a6d1488569ba18c8ccda8b4dfa0` 已推送，[Frontend CI 50023478550](https://github.com/junechen7414/pxgo-clone/actions/runs/50023478550) 為 success；新舊 strict build、legacy Angular161、真 HTTP、E2E 型別檢查與 Chromium3項均成功。下載 XML 核對零失敗／錯誤／略過，3個 browser case 各自不同 PID 正常 exit0，HTTP／browser 日誌均有 Spring／Hikari shutdown，報告不含 DB／環境檔／helper 產物。這些 legacy 案例不算新版 HttpClient 的行為測試；新版以本機25項檢查為證。
- 此次沒有後端或其 workflow 變更，Backend CI 的 path filter 不適用，沒有另外跑新的33項後端 CI；不借舊 run 冒充本次執行。此後僅補本節證據的 docs-only 提交不觸發 CI，與已驗證程式 head 分開記錄。不擅自建立 PR、合併 main 或退休仍在學習的工作區。

## Compact 後從這裡接續

先讀 [CONTRIBUTING](../CONTRIBUTING.md)、本頁與 [backend README](../backend/README.md)。既有後端 `984c1c8`、CI 維護 `8bcbd9c` 均已驗證；PR #1 的 pull-request run `46356308273` 驗 head `0b22929` 成功，使用者於2026-11-30以 merge commit `1f89b3f` 合併；合併後 main run `46382992305` 為 success。這些不是後續 Angular 增量的驗收。

Angular 功能 `b356253`、CI／規範 `18df911`、前端分類／導讀 `4eb28cf` 已隨 [PR #2](https://github.com/junechen7414/pxgo-clone/pull/2) 由使用者於2026-12-02合併為 `338d85c325a2953b497fd294a893b1fae0225171`。最終 PR head `4eb28cf` 的 [Backend CI 46605023862](https://github.com/junechen7414/pxgo-clone/actions/runs/46605023862)／[Frontend CI 46605023835](https://github.com/junechen7414/pxgo-clone/actions/runs/46605023835) 均success，下載XML確認24／31 tests零失敗；合併後main的run `46787808743`／`46787809010`亦success。#38／#44／#45已完成，分支與worktree保留。

**#43／#46 已完成合併驗證**：[PR #3](https://github.com/junechen7414/pxgo-clone/pull/3) 的 head `a0fc3a1` 已由使用者於2026-12-03合併為 `34ddc7c9a3e5cf3c72413bb3609eaf69ba554943`。PR Backend `46800070710`／Frontend `46800070752` 下載XML確認26／47 tests全過；合併後main Backend `47012920976`／Frontend `47012920791` 均success。本機另有strict build、真HTTP與雙啟動Edge證據，不能把這些舊綠燈當Flyway增量驗收。舊版操作在 [legacy frontend README](../frontend-legacy/README.md) 與 [backend README](../backend/README.md)，型別／欄位仍以執行中的OpenAPI為準。

**#41／#49 Flyway維護已合併**：[PR #4](https://github.com/junechen7414/pxgo-clone/pull/4) head `24af58a` 的Backend `47057088672`／Frontend `47057088716` 皆success，下載XML確認26／47 tests零失敗／錯誤／略過。使用者於2026-12-03合併為 `c8a93becda059fe222e3e8d90265a349abe35ffb`；合併後main Backend `47062336873`／Frontend `47062336867` 亦success。依使用者要求，已核對並清理PR #1至#4的已合併遠端工作分支，保留main；本機工作區另行盤點，不等於可強刪占用中的目錄。

**#52／#53已合併驗證**：[PR #5](https://github.com/junechen7414/pxgo-clone/pull/5) head `0c96097` 的Backend `47070242012`／Frontend `47070242304` 下載XML確認28／47 tests零失敗／錯誤／略過，使用者合併為 `f0846bb1a4f30a8770f17a8b802b40134d68e74c`，main兩份CI亦成功。本機main已同步，完成工作的Git登記／分支依授權收尾；當時的Windows鎖定空目錄後續已核對不存在，#47／#48於2026-12-18結案。

**PR #7與#58～#62已完成並退休**：最終 `744d7a2` 的 push `47993697207`／PR `47993703245` 皆success，下載XML確認91項Angular／2項Chromium全過；合併為 `c28226a` 後main Frontend亦成功。**PR #8也已由使用者合併為 `0403ddd` 並完成#68本機收尾**，不要再使用已刪除的browser-e2e／store-picking-readonly路徑。

**目前優先讓使用者跟上學習，不再新增業務功能。** `frontend-plain/` 商品查詢第一站已告一段落：使用者正常試跑、複習事件／fetch／DOM，再由AI補齊已確認的實作細節與負向行為；不以全手寫驗收，也不自動搬回舊功能或擴充plainJS。教材保留作複習，原理與範圍先達成共識，實作可用AI協助。#76已補 Angular 同等最小查詢的教材；依使用者授權，#77已將舊版移至 `frontend-legacy/`，生成與安裝新 `frontend/`，接好 start／proxy，並完成 strict build 與自有埠／DB／瀏覽器的實跑驗證。之後使用者已接上最小 fetch 查詢；#78核對並補齊提示區，保存比較基準並發布遠端學習分支；#79再收尾已由使用者替換的 HttpClient／firstValueFrom／await版本，獨立驗證相同行為。不拿舊案例當新版驗收，也不因查詢完成恢復新增業務功能。#63評估已完成且不自動轉實作；早期空殼已於2026-12-18核對不存在，#47／#48均已結案。2026-12-20再依使用者授權實作數量／小計小增量；文字版已驗證並經使用者試跑接受階段範圍。其後使用者要求原生number與validity簡化，已隨PR #10合併並核main；舊分支與Git登記已清理，只剩Windows拒刪的空目錄待正常釋放。第4站後續已實作QuantityField、隨PR #11合併為fe8a2e7，使用者確認階段／清理完成；2026-12-22另開新工作區交第5站service／DI教材，2026-12-23正式接線ProductsApi，詳見頂端。

指定Swagger key與currency的隔離真瀏覽器／同JVM Console對應已驗；未重現使用者先前現場差異，原因仍未確定，不宣稱已修正該現場問題，詳見 [Angular驗證](angular-verification.md)。

PR #2階段的後端商品讀取與scope曾以24測試／Javadoc／JAR、Angular31測試／strict build／真HTTP及鎖檔重建驗過。2026-12-01依試跑回饋移除一般讀價按鈕、確認頁補小計／要求總計並驗精確加總，頁面重整自動讀商品；未修改送單契約。當時已查明Flyway12.11.0的H2驗證門檻落後，但尚未核准跨主版升級，因此保留警告、沒有靜音；後續#41的版本與驗證以本頁現況及[後端驗證紀錄](backend-bootstrap-verification.md)的新節為準。本機真瀏覽器在production輸出與Angular CLI開發proxy兩種路徑確認後端先提交201卻丟回應、reload零自動POST、原key／內容手動200／GET200與庫存只保留一次；截圖已檢視、測試程序正常停止。這些本機browser證據不是完整E2E工程；hosted驗證另以上述 `18df911` 的push run為準。此段為PR #2里程碑證據；已完成合併，新切片的測試數與結果另記，不將舊CI當新功能驗收。

最初驗證時全域Node24.11.1不符合Angular22，使用已校驗的官方可攜24.22.3；沒有靠刪舊版或改全域連結完成驗證。2026-12-01使用者已啟動Angular，當前終端亦核對為Node24.22.3；不再把舊版本當待解門檻。換worktree只需相容Node、保留程式／鎖檔並重新npm ci，不提交node_modules，也不依賴job暫存路徑。

## 里程碑之後的獨立切片

#43已在PR #2合併後開始：直接將local-dev預設改為每次後端啟動一個新的H2 file，保留舊資料不清除；明確指定URL仍代表沿用該檔。**不新增local-demo、不新增demo布林或其他模式context欄位**。商品只新增必要availableQuantity，缺貨主動標示／停用、數量上限與就地提示；既有scope不同時由使用者明確開始新一輪，不自動POST或換key。Swagger提供一般購買／刻意超量異價等具名範例，保留後端逐項排除的測試入口。本機已實測999999在blur前立即提示、零庫存主動停用、重啟新資料檔／零購買、舊檔6筆要求與42件保留仍在，以及原意圖在可用量0重播。另買先fresh GET核對scope，包含頁面不重整而後端重啟的回歸；只有明確新測試才清舊分頁紀錄，沒有自動POST。測試程序均正常退出0；當時repo可重現E2E尚未完成，後續已由PR #7補齊，不能將歷史狀態當目前待辦。

#41／#52已隨PR #4／#5合併，#54／#55流程文件已隨PR #6合併收尾。PR #7的全前端重構、具名POM／selector順序、IDE與建置入口、重複Arrange整理及測試地圖亦已合併收尾，改／保留理由與證據見[Angular驗證](angular-verification.md#2026-12-08整體前端品質與-e2e-重構)。唯讀待揀亦已隨PR #8合併；目前新增業務暫停。供應回報粒度、成功後庫存去向、門市取消／操作者與認領政策另以具體情境決定，不藉此預造Order或通用工作流。不得擅自清未保存內容或強制處理其他程序占用目錄。

## 不變的界線

- 商品查詢學習從PR #8合併提交 `0403ddd` 起步，現已隨PR #9合併為 `a308a87` 並退休原學習工作區；數量學習工作以 `a308a87` 為基準另建專用worktree，2026-12-20已依當次授權套用數量與小計，現況見頂端接續點。必要 `.env`／IDE設定只留本機ignored，不複製秘密或個人工具設定。已合併的Flyway、文件、browser-e2e與store-picking工作區正常退休；舊 `bootstrap-backend`／`h2-console-prefill` 連同最後空目錄亦已核對不存在，歷史#47／#48結案。尚未交付／合併的新學習工作區保持，不擅自清理使用者練習。
- 2026-11-30使用者已親自合併 PR #1，並核准 Angular 計畫；本階段新增 API／前端仍需實際測試與人工試跑，不擅自再合併 main 或把本次合併授權當未來無限 git 授權。
- 尚未提交的內容需保留worktree；持久化資料不納入git。
- 僅本機合成資料；固定開發買方不是正式認證。不要公開部署或使用真實使用者資料。
- 不重設日常 DB、不修改已套用的 V1／V2、不清理舊 Oracle 資源、不改來源兩個 repo。
- 門市唯讀待揀不等於人工供應回報；供應確認、認領、門市取消／釋放、自動到期、真正登入與完整產品仍未完成，不是可營運 MVP。
��揀不等於人工供應回報；供應確認、認領、門市取消／釋放、自動到期、真正登入與完整產品仍未完成，不是可營運 MVP。
