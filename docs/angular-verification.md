# Angular 最小流程驗證

初次驗證日期：2026-11-30；2026-12-01依使用者試跑回饋續修，2026-12-02追加乾淨 local-dev 與庫存 UX，2026-12-04追加專案內 Chromium E2E。各節是當次證據，不以舊測試或 CI 代替後續增量驗收。這是本機合成資料的最小購買畫面，不是完整訂單、正式安全或部署驗收。操作只維護於 [legacy frontend README](../frontend-legacy/README.md)，HTTP 契約仍以後端產生的 OpenAPI 為準。

## 2026-12-09：門市唯讀待揀增量

PR #7 已由使用者合併，本輪於新工作區新增門市唯讀清單／明細與保留買方頁面的導覽。原購買流程與其測試保持不變；本機後端33／Angular161／Chromium3項、真 HTTP、strict build及桌面／手機截圖證據集中在[待揀驗證紀錄](store-picking-verification.md)，新 head CI 亦在該頁核對，不把本頁舊數目當成新切片驗收。

## 範圍與相依取捨

- 使用者以學習目標選定 Angular；採 Angular22.3.0、TypeScript6.0.3、standalone、signals、typed reactive forms、HttpClient 與 CLI 標準 Vitest／jsdom。沒有 router、全域 store、SSR、Material 或手動 Vite 設定。
- 經使用者確認，先只裝 Angular 開發／測試需要的相依；不採 Hey API、不存 OpenAPI snapshot，少量消費型別由測試及真後端核對。Playwright 專案相依及瀏覽器下載延後，不在本次偷偷加入。
- `package.json`／`package-lock.json` 保留重建依據；node_modules、build、報告及 DB 不入版控。換 worktree 可重新 npm ci，不依賴這個 job 的安裝目錄。
- 現有 Node24.11.1 不符合 Angular22。nvm 非互動安裝無進度已停止，原 Node／連結未切換或刪除；本輪使用官方可攜 Node24.22.3，下載檔 SHA-256 與官方清單相符。這是本次驗證工具，不是長期開發環境已更新的證據。
- npm 安裝成功，仍提示4個原生相依的 install scripts 尚未列入允許清單。未自動批准或關閉保護；目前測試／建置實際成功，不宣稱所有平台都不需處理這些提示。

## 後端增量

保留既有送單交易、receipt、V1／V2與原19測試的實質斷言；只補最小商品讀取與本機 scope 防誤送。唯讀商品資料取自目前DB，不暴露庫存或以fixture價格替代。

執行：

```powershell
.\backend\gradlew.bat -p backend check bootJar javadoc --console=plain
```

初次增量驗證1m10s通過；收尾再執行相同命令加 `--rerun-tasks --no-build-cache`，結果：**BUILD SUCCESSFUL in 3m32s；7 tasks全部實際執行，7 suites、24 tests，failures／errors／skipped均0，Javadoc無警告、JAR成功。** 所有測試用隔離暫存file DB。新增5項涵蓋商品名稱／現價變更、可售但缺貨仍列、profile與回應欄位、scope拒絕零寫入、相同scope重播，以及同DB重啟換scope但不帶header的既有重播相容性。尚未有本增量對應的hosted CI。

## Angular 測試與建置

使用相容 Node 執行：

```powershell
npm --prefix frontend test
npm --prefix frontend run build
```

收尾以 `npm --prefix frontend ci --no-fund --no-audit` 從鎖檔重建（291 packages）後再跑，結果：**5 test files、27 tests全通過；JUnit 27 tests、0 failures／errors。** 包含：

- 確認前不產key；保存後才POST，雙擊只有一個送單請求。
- 首次保存失敗零POST；結果保存失敗仍顯示已知receipt。
- 斷線、等待15秒逾時、500／503、非JSON或無法對應原要求的成功回應保留不明結果，不自動再買。逾時測試先確實失敗，再補RxJS timeout通過；停止等待不代表後端rollback，也不是SLA。
- 同分頁reload不POST；手動恢復沿用原key與原同意價，不受重讀商品名稱／現價影響。
- 全排除仍是正常已保存結果；首次明確400與先前已有不明結果的後續400分開。
- scope不同／409停止，不自動覆寫scope或換key；損毀儲存不靜默清除。
- 真正透過Reactive Forms的選取、件數、確認與送出，在zoneless下自動呈現非同步結果，沒有靠測試手動detectChanges掩蓋通知問題。

