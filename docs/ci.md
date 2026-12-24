# CI 與快取

執行定義在 [backend-ci.yml](../.github/workflows/backend-ci.yml) 與 [frontend-ci.yml](../.github/workflows/frontend-ci.yml)；本頁只記錄用途與取捨，不維護第二份 workflow。開發／提交約定見 [CONTRIBUTING](../CONTRIBUTING.md)。

## 觸發與工作

相關 backend／workflow／gitattributes 路徑的 push、pull request 會驗證，也保留手動 workflow_dispatch。單一 Ubuntu runner：checkout → Temurin Java25 → setup-gradle → `check bootJar javadoc` → 即使失敗仍嘗試上傳 HTML／XML 測試報告（保留14天）。只有 contents:read，不部署、不發 image、不 dispatch、不更新其他 repo。

Workflow 的最終結論、測試數與上傳結果要一起核對。編譯失敗時可能沒有測試報告，upload 的 warn 不是測試成功。每次證據記錄測試的 head SHA 與 run URL；docs-only 不在 path filter 時不重跑，不能把舊 run 改稱新 docs commit 的驗證。

## 四個不同層次

| 項目 | 責任 |
| --- | --- |
| setup-java | 準備JDK；沒有啟用其Gradle dependency cache或額外JDK cache |
| setup-gradle | 唯一的Gradle User Home快取管理者；明選開源MIT的basic provider |
| Gradle本身 | 依設定執行編譯／測試；build cache及configuration cache是不同功能，未額外啟用 |
| upload-artifact | 留給人下載的HTML／XML診斷證據，不是下次build的依賴快取 |

不要同時加 `setup-java cache: gradle` 或 `actions/cache` 管同一份Gradle User Home。快取不包含本機H2資料檔，也不是整份backend/build；依賴cache hit不代表不跑測試。

setup-gradle預設只允許default branch寫入cache，其他分支唯讀；basic使用一般GitHub Actions cache，沒有enhanced的fallback restore keys。工作分支在尚無可還原cache時可能持續miss／不保存，這是目前政策，不是測試錯誤；不要為種cache自動合併main。PR #1已由使用者合併，但新分支是否命中仍看各run日誌，不用執行時間猜。

原SpringBoot以setup-java `cache: gradle`管理依賴，另有Docker layer cache；原Playwright UI流程快取pnpm store、瀏覽器由容器提供。這些是來源觀察，不是本案要一起啟用的功能。後端骨架時未搬Node/browser/Docker cache；新增Angular後只按需要加npm package cache，仍無容器發布或browser cache。

## 2026-11-30 Actions 維護

官方stable release重新核對後以完整commit SHA固定，版本註解留在workflow：

| Action | 穩定版 | Runtime |
| --- | --- | --- |
| checkout | 7.0.1 | Node24 |
| setup-java | 6.3.0 | Node24 |
| setup-gradle | 6.4.1 | Node24 |
| upload-artifact | 7.0.2 | Node24 |

Node24是action本身的執行環境，不改應用Java25。Hosted Ubuntu管理runner版本；若日後改self-hosted，需重驗Node24所需runner最低版本（一般v2.327.1，若checkout容器內使用認證git則v2.329.0）。

- checkout關閉persist-credentials，後續build不需git push；不開unsafe PR checkout、不改成privileged PR trigger。
- setup-java沒有重複cache；v6的Java problem matcher預設不啟用，錯誤仍在build log並使CI失敗。
- setup-gradle v6預設enhanced為專有實作，本案需求有限，明選basic，避免升級順便採用另一種快取授權／實作；不啟用Build Scan發布或dependency submission，不增加token權限。
- upload-artifact沿用壓縮archive與非hidden報告路徑，保留明確artifact名稱／14天retention，不上傳秘密或資料庫。
- 升級後必須重新驗實際hosted job與下載的報告；版本表不是通過證據。尚未測過的PR/fork／部署行為不宣稱已驗。

