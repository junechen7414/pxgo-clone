# 門市唯讀待揀驗證

2026-12-09；本輪基準為 PR #7 已合併的 `c28226a`，在獨立 `store-picking-readonly` 工作區實作。此頁記錄執行證據與限制，不是 HTTP 規格；唯一當前契約仍是執行中產生的 OpenAPI。操作見 [backend](../backend/README.md#門市唯讀待揀)／[legacy frontend README](../frontend-legacy/README.md#門市待揀只讀不是登入)。

## 範圍與資料保護

- 門市可查所有測試買方的待揀要求／明細；只列已受理且目前仍有有效保留的商品。名稱、單價及受理量使用原快照，另列目前有效保留量；下架、改價或買方停用不隱藏原工作。
- 查詢是唯讀派生視圖，不是 Order、供應狀態、認領或正式權限系統。沒有供應回報、取消／釋放、自動到期或庫存寫入。
- 原送單、receipt、冪等重播、entity 與 V1／V2 不變；未新增 migration 或相依套件。沒有操作來源兩個 repo、日常 DB、個人瀏覽器設定或既有鎖定空目錄。
- 所有後端測試使用自行擁有的暫存 file DB／隨機 port。HTTP／Chromium 測試延用既有具體資源 owner 與正常 Spring 關閉，不用強殺處理失敗，也不把 DB 複製到報告。

## 後端紅綠與完整檢查

先新增 `StorePickingIntegrationTest` 並執行：

```powershell
.\backend\gradlew.bat -p backend test --tests com.pxgo.StorePickingIntegrationTest --no-daemon --console=plain
```

**Before：**測試成功編譯；5 項中 4 項因待揀路由尚不存在而回 404，非 local-dev 應維持 404 的案例通過。這是實際執行的紅燈，不是手動假造回應。

**After：**新增 `StorePicking` 唯讀 JPA 投影、具名 DTO 與本機 controller。原 5 項及 `LocalWebToolsIntegrationTest` 3 項通過；精確路徑數由 3 改為 5，沒有移除既有契約檢查。首次編譯曾誤把陣列大小寫在 `@Schema`，改為既有 `@Size` 後才執行查詢；建構式 Javadoc 的兩個摘要警告亦補齊，未靜音或停用檢查。

後端提交 `e25427f` 前執行完整命令：

```powershell
.\backend\gradlew.bat -p backend check bootJar javadoc --no-daemon --console=plain
```

結果：**BUILD SUCCESSFUL in 52s；33 項／8 個測試類別，0 failures／errors／skipped。7 tasks：5 executed、2 up-to-date；其中 test、bootJar 與 Javadoc 本輪實際執行，Javadoc 無警告。** 不是宣稱 7 tasks 全部重跑。

新增 5 項測試涵蓋：

- 空清單、混合要求僅計仍待揀的商品、全排除不列入、同 key 重播不重複。
- 跨兩位買方；改名／改價／下架及買方停用後仍讀保存快照；不洩漏意圖 key 或開發 scope。
- 按首次時間／ID 排序、同時間 tie、每頁大小、hasNext 與超出最後一頁的 200 空結果；受理量與目前有效保留量分開。
- 非數字、負數、空值、size 邊界、offset 溢位與不完整 UUID 的 400；缺少／全排除／已無有效保留的 404。
- 明確沿用同一份 file DB 正常關閉／重啟後待揀仍相同；非 local-dev 兩入口皆 404。
- 成功／失敗 GET 前後逐值比較 buyer、stock、購買要求與行，並核對原 receipt 不變。測試中的 SQL 只在自有 DB 準備未來進度形狀，不是新增正式供應／解除保留入口。

契約複核另發現共用 `ApiError` 的列舉還缺新的待揀查無結果 code。先在真正生成的 OpenAPI 加斷言，執行單一工具測試確認紅燈：缺 `PICKING_REQUEST_NOT_FOUND`；再補 metadata 與適用範圍說明，未擴張送單 handler。另補最大合法 JPA offset 的真 H2 邊界。再次執行完整 `check bootJar javadoc`：**58s 成功，33 項／8 類別全過，0 failures／errors／skipped，5 executed／2 up-to-date，Javadoc 無警告**。

## 前端與跨層驗證狀態

根入口先以 3 個表格案例驗 editing／confirming／uncertain 切換前後應保留同一購買頁、表單與分頁資料。新增導覽前，原入口案例通過，3 個新案例都因缺少「門市待揀」操作失敗；之後才補導覽與延後建立的門市頁。

門市資料辨識、GET、流程與頁面分別先執行缺少實作的測試，再補上實作。資料辨識保持零 runtime import，以 Node 原生 `.ts` 載入供真 HTTP runner 使用；不為 resolver 差異修改 TypeScript 設定或引入 loader。前端子工作未完成實作時由主線接手，不將部分交付當作已完成。

