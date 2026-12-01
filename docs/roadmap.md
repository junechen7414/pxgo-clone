# 開發階段與待辦

這是跨階段的工作狀態，不是 HTTP 規格。階段有驗證證據才標完成；API 契約以執行中的 OpenAPI 為準。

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
| PR review修正中 | Angular 最小架構與接後端 | Angular＋TypeScript＋CLI；standalone、signals、typed reactive forms、HttpClient。商品讀取／開發 scope、確認送單、結果與同分頁原意圖恢復已接真後端；沒有全域 store／SSR。後端24 tests、Angular31 tests與production build通過，實際證據見 [Angular驗證](angular-verification.md) |
| 本機畫面已驗，待使用者回饋 | 回傳結構與錯誤呈現 | 保留直接 receipt 與兩層 code／message／errors[]；摘要與欄位細節分開，正常逐項排除不當系統失敗。本機真瀏覽器混合／全排除／不明後恢復及手機寬度已驗，不代表所有錯誤畫面都已人工驗收 |
| push／PR CI已驗 | Angular CI與HTTP整合 | push head `18df911`及PR #2 head `27483d4`的兩份CI皆success；PR run `46583594887`／`46583594908`下載XML確認24／31 tests全通過，Javadoc／打包／strict build／真HTTP整合成功；不是browser E2E，合併前仍核對最新head |
| 後續階段 | 可重現的瀏覽器E2E | 依使用者精簡相依決策，未安裝Playwright工程相依／瀏覽器；本機既有驅動實跑不是repo內可重現的CI E2E，待後續整合 |

## Compact 後從這裡接續

先讀 [CONTRIBUTING](../CONTRIBUTING.md)、本頁與 [backend README](../backend/README.md)。既有後端 `984c1c8`、CI 維護 `8bcbd9c` 均已驗證；PR #1 的 pull-request run `46356308273` 驗 head `0b22929` 成功，使用者於2026-11-30以 merge commit `1f89b3f` 合併；合併後 main run `46382992305` 為 success。這些不是後續 Angular 增量的驗收。

現有Angular里程碑已分開提交推送：功能 `b356253`、CI／規範 `18df911`，push CI成功；證據提交 `27483d4` 已建立 [PR #2](https://github.com/junechen7414/pxgo-clone/pull/2)，對應PR兩份CI與下載XML也已核對成功（#38）。PR發布確認已完成，不重問。**#45 前端分類與架構導讀review已完成本機修改與驗證**：purchase內分pages／services／models、spec隨被測檔放置，README集中說明責任／資料流／DI／CLI骨架與三份tsconfig、雙工作目錄指令及build產物，移除空public設定。31項Angular測試／strict build／真HTTP／獨立瀏覽器煙霧驗證通過；購買行為與測試斷言未改，不混庫存新功能。本次以一筆獨立提交更新同PR，最新head的CI以PR／Actions即時結果為準，不追加證據提交循環。使用者review通過後才進#44合併；先前`70b4dd2`的合併指令不再沿用，代理不得代merge或直接push main。已補並實跑指定Swagger key到回應ID／同JVM Console DB的精確對應，以及POST201／200、GET200與Swagger schema／example皆無currency的驗證。隔離實測未重現使用者現場差異，原因仍未確定，不將其宣稱已修正；證據見Angular驗證紀錄。主要操作在 [frontend README](../frontend/README.md)。使用者同意只裝Angular＋標準Vitest/jsdom，不採Hey API，Playwright工程延後。

後端商品讀取與scope已24測試／Javadoc／JAR通過；Angular31測試、strict production build與真HTTP整合通過；npm ci鎖檔重建亦成功。2026-12-01依試跑回饋移除一般讀價按鈕、確認頁補小計／要求總計並驗精確加總，頁面重整自動讀商品；未修改送單契約。Flyway／H2警告已查明為Boot管理的Flyway12.11.0驗證門檻落後H2；沒有較新12.x，已確認的13.13.0門檻涵蓋H2 2.5.252，但跨主版整合尚未驗。暫不改依賴或靜音，獨立升級另待核准，警告尚未消除。本機真瀏覽器在production輸出與Angular CLI開發proxy兩種路徑確認後端先提交201卻丟回應、reload零自動POST、原key／內容手動200／GET200與庫存只保留一次；截圖已檢視、測試程序正常停止。這些本機browser證據不是完整E2E工程；hosted驗證另以上述 `18df911` 的push run為準。本切片PR #2已建立且尚未合main；保留worktree，核實使用者合併後才從origin/main開下一工作分支。

最初驗證時全域Node24.11.1不符合Angular22，使用已校驗的官方可攜24.22.3；沒有靠刪舊版或改全域連結完成驗證。2026-12-01使用者已啟動Angular，當前終端亦核對為Node24.22.3；不再把舊版本當待解門檻。換worktree只需相容Node、保留程式／鎖檔並重新npm ci，不提交node_modules，也不依賴job暫存路徑。

## 里程碑之後的獨立切片

現有里程碑提交、PR／CI及合併完成後才開始#43：直接將local-dev預設改為每次後端啟動一個新的H2 file，保留舊資料不清除；明確指定URL仍代表沿用該檔。**不新增local-demo、不新增demo布林或其他模式context欄位**。商品只新增必要availableQuantity，缺貨主動標示／停用、數量上限與就地提示；既有scope不同時由使用者明確開始新一輪，不自動POST或換key。Swagger提供一般購買／刻意超量異價等具名範例，保留後端逐項排除的測試入口。這些已規劃核准但尚未實作，不冒稱現行API已有庫存欄位。

Flyway13整合與repo可重現的Playwright E2E仍各為獨立待辦，不在本次順手加入。

## 不變的界線

- 保留的 worktree：`.claude/worktrees/bootstrap-backend/`；目前工作分支 `feat/angular-purchasing` 從 `origin/main` 的 `1f89b3f` 建立，舊 `worktree-bootstrap-backend` 保留，未更新原 checkout。
- 2026-11-30使用者已親自合併 PR #1，並核准 Angular 計畫；本階段新增 API／前端仍需實際測試與人工試跑，不擅自再合併 main 或把本次合併授權當未來無限 git 授權。
- 尚未提交的內容需保留worktree；持久化資料不納入git。
- 僅本機合成資料；固定開發買方不是正式認證。不要公開部署或使用真實使用者資料。
- 不重設日常 DB、不修改已套用的 V1／V2、不清理舊 Oracle 資源、不改來源兩個 repo。
- 人工揀貨、供應確認、門市取消／釋放、自動到期、真正登入與完整前端均未完成，不是可營運 MVP。