採完整SHA固定不等於永不維護；每次更新先核對官方release／migration及tag所指commit，再以獨立CI變更重驗。不新增未有需求的自動更新工具；未來需要時可再評估Dependabot。

## 已驗證的維護提交

2026-11-30，維護提交 [`8bcbd9c168f82ccacef6845af51eb74debe31d62`](https://github.com/junechen7414/pxgo-clone/commit/8bcbd9c168f82ccacef6845af51eb74debe31d62) 對應 [Backend CI run 46349058932](https://github.com/junechen7414/pxgo-clone/actions/runs/46349058932) 為 **success**，head SHA 一致。

- 四個鎖定 SHA 的 Actions、`check bootJar javadoc` 與報告上傳均成功；Gradle 顯示 **BUILD SUCCESSFUL in 53s，7 tasks 實際執行**，日誌確認 Javadoc task 已執行。
- 下載該 run 的 XML 核對：**5 suites、19 tests、0 failures／errors／skipped**。HTML／XML artifact 已上傳，保留至2026-12-14。
- 快取實際為 **Basic (read-only)，0 restored／0 saved**；工作分支沒有可還原項目，沒有將成功誤稱為 cache hit。Build Scan 未發布，dependency graph 關閉。
- 以上證據只對應該維護提交；後續記錄結果的 docs-only 提交不在 path filter 內，不會因此重跑，也不冒稱是同一次驗證。PR／fork 與 cache-write 路徑仍未實測。

## Angular 增量 CI

**2026-12-14 目錄調整：** `frontend/` 是新的最小學習起點，`frontend-legacy/` 保留購買／門市應用及全部測試。workflow 已加入新起點的鎖檔安裝與 strict build，再對 legacy 執行原有 Angular 測試、strict build、真 HTTP 與 Chromium gates；兩個 lockfile 都納入 npm cache key。新版沒有 test target，不用空測試代替驗證，也不因改名刪舊案例。這次尚未 push，以下歷史 hosted 結果不是新 workflow 的成功證據。

frontend workflow 由新舊前端、後端及自身相關變更觸發，使用 `.node-version` 的相容 Node。legacy 的 HTTP gate 以真後端與獨立 H2 file 驗契約及送單重播；Chromium E2E 在它之後執行，不借用個人電腦的 Edge／driver，也不以 HTTP 檢查冒充 browser 測試。

- setup-node `7.1.0` 由官方 release／tag 核對後固定完整 SHA；只負責 Node 與 pnpm store 的 package cache（`cache: pnpm`，兩個 `pnpm-lock.yaml` 為 key），不快取 node_modules 或 Angular build。`pnpm/action-setup` `v6.1.1`（完整 SHA `73e46992e05b19abd31f2f3c20e0e7370d762115`）先於 setup-node 安裝 pnpm，版本取自 `frontend/package.json` 的 `packageManager`（12.6.0）。
- Gradle 仍只有 setup-gradle basic 管 User Home；setup-java不另開cache，無額外actions/cache重管相同目錄。
- 同機開另一worktree仍需 `pnpm install --frozen-lockfile`，提交的鎖檔才是重建依據；cache只加速下載，不是版本來源或測試通過證據。
- **2026-12-23 改用 pnpm：** 兩個前端各自以 `pnpm-lock.yaml` 取代 `package-lock.json`（用 `pnpm import` 保留原相依版本），CI 依 `pnpm --dir <專案> install --frozen-lockfile` 安裝；步驟順序與 gates 不變，`playwright install` 改為 `pnpm exec`。pnpm12 對有 install script 的依賴要求逐一決定，各專案 `pnpm-workspace.yaml` 的 `allowBuilds` 將4項明確設為 `false`（與先前不批准一致）。本機已驗新版 build、legacy 161項、build、型別檢查、HTTP integration與Chromium E2E 3項；**這個workflow的hosted結果以PR最新head的checks為準，這裡不預先宣稱。**
- Angular JUnit與測試擁有的後端啟停日誌保留14天，不上傳DB、環境檔或完整工作區。HTTP runner會核對自有DB再正常關閉其JVM，不需公開shutdown或遠端JMX。
- 2026-12-01，功能提交 `b356253` 與獨立CI提交 `18df9118a95f0be74cc30cb4e95648420d318f3d` 已推送；以下兩個push run的head均為 `18df911`，結論皆success，並已下載XML核對，不借用舊main或PR #1結果。
  - [Backend CI 46582642770](https://github.com/junechen7414/pxgo-clone/actions/runs/46582642770)：7 suites、24 tests，0 failures／errors／skipped；測試、Javadoc、JAR與報告上傳成功。
  - [Frontend CI 46582642922](https://github.com/junechen7414/pxgo-clone/actions/runs/46582642922)：5 suites、31 tests，0 failures／errors／skipped；npm ci、strict production build、真後端HTTP／OpenAPI與重播整合成功，自有JVM正常退出0，報告上傳成功。不是瀏覽器E2E。
- 此輪setup-gradle日誌確實顯示cache還原；npm仍有4個原生相依install-scripts允許清單提示，未自動批准或隱藏，實際建置／測試成功。Flyway／H2驗證版本警告仍存在。
- docs-only push本身不在path filter內，不將上述push run冒稱為新docs提交的驗證。[PR #2](https://github.com/junechen7414/pxgo-clone/pull/2) 建立後，head `27483d4e5dac3facbc68dd045333c1e0eed41db8` 的 [Backend PR run 46583594887](https://github.com/junechen7414/pxgo-clone/actions/runs/46583594887)／[Frontend PR run 46583594908](https://github.com/junechen7414/pxgo-clone/actions/runs/46583594908) 均success，下載報告核對24／31 tests皆零失敗／錯誤／跳過。PR的path filter會考慮整個PR差異，文件同步提交仍可能重新觸發；最終合併前須核對最新head的檢查，不以這份紀錄替代。

## 2026-12-04：最小 Chromium E2E gate

- 專案exact-pinned Playwright Test1.65.2與Node24型別；先獨立strict TypeScript檢查，再執行兩條真後端購買案例。Angular CLI單元測試、strict build與既有HTTP gate均保留。日常 `test:e2e`先建JAR與Angular；CI前面已build，因此明確呼叫 `test:e2e:run`，不重複建置，也不略過型別檢查。
- 使用專案CLI `playwright install --with-deps chromium` 安裝配套瀏覽器與Linux相依，只跑Chromium、1 worker、retries0，首個失敗後停止，不以自動重試隱藏不穩定。
- 每案例自有backend PID、H2 file、JVM home／temp與port0，production靜態服務亦listen0；正常停止先核PID／DB再要求Spring／Hikari關閉及exit0。失敗診斷不阻斷其他清理，不能正常停止就明確失敗，不強殺或重用其他服務。
- `test-results/e2e/` 保存JUnit及每test啟停log，失敗另有screenshot／trace；不與unit XML／HTTP log互相清除。DB、browser cache、.env、helper class及整份OS temp均不複製或上傳。
- 不新增browser cache、容器、Actions升級、權限或跨repo副作用。兩條E2E不代表多瀏覽器、負載、重啟恢復或正式部署已驗。
- 新步驟仍須核對實際hosted head及下載報告，尚未通過的執行不先記成功；歷史31項Angular／HTTP的CI結果不當作新增E2E證據。

## 官方依據

- [setup-gradle v6：快取責任](https://github.com/gradle/actions/blob/v6.4.1/docs/setup-gradle.md)／[basic與enhanced實作授權](https://github.com/gradle/actions/blob/v6.4.1/DISTRIBUTION.md)
- [checkout 7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1)／[setup-java 6.3.0](https://github.com/actions/setup-java/releases/tag/v6.3.0)
- [setup-gradle 6.4.1](https://github.com/gradle/actions/releases/tag/v6.4.1)／[upload-artifact 7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2)
