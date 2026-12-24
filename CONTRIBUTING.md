# 開發與提交

以需求精準、可讀且可驗證的最小改動為目標。操作方式分別維護於 [backend README](backend/README.md) 與 [frontend README](frontend/README.md)，HTTP 規格只維護產生的 OpenAPI；不要另抄欄位／狀態表。跨階段工作見 [roadmap](docs/roadmap.md)。

## 工作與驗證

- 範圍清楚的小改動或僅文件改動可直接提交並推送 main，不必另開分支／PR；仍須先同步最新 main、檢查差異並完成受影響的驗證。新功能、較大改動或影響範圍不明時使用工作分支／PR；多個工作同時進行時，以獨立 worktree 避免互改。不 force-push 或擅自合併；審查與 CI 必須對應確切提交，push 新提交後不能沿用舊結果。
- 使用者確認試跑並合併後，接續執行[工作區收尾流程](docs/worktree-cleanup.md)：核實合併與 main CI、保存必要本機檔、同步 main、清理本任務已合併分支／worktree；正常範圍不必每次重述，遇未保存內容、其他工作或鎖定才停止確認。不把完成的工作區無限沿用。
- 改一條規則先檢查其呼叫契約與測試，再做小型完整流程，不按層堆空類別。正常不足／異價是業務結果，不為了集中 handler 把它們全部變例外。
- 跨階段工作要有明確待辦、狀態與依賴，持續更新 roadmap；不能因當輪任務結束就清掉尚未做的 CI、前端或契約討論。Compact 前留下提交／驗證／下一步，不能把壓縮對話當作備份。
- 改動完成至少跑受影響的檢查；後端里程碑跑 `check bootJar javadoc`。精確回報命令、版本、測試數、結果及未驗範圍；本機通過不是 hosted CI 證據。
- 測試擁有自己的隔離資料；目前用真 H2 暫存 file DB。不要清日常 DB、修改已套用 migration、依賴共享資料總筆數或用固定 sleep 冒充並行／readiness。
- 日誌／報告、DB、秘密、IDE 設定與建置產物不提交；失敗要診斷，不刪斷言或 skip 測試以湊綠燈。具體 [CI／cache 責任](docs/ci.md) 不在其他文件重複維護。

## Java 可讀性

- 類別按 entity／service／controller／dto／localdev 簡單分類，不預造 Repository interface、策略引擎或只有轉呼叫的層。
- **Javadoc 優先**：先寫 Java 呼叫者必須知道的契約，再寫／改實作；類別、用例方法、DTO record 使用必要 `@param`、`@return`、`@throws`、`{@link ...}`，讓 IDE hover 能看見限制、回傳、交易／重試及失敗語意。不要對 trivial getter 填空話，也不以一般 `//` 取代呼叫契約。
- `var` 只在附近容易判斷型別時使用，例如明確建構式／工廠、元素清楚的迴圈。隱晦 service 結果或領域型別應明寫；需要 List／Map 抽象時保留介面宣告。注意 `var values = List.of()` 會失去預期目標型別。不是全面禁用，也不全面替換。
- 註解說明承諾與理由，HTTP 細節集中在生成 OpenAPI 的 metadata，不另外維護第二份規格。

## Angular 可讀性與驗證

- 新學習起點見 [frontend README](frontend/README.md)，目前只用一個 App，不預造 feature、service 或 Flow。下列購買／恢復規則針對 [legacy 前端](frontend-legacy/README.md#架構與閱讀順序)：按購買 feature 集中，再以 pages／services／models 分清責任，測試隨被測檔案放置，不預造 core／shared 空層；頁面範圍狀態不自動變成全域 store，先寫有用的 TSDoc 呼叫契約，再做實作。
- TypeScript型別不驗證網路或browser storage；必要輸入在interface辨識。原意圖key與內容一起保存，技術失敗不換key、不自動POST重試；不要讓template／effect產生送單副作用。
- 專案相依與鎖檔提交，node_modules、報告及暫存不提交；在相容 Node 與固定版 pnpm（`packageManager`）下各自用自己的 lockfile 跑 `pnpm install --frozen-lockfile`。新版先驗 strict build；legacy 的 Angular CLI 測試、strict build、真 HTTP 與 Chromium gates 保留，不能拿舊案例當新版驗收。不擅加 formatter／linter 或保留無用途的 CLI 產物。

## Commit message

採 [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/)：

```text
<type>(<optional-scope>): <subject>
```

subject 用簡短祈使語氣、小寫起頭、不加句點；body 說明必要的原因／取捨。常用 `feat`、`fix`、`test`、`docs`、`refactor`、`build`、`ci`、`chore`，scope 視需要而非強制。以改動意圖分類，不因碰到測試就一律 test。

```text
feat(purchasing): accept and reserve purchase submissions
ci: update actions and verify javadoc
docs: record hosted verification results
```

大功能與 CI 維護分開，保持每份提交可建置／驗證；不為規範先加 commitlint 工具鏈。提交／推送與否依使用者授權，不把背景工具的預設行為視為授權。

## 沿用來源的取捨

2026-11-27 唯讀盤點來源 SpringBoot `614737c52fe29f83e0fad2308ea7215e1979c411` 與 Playwright `c99918bc44928120c185b9915902f17ca7d30d4f` 的 git-workflow／testing 文件：沿用小步 Conventional Commits、精確執行證據、獨立資料、失敗診斷與審查綁定 head 的原則。

提交路徑依本案的變更規模選擇，不照搬來源的單一分支流程。Oracle／volume reset、舊案例／auth fixture、image publish、repository dispatch 或跨 repo Swagger 推送不納入。原 repo 與其 CI 不修改；本案目前單 repo 後端驗證不需要那些副作用。這份短指引是本案的選擇，不是把來源手冊整套繼承。