production build通過，Angular AOT、strict TypeScript、strictTemplates啟用；收尾輸出總量約253.64kB（預估傳輸69.42kB），這是CLI估算，不是實測效能或容量保證。

先有缺少流程／畫面實作的失敗測試，再補實作通過；不將預期的測試初始失敗當成產品執行故障，也不刪斷言湊綠燈。

## 真後端 HTTP 契約檢查

```powershell
npm --prefix frontend run test:integration
```

實際通過：啟動自有暫存H2 file／空閒port的JAR，核對執行中的OpenAPI path／消費欄位／nullable原因／整數範圍、商品資料、201／重播200／GET200、錯誤scope409。用有限庫存驗原要求2件、重播後另一新要求18件仍可全受理、再要1件才不足，證明不重複保留。

第一回合因測試將實際欄位名稱排序、預期值未排序而失敗；修正預期排列後完整重跑成功，欄位斷言未放寬。失敗及成功回合均要求自有JVM正常關閉、Hikari關閉與exit0。

此檢查不依賴瀏覽器或額外npm套件；以Node24原生TypeScript type stripping直接載入前端消費型別的回應辨識函式，真商品／receipt／排除／scope錯誤／輸入錯誤都經同一函式驗證，不只比手寫fixture。helper只連接runner擁有的PID，核對datasource URL後請求本機Boot admin MBean正常關context，不加正式shutdown端點、不強殺使用者程序。

## 真瀏覽器本機證據

使用本機已存在的Playwright-core驅動與獨立Edge context；沒有安裝repo Playwright相依、使用個人瀏覽器profile或修改來源Playwright repo。先以production靜態輸出＋測試用本機HTTP proxy＋真JAR／新H2 file實跑；收尾另以Angular CLI相同的dev-server target／開發proxy再跑一輪。為能正常停止Windows測試程序，暫存驅動透過Architect啟動serve target，完成後呼叫builder的stop介面；不是強殺程序，也不冒稱已實測互動終端的Ctrl+C。兩輪都用新DB／空閒port，不更改版控中的proxy目標。

實際操作：

1. 勾選白米2件、雞蛋3件，確認畫面後送單。
2. 真後端先完成201；驅動取得真receipt後才刻意丟失送回瀏覽器的回應，不是阻止請求抵達後端。
3. 顯示「結果待確認」；同分頁reload後POST數仍為1。
4. 按「確認原購買意圖」：原key／原內容重播200，receipt與首次結果一致；再按後端唯讀查詢200。
5. 有限庫存驗保留只有一次；刻意另買後全數不足，畫面仍為已保存首次結果，不是系統錯誤。
6. 桌面1280px與手機390px截圖已實際讀取，沒有水平頁面捲動；逐項受理／排除、key與receipt ID、非供應保證文案皆可見。pageerror為空。
7. 測試服務與瀏覽器正常收尾；Spring／Hikari正常關閉、自有JVM exit0。使用者日常DB、local-dev DB、IDE與其他程序不動。

開發伺服器第一次驗證已顯示正確receipt，但頁面navigation使CDP先前回應內容失效，驅動在讀取response body時中斷。修正為在轉送介面先讀真回應、再交付瀏覽器；新隔離DB完整重跑成功，原key／內容／receipt與一次保留斷言均未移除。兩回合都透過正常介面關閉dev-server與Spring／Hikari，自有JVM exit0。

驅動／截圖／DB只在job暫存，不是版控中的測試工程。**不能因此宣稱repo已有可重現的瀏覽器E2E或CI browser gate。**

## 2026-12-01：使用者試跑回饋

使用者已實際啟動 Angular 並操作畫面；當前終端核對為 Node24.22.3，先前Node版本門檻已解除，未由本輪代理切換全域連結。