本機執行：

```powershell
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run test:integration
npm --prefix frontend run typecheck:e2e
```

- **Angular 161 項／11 檔全過，0 failures／errors／skipped**，XML 已核對。原 90 項 purchase 測試全部保留，root 原 1 項擴為 4 項；門市新增 decoder39／API12／flow10／page6。這些含 TestBed／假 HTTP，不冒稱都是狹義單元測試或真瀏覽器。
- 涵蓋未知 JSON、UUID／時間／int32／唯一值、分頁／hasNext／offset、明細 ID 不符、404 與技術失敗分開、15 秒取消等待不重試、分頁與重讀、取消舊請求／銷毀清理、較後空頁可返回。根導覽驗同一個購買頁保留 editing／confirming／uncertain 及表單／原意圖；切換前後 storage 的 get／set／remove 都沒有被呼叫，亦無額外 POST。
- **Strict production build 成功，無 budget 警告**；initial raw277.67kB、estimated transfer74.42kB。這是 CLI 大小估算，不是效能測量。
- **真 HTTP gate 成功**：實際產生的五條 OpenAPI 路徑、門市僅 GET、DTO schema／錯誤碼、真清單／明細可通過前端 decoder、未知／全排除 ID404、重播不重複待揀、GET 前後商品資料相同；原201／200／GET／scope409／有限庫存一次保留斷言全留。自有 Spring／Hikari 正常退出0，日誌留在 ignored 報告。
- **E2E strict noEmit 與三條永久 Chromium 案例全過（1.0m）**。新待揀 POM／fixture 重用既有 backend、frontend、browser owner；原兩個購買 E2E 保留，另驗門市空清單、真送單後查清單／固定明細、真正 GET 刷新、切回買方原 receipt／原意圖 key／scope／同意內容不變、POST 仍1次且 available18。
- XML、三份案例啟停日誌已核對：三個不同 H2 file，Spring／Hikari 全正常退出0。報告沒有 DB／`.env`／helper class／JAR，原 HTTP log 與 unit XML 未被清掉。
- 另用一個臨時真瀏覽器案例實際操作並檢視1280px桌面空清單／明細、390px手機明細／切回買方結果截圖，手機 `scrollWidth <= innerWidth` 通過，買方／門市隱藏狀態正確。該案例5.8s、含資源啟停36.2s成功，自有後端正常退出0；截圖與診斷只留本機暫存，不發布／提交，也不計入三條永久案例。檢視後移除臨時spec，沒有覆蓋永久JUnit。

## Hosted CI

本輪交付於 [PR #8](https://github.com/junechen7414/pxgo-clone/pull/8)，不是 PR #7 的舊綠燈。初版 head `ec5a0aee434aa616a167e747d32d1fc2d696c6f6` 的四個 run 已成功：

| 事件 | Backend | Frontend |
| --- | --- | --- |
| push | [48214922936](https://github.com/junechen7414/pxgo-clone/actions/runs/48214922936) | [48214922954](https://github.com/junechen7414/pxgo-clone/actions/runs/48214922954) |
| PR | [48215008785](https://github.com/junechen7414/pxgo-clone/actions/runs/48215008785) | [48215008783](https://github.com/junechen7414/pxgo-clone/actions/runs/48215008783) |

獨立讀碼複核沒有發現資料寫入或分頁查詢的阻擋問題，但指出 400 分頁錯誤原本同時標記 page／size、可能誤標合法欄位。先以真 HTTP 斷言確認紅燈，再只修欄位定位；**這些初版 CI 不作為修正後 head 的驗收**。每次新提交仍核對最新 head、兩份 workflow 及下載的 XML／啟停日誌；最新 head、run 與報告核對結果集中更新在 PR #8 的 Evidence，不為補 CI 編號反覆改動已驗程式。未完成的 run 不算通過。

修正後本機再次執行 `check bootJar javadoc` 加真 HTTP gate：**1m8s 成功，後端33項全過，6 executed／1 up-to-date，Javadoc 無警告；真 HTTP 通過並正常關閉自有 Spring／Hikari，exit0**。新門市檔案的 tsserver projectInfo／semanticDiagnostics 另核 app／spec／E2E 的正確歸屬且無語意錯誤。

## 仍未完成

- 正式門市登入／角色授權、真實資料使用及公開部署。
- 認領、實際供應回報、供應成功後的庫存去向、門市取消政策與操作人紀錄。
- 自動到期、備份還原、壓力／效能與多瀏覽器完整矩陣。

待揀清單只是當次讀取快照，不保證嚴格 FIFO 或後續寫入下的穩定分頁；明細 404 不證明原購買紀錄被刪除或取消。唯讀切片完成也不代表整個人工揀貨流程已完成。