- 移除商品選擇頁多餘的「重新讀取現價」按鈕。開頁／瀏覽器重新整理仍自動GET商品，讀取失敗提示改為確認後端後重整；結果不明狀態的環境檢查不是一般讀價操作，保留原有安全恢復流程。
- 確認步驟加入各項小計與「要求總計」，只由凍結的件數／同意價計算，標明不是最終應付金額，不加API／DB欄位。既有正整數int32上限相乘可能超出JS number安全整數，因此僅畫面計算使用bigint，格式化不轉回number；HTTP／sessionStorage仍保存原來的number欄位，不序列化bigint。
- 新增畫面測試先確認缺少按鈕移除／金額顯示會失敗，再補實作；包含80×2＝160、60×3＝180、總計340，確認後重讀價不改原總計，以及最大int32乘加仍精確。
- 最新完整 `npm --prefix frontend test`：**5 test files、31 tests全通過**；production build通過、無CSS budget警告。中途CSS超過4kB警示235 bytes，以共用／精簡重複樣式修正，未提高budget或關閉警告；輸出大小仍只是CLI估算，不拿bundle大小當實測效能保證。
- 用新的隔離file DB／空閒port，真Edge分別操作Angular CLI開發proxy與最終production輸出，驗沒有讀價按鈕、reload自動GET、小計160／180及總計340，桌面／390px手機截圖已讀取，手機商品列靠左且無橫向捲動。重新驗真201後丟回應、reload無自動POST、原key／內容重播200與GET200、有限庫存只保留一次、全排除正常呈現；dev-server正常stop，Spring／Hikari正常關閉且自有JVM exit0。未操作使用者正在試跑的DB或程序。
- 另以自有隔離DB重現Flyway的H2驗證版本警告，真HTTP仍通過，但檢查「警告應消失」的診斷斷言如預期失敗。`dependencyInsight`核對為Boot4.2.0 BOM管理Flyway12.11.0／H2 2.5.252；官方12.11.0的H2Database驗證門檻是2.3.232。Maven Central清單中12.x最高仍為12.11.0，沒有後續同主版修正；已核對13.13.0原碼的門檻為2.5.252，但未驗本案Boot與Flyway13的整合，不能把門檻更新當成整組相容保證。暫保留Boot管理的組合，未改依賴、migration或logger；跨主版升級留獨立維護核准／隔離升級測試，不降H2、不清DB或靜音。警告原因已查明，**警告本身尚未消除**。依據：[官方版本清單](https://repo.maven.apache.org/maven2/org/flywaydb/flyway-core/maven-metadata.xml)、[12.11.0 H2Database](https://github.com/flyway/flyway/blob/flyway-12.11.0/flyway-core/src/main/java/org/flywaydb/core/internal/database/h2/H2Database.java)、[13.13.0 H2Database](https://github.com/flyway/flyway/blob/flyway-13.13.0/flyway-core/src/main/java/org/flywaydb/core/internal/database/h2/H2Database.java)。

## 2026-12-01：提交前指定 key 與 currency 核對

使用者明確確認 Swagger 的實際 curl 帶 `413123e6-0f2c-4ebe-9cd7-fca07bea43bb`，但其 Console 所見 key 不同；另指出 POST／GET 的 Swagger 回應仍見 currency。本輪不以「只是範例」或猜測資料檔解釋掉，也未寫入或重啟使用者正在試跑的應用／DB。

- 加強既有HTTP回歸：指定上述key，依POST回應id查測試DB，buyer_id=1且submission_key原樣保存；replay／GET不增加保留。POST201／200、GET200 body明確沒有currency；生成JSON／YAML、request／response schema／example也沒有該欄位。
- 最新提交前完整後端命令加 `--rerun-tasks --no-build-cache`：**BUILD SUCCESSFUL in 3m26s，7 tasks實際執行，7 suites、24 tests、0 failures／errors／skipped**；Javadoc與JAR成功。Angular另重跑 **31 tests與strict production build通過**；真HTTP整合亦通過。
- 在新隔離file DB／空閒port，真Edge操作Swagger Try it out，核對實際header及curl均為指定key；POST201回應id=`1bba665a-8a0d-49a9-9a6d-763c397fa362`、Location與id一致。原key／原內容POST200、GET200皆回相同receipt，異內容409。
- 同一JVM的H2 Console使用該次絕對file URL＋IFEXISTS登入，查 `DATABASE_PATH()` 核對確為自有測試檔，再依回應id查出buyer1及完全相同的submission_key。總紀錄數1，白米book20／reserved2／available18。Console與Swagger截圖均已實際讀取。
- Swagger POST200／201與GET200的Schema／Example Value，以及真201／重播200／GET200，皆無currency；它們引用同一個只有id／submittedAt／items的receipt。另唯讀核對使用者本機8081當時產生的OpenAPI JSON／YAML也無currency，但這不等於使用者先前畫面差異已歸因。
- 自有測試JVM正常退出0，Spring／Hikari正常關閉。**隔離測試沒有重現使用者現場key或currency差異，現場原因仍未確定**；需以相同應用URL、回應id、Swagger所載spec與Console實際檔案進一步對照，不能宣稱已修正一個未重現的產品缺陷。

## 2026-12-01：前端分類與架構導讀 review

- 保留purchase功能範圍，內分 `pages/`、`services/`、`models/`；頁面的TS／HTML／CSS及spec同行，其他spec隨被測service移動。根component與真HTTP runner的型別引用同步更新。
- 已檢視Git rename差異：11個原始碼／測試檔搬動，程式內容只有必要import路徑變更，HTML／CSS、型別與測試斷言不變。沒有改購買行為、DI範圍、HTTP契約或套件版本。
- 移除未使用的空 `public/` 與 `angular.json` assets設定。三份tsconfig保留原用途，不為少檔案而混用正式／測試型別。
- `frontend/README.md` 補責任目錄、閱讀順序、資料流、DI／訂閱、CLI骨架來源與設定用途；指令表同列worktree根目錄／frontend目錄寫法，並示範dist產物。
- 本機重新執行 `npm --prefix frontend test`／`run build`／`run test:integration` 全通過：**5 test files、31 tests、0 failures／errors／skipped**，strict production build無budget警告；真後端辨識函式的新路徑可載入，HTTP201／重播200／GET200／scope409／一次保留與正常JVM退出0皆通過。本輪未改後端，未將既有後端24測試誇稱為本輪本機重跑。
- 以既有獨立Edge驅動操作新production輸出與新H2 file／空閒port，驗確認金額160／180／340、真提交後丟回應、reload零自動POST、原key重播200及GET200、一次保留與全排除；桌面／手機截圖已讀取，自有Spring／Hikari正常關閉且exit0。沒有新增Playwright相依或操作使用者DB／程序。
- 本次整理獨立提交至同一PR #2，提交前的本機證據不替代新head的hosted CI；以PR當前head與Actions報告為準，不再為記錄CI結果反覆追加文件提交。先前 `70b4dd2` 的合併指令不再沿用，review通過後才合併；下一個local-dev／庫存切片仍未開工。

## PR #2 的 CI、交付與當時未驗界線

- 功能已以 `b356253799ed9c1cea85b77921823f8a7c801d4c` 提交，CI／規範獨立以 `18df9118a95f0be74cc30cb4e95648420d318f3d` 提交並推送。2026-12-01對應head `18df911` 的 [Backend push CI 46582642770](https://github.com/junechen7414/pxgo-clone/actions/runs/46582642770) 與 [Frontend push CI 46582642922](https://github.com/junechen7414/pxgo-clone/actions/runs/46582642922) 皆success；下載XML確認後端7 suites／24 tests、前端5 suites／31 tests，failures／errors／skipped皆0。
- Backend測試／Javadoc／JAR與Frontend鎖檔安裝／strict build／真HTTP整合皆成功；HTTP runner正常關閉自有JVM並確認exit0。報告上傳成功，非browser E2E。新CI證據只對應上述head；其後docs-only保存紀錄不在workflow path filter，不能冒稱已由同run驗證。
- 使用者明確確認PR發布後，已建立 [PR #2](https://github.com/junechen7414/pxgo-clone/pull/2)，base main、head分支 `feat/angular-purchasing`；分支與worktree保留，尚未合併。PR head `27483d4e5dac3facbc68dd045333c1e0eed41db8` 的 [Backend PR CI 46583594887](https://github.com/junechen7414/pxgo-clone/actions/runs/46583594887)／[Frontend PR CI 46583594908](https://github.com/junechen7414/pxgo-clone/actions/runs/46583594908) 均success，下載XML再次確認24／31 tests、0 failures／errors／skipped，Frontend真HTTP檢查與正常停機成功。這些證據只對應該head；本次保存PR證據的後續文件提交不冒稱是同一run驗證。
- 初版先交使用者試跑；使用者於2026-12-01明確要求先提交／推送現有里程碑、開PR並驗CI，再做下一切片。此指示取代先前等待提交的界線，不包括代理合併或直接推main。既有PR #1由使用者以`1f89b3f`合併的CI是先前里程碑，不能作本次增量證據。
- 可重現Playwright工程／CI E2E、所有錯誤畫面的真瀏覽器操作、使用者日常Node升級與互動終端啟停、深色主題完整視覺檢查、關分頁後恢復／跨啟動POST恢復、正式認證與部署均未完成。
- sessionStorage不是可靠備份；scope不是認證。後端重啟即停止舊scope POST，即使同DB亦然；已知receipt可唯讀查詢，只有key的跨啟動不明結果需人工核對。未做永久環境識別、取消／釋放或自動到期，受理後仍持續占量。

## 2026-12-02：乾淨 local-dev 與庫存 UX

PR #2 最終 head `4eb28cf` 已由使用者合併為 `338d85c`；分類整理不是本節新功能的驗收。本切片另在 `feat/local-dev-stock-ux` 實作，保留 worktree 與舊分支，不操作原 checkout。

### 改動與回歸

- local-dev 預設每次 context 啟動選一個新的 H2 embedded file，舊檔不清除；明確 datasource URL 仍沿用原檔。啟動日誌提供指向同一實際 DB、含 `IFEXISTS=TRUE` 的 Console URL，不增加 HTTP 路徑或模式欄位。
- 商品讀取只新增 `availableQuantity`，以帳面量減保留量計算；0 仍列出。畫面載入即顯示缺貨、停用勾選及數量並留空；有貨顯示上限。手打超量立即就地提示、不等 blur、不截短輸入，無效時不能確認；新意圖上限不套到原意圖重播。
- 舊 scope 明確標示上一輪，只有使用者按「開始新一輪測試」才清本分頁恢復紀錄；不產 key、不 POST，也不取消舊要求／釋放保留。相同 scope 衝突、損毀資料與清除失敗仍保留紀錄。
- 回歸先抓到環境讀取中／失敗時可另買清紀錄；獨立只讀 review 又抓到「後端重啟但頁面未重整，舊清單仍 ready」的同類問題。receipt／明確拒絕兩個測試均實際失敗後，改為另買先 fresh GET、核對同一 context，成功才清除；讀取失敗、scope 改變、重按或清除失敗都不丟掉原結果。
- Swagger 有一般購買與逐項混合驗證兩個具名範例，保留刻意超量、不可售、異價與不存在商品的後端測試入口；切換內容需新 UUID。沒有新增套件、profile、模式布林或 context 欄位，V1／V2 與相依版本未變。

### 本機命令與結果

驗證環境：Temurin25.0.4、Node24.22.3、npm11.19.1。

```powershell
.\backend\gradlew.bat -p backend check bootJar javadoc --console=plain
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run test:integration
```

- 後端 **7 suites、26 tests，failures／errors／skipped 均 0**。新增預設雙 context 回歸核對各自新檔、初始商品／零購買、scope 改變、舊檔購買與保留仍在、`DATABASE_PATH()` 與 Console 日誌一致；既有明示同檔重啟、冪等、並行、rollback 與隔離 guard 均通過。完整檢查 1m59s（2 tasks 執行、5 up-to-date）；其後只修 Javadoc 用字，再驗編譯／Javadoc 成功，測試為 up-to-date，不冒稱全部重跑。
- Angular **5 test files、47 tests 全通過，JUnit failures／errors 為 0、沒有 skipped testcase**；包含超量即時提示、0 庫存、不同 scope 重建未選取表單、原 key 在可用量 0 恢復，以及上述另買保護。strict production build 成功、無 budget 警告。
- 最終 JAR 的真 HTTP 檢查通過：前端實際辨識函式接受 live JSON／OpenAPI、可用量隨保留更新、0 仍列、201／原意圖 200／GET200／scope409／一次保留。自有 Spring／Hikari 正常關閉、JVM exit0。

### 真 Edge 與雙啟動

用既有獨立 Edge context 操作 production 輸出，自有暫存 home／新 H2 file／空閒 port；不連使用者的開發服務，不新增 repo Playwright 相依。

1. 商品剩 1 件時 ArrowUp 不會超過 1；輸入 `999999` 時焦點未離開便顯示紅色提示，輸入仍為原值，不能進確認、零 POST。
2. 確認後由另一意圖取走最後一件，真送單正常逐項排除；後端已提交 201 後刻意丟失回應，reload 零自動 POST，available 已歸零仍能以原 key／內容手動取得同一 receipt 200，沒有再保留。
3. 另買載入後，缺貨項主動標示、勾選／數量 disabled、數量空白；桌面1280px與手機390px截圖已實際檢視，無水平頁面捲動。
4. 第一個自有後端正常退出，再於同暫存 home 啟動第二個；新 UUID 檔、初始可用量20／2／20、購買紀錄0。透過第二個 JVM 的 H2 Console 核對目前實際路徑，再登入已停止的第一輪檔，確認舊檔仍有6筆購買要求、保留合計42，沒有被清除。
5. **不重整舊頁面直接按另買**，fresh GET 發現 scope 已變，舊 sessionStorage 原樣保留並顯示上一輪；再 reload 仍不 POST。只有明確按新測試才回未選取表單，這一步也不 POST。新檔查舊 receipt 為404，不把上一輪結果當本輪資料。
6. 真正切換 Swagger 下拉的兩個具名範例，由 UI 填入各自 request body、用不同 UUID Execute，皆201；一般範例全受理，混合範例依序為受理／不足／不可售／異價／不存在。生成文件無 currency，context 仍只有 buyerId／scopeToken。
7. pageerror 為空；兩個自有 JVM 都經核對 datasource URL 的正常關閉介面停止，Spring／Hikari 關閉且 exit0。Console、缺貨、超量、上一輪與新一輪截圖均已檢視。

第一輪驅動在讀牛奶 POST body 時遇 CDP response body 失效；應用已正常顯示受理結果，自有 JVM 亦正常停止。只修暫存驅動為轉送前讀真回應，再以新資料完整重跑通過；未刪斷言或放寬結果。最終再以包含另買 scope 修正的 build 跑完整第三輪，全部通過。

本節記錄提交前本機證據；hosted CI 必須另核新 PR 的確切 head SHA 與報告，不沿用 PR #2 綠燈，也不為記錄 CI 再反覆追加文件提交。暫存驅動／截圖／DB 不提交或上傳，不等於已建立 repo 可重現 E2E。UUID 路徑碰撞的拒絕分支未刻意注入；Flyway／H2 版本警告仍保留，Flyway13與完整 E2E 各為後續獨立切片。

## 2026-12-04：專案內最小 Chromium E2E

從已合併 Console PR #5 的 `f0846bb` 建立獨立 `worktree-browser-e2e`；清理流程文件仍由 PR #6／`170c151` 獨立審查，未混入本輪提交。Flyway13與Console預填已各自合併，前節的「尚未」僅指當時狀態。

### 工程範圍

- 明確安裝核准後，加入exact-pinned `@playwright/test` 1.65.2與 `@types/node` 24.10.1；lockfile只增加它們與必要傳遞相依，既有Angular／TypeScript／Vitest版本不變。配套Chromium159.0.8154.6（Playwright build1255）及其headless shell／FFmpeg等元件下載到job本機cache，不用個人Edge或全域driver。
- config只跑Chromium、1 worker、retries0、maxFailures1；`tsconfig.e2e.json`做config與測試的獨立strict noEmit檢查，原三份Angular tsconfig不變。fixture與案例位於 `frontend/e2e/`，不增加Page Object／通用服務框架或修改購買程式。
- 每個test獨立建立真JAR程序、明確H2 absolute file URL、JVM home／temp、backend port0、production靜態服務／同源API代理listen0與browser context。不讀.env或開日常DB，不掃描／重用8081／4200服務。
- fixture明確追蹤route handler完成與錯誤；診斷、browser、proxy、backend各自收尾，不因一項失敗跳過其他資源。沿用StopBackend.java核對自有PID／exact datasource URL後正常關context，再要求exit0及Spring／Hikari關閉日誌。核對Playwright來源後，因setup／teardown共用fixture預算，外層設6分鐘以涵蓋120秒readiness與各步正常清理；各操作原deadline、60秒案例期限及整輪10分鐘均不放寬。

### 兩條永久案例

1. **正常明確送單：**真UI選白米2件、review總計160且零POST；按submit才真201，receipt受理2件、頁面固定結果及非供應保證文案正確，真商品GET可用量18、GETreceipt同答案。
2. **已提交但回應遺失：**一次性route先用 `route.fetch` 真送後端、確認201並讀receipt，才abort瀏覽器交付；maxRetries／maxRedirects均0。相同page／context reload保留sessionStorage，商品GET完成且recover可用時POST仍1；明確recover送原key／scope／body，真200且完整receipt一致、總POST2、可用量仍18不是16。不阻止請求抵達、不mock成功、不在轉送後再continue多送一遍。

### 已執行的檢查

- 未改後端的 `check bootJar javadoc --no-daemon --console=plain`：**BUILD SUCCESSFUL in 1m52s，7 tasks實際執行；7 suites、28 tests，failures／errors／skipped皆0**。
- 新相依安裝後，Angular **5 suites、47 tests全通過**，strict production build成功、無budget警告；既有真HTTP gate通過、own JVM正常退出0。原4個native install-script允許清單提示仍在，未自動批准。
- `test:e2e -- --list` 經strict型別檢查後只探索上述兩項；第一輪永久Chromium E2E **2 passed（1.2m）**，兩個自有後端PID56648／37616皆正常Spring／Hikari關閉、exit0，JUnit2 tests／0 failures／errors／skipped。

### 故意失敗的收尾實驗

另建本次暫時probe，在真頁與商品已載入後故意斷言失敗。驗證其failure screenshot、可讀的trace ZIP（13 entries）、backend診斷均產生，後端PID48776正常關閉及exit0；畫面截圖已實際檢視。這是工具故障路徑證據，不計入永久案例通過數。

`maxFailures: 1` 時Playwright額外把「Testing stopped early」送進全域onError摘要，曾顯示1個不屬於test的error；已查本機精確版runner來源，再只於診斷命令指定 `--max-failures=0`，確認僅預期的1 failure／0 errors、沒有額外teardown錯誤。正式config保留maxFailures1，未忽略錯誤或放寬測試。probe的source／報告已另存scratch，暫時spec已移除，最終suite仍只有兩項。

### 鎖檔重建與最終驗證

從 `npm ci --no-fund --no-audit` 依鎖檔重建296 packages後，重新執行Angular測試、strict production build、真HTTP與E2E，整串成功：**Angular47 tests、E2E2 tests，failures／errors／skipped皆0**；build無budget警告，HTTP的自有JVM正常退出0。第二輪E2E同樣2 passed（1.2m），各自使用全新資料檔與隨機port，後端PID14460／26944皆正常Spring／Hikari關閉、exit0。無自動重試，第一輪與第二輪均完整通過。最後僅補足共用fixture預算後再跑第三輪，兩項仍全過（50.9秒），後端PID51976／20548皆正常退出0。

暫時失敗probe已移除，`frontend/e2e/`永久只有fixture與兩案例spec；失敗診斷另存job scratch。30個本機文件連結及 `git diff --check` 通過。hosted CI仍須核對本切片確切head、實際Chromium步驟與下載的unit／E2E XML，不能借舊main或PR #6文件驗證；不為保存CI結果反覆追加文件提交。

### 未驗界線

本輪僅兩條購買流程、Chromium／桌面；未驗Firefox／WebKit／手機矩陣、H2 Console完整瀏覽器工程、壓測、跨啟動不明結果恢復或正式認證。強制終止test runner／斷電不能保證fixture清理；正常shutdown無法證明時明確失敗，不強殺其他程序。DB、helper class與Console暫存設定不複製／上傳；CI只保留合成資料的測試報告、必要日誌及失敗trace／截圖。

## 2026-12-08：整體前端品質與 E2E 重構

依使用者試跑回饋擴大PR #7範圍：不只拆fixture，先分析應用頁面、流程、API／storage、models／decoder、Angular測試、HTTP gate及TS／npm／CI。已確認原定位沒有一致優先使用語意，因此以 `getByRole → getByLabel → getByText → getByTestId` 與具名POM重整，保留真前後端fixture。

### 各區的改／保留理由

| 區域 | 處理 |
| --- | --- |
| 頁面／呈現 | form協調仍在component；純bigint金額與錯誤／欄位文案放presentation，Map保留未知碼／原型名稱fallback；clipboard回饋為頁面狀態，不再覆蓋Flow notice |
| 流程 | 原意圖／scope／另買保護不變；通知具名、對外readonly，template與命令共用canStartAnother computed，catalog套用與明確拒絕判定具名化 |
| 資料邊界 | 重複上限／協定字串具名化、isIntent與receipt item guards分清責任；storage原key／version／資料形狀保留，未知排除碼仍可安全辨識 |
| Angular測試 | memory storage／獨立資料factory／TestBed頁面driver放testing，僅spec project包含；wire字串與金額／HTTP期望仍獨立，不匯入實作常數自證 |
| E2E | spec只保留兩條意圖情境；POM私有具名Locator與purchaseUi、network POST觀察、真GET API、backend／frontend／browser具體owner分開；typed fixture依賴反向清理 |
| 設定／命令 | solution references補E2E，CLI typecheck仍保留；預設一鍵build後測、CI使用prebuilt入口，無新套件或快取政策變動 |
| HTTP runner／shell | 已分析後保留既有run.mjs及StopBackend；不順手擴成通用SDK或改兩套驗證生命週期。app root／bootstrap／global tokens／ignore維持清楚原責任 |

### Selector 與舊斷言對照

- review／submit／recover：原testid → 具名region內的button role＋name。
- 商品列／控制：原自訂data屬性與無名稱role → 真fieldset／legend群組、aria-labelledby將可見商品名與ID連結，群組內依checkbox「選擇此商品」／spinbutton「件數」操作；庫存為description不混在名稱。
- 紀錄ID／供應文案：原class／tag鏈 → 結果region內visible text；結果項用listitem＋商品文字。
- 要求總計：region內「要求總計」及精確金額文字即可，E2E不需沿用testid。沒有first／nth或執行時selector fallback；既有testid保留供Angular driver等既有用途。
- HTTP201、受理2件、確認160／零POST、原key／scope／body、reload零自動POST、真200同receipt與available18不是16全部保留，並非縮減案例以換可讀性。

### 已取得的增量證據

- 真tsserver：改前playwright.config.ts歸inferredProject，reference修正後app／unit／config／新fixture／POM／testing helper全歸正確configured project，語意diagnostics空；不以CLI成功冒稱IDE已驗。
- 頁面語意與clipboard ownership測試先實際失敗；欄位名稱測試安排另先修正為已產生原意圖，不把測試錯誤當產品缺陷。重構後page11／presentation13／flow26共50項通過；其後全套當時6 suites／67項通過，資料邊界切片的最終數量另核，不將中途數量當最終。
- Windowshelper原先找不到gradlew.bat，明確相對路徑後bootJar成功；故意無效JAVA_HOME證明建置失敗不進Angular或Playwright，沒有更動全域環境。
- 第一輪語意E2E抓到Angular移除legend空白、groupname與POM不同，截圖及accessibility snapshot已檢視；以真aria-labelledby關聯修正，不改回CSS或模糊比對。修正後兩項真E2E通過（46.2秒）、PID45280／14912正常Spring／Hikari停止及exit0。

### 本機最終結果

- **Angular7 suites、91 tests，failures／errors／skipped皆0**；原47項行為保留，增加呈現fallback／clipboard ownership／欄位group、另買computed與1／100／101項、int32、receipt排序／形狀、storage失敗保全等44項案例。資料邊界39項characterization先通過，再拆guard／API／storage後全套通過。
- strict production build成功，最終main260.42kB、styles732bytes；商品fieldset樣式一度超原4kB warning門檻144bytes，移除重複繼承／合併相同樣式後回門檻內，**未提高budget**。
- 預設 `test:e2e -- --headed` 完整執行JAR→Angular→typecheck→Chromium，兩案例全過（58.4秒），PID36704／59956正常exit0；另獨立真HTTP gate通過並正常停止。這不是只直接跑prebuilt入口。
- 再將本工作區自有JAR與dist/index暫存移開，以預設單一命令重建：bootJar真執行1task／3up-to-date，Angular重新產生index，兩案例全過（37.7秒），PID19068／54812正常Spring／Hikari關閉及exit0。沒有碰DB／.env／全域設定；舊產物只留scratch診斷。
- 未改後端，再跑 `check bootJar javadoc --no-daemon --console=plain` 成功（51秒），**7 tasks全up-to-date**，不冒稱28項後端測試重新執行；保留先前有效XML及本輪真JAR／HTTP證據。
- 四種臨時故障探針逐一實跑：案例失敗、route handler失敗、後端／frontendready後dependent setup失敗、截圖診斷失敗。錯誤均保留預期原因，四個後端PID56532／48504／45504／6812正常exit0，另核程序均不存在；診斷失敗仍完成其餘清理並保留trace／backendlog，不隱藏錯誤。探針另存scratch並已從永久suite移除。
- 桌面1280px及手機390px商品選擇、手機確認與結果均真Chromium截圖且已檢視，無水平頁面捲動；視覺探針正常停止PID55548後移除，不計入永久兩項購買測試數。
- 永久POM只用具名role與必要visible text，沒有CSS鏈、first／nth或testid搶先；spec零DOM selector、兩項永久案例。18個本機檔案連結及獨立清理錯誤合併檢查通過，保留unit／HTTP／E2E各自報告。

以上為提交前本機證據。新head的Ubuntu CI與下載報告仍須另核，不借 `97462b6` 舊綠燈、不為記錄CI結果反覆增加文件提交。
