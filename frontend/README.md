# Angular 最小前端

Angular **22.3.0**、TypeScript **6.0.3**、Angular CLI，只有一頁接真後端的購買流程。選 Angular 是本專案的學習目標；使用 standalone components、signals、typed reactive forms、HttpClient／DI 與 CLI 的 Vitest 測試，不另加 router、全域 store、SSR、UI kit 或手管 Vite。

**只供本機合成資料；固定買方不是登入，受理不是供應保證。** 沒有取消、釋放、自動到期或完整訂單功能。

## 第一次啟動

需要 JDK25，以及符合 `package.json` engines 的 Node。建議與 CI 相同的 **Node24.22.3**，版本留在 `.node-version`；Node24.11.1 不符合 Angular22 的要求。專案不需要全域 Angular CLI。

從 repo 根目錄：

```powershell
node --version
npm --prefix frontend ci
```

`package.json`／`package-lock.json` 要保留在 Git；`node_modules` 不提交。換 worktree／重新 clone 後重新 `npm ci` 即可，不依賴別的 session 已下載的套件。第一次安裝及快取未命中需要網路。實作驗證使用的 job 可攜 Node 不是長期啟動路徑；日常環境請自行透過現有 Node 管理器選擇相容版本，不需照抄暫存目錄。

開兩個終端：

```powershell
# 終端一：repo 根目錄啟動後端；既有 local-dev 資料不重灌
.\backend\gradlew.bat -p backend bootRun --args='--spring.profiles.active=local-dev'
```

```powershell
# 終端二：repo 根目錄啟動 Angular
npm --prefix frontend start
```

瀏覽器開 **http://127.0.0.1:4200/**。前端只監聽本機，CLI 透過 `proxy.conf.json` 將 `/api/**` 轉給本機8081後端；沒有放寬 CORS、不需 `.env`。不要同時啟動另一份後端占用同一個DB／8081。port被占用時不要開第二個程序硬搶，先核對自己啟動的程序；正常停止用 Ctrl+C／IDE Stop。

若後端啟動在其他 port，調整該次開發 proxy 的 target 並重啟 Angular。這只是本機開發連線，不是 production 部署方案；`npm run build` 產生的靜態檔本身不會轉發 API。

後端的 Swagger／H2 Console 操作仍只維護於 [backend README](../backend/README.md)。**唯一當前 HTTP 契約仍為執行中產生的 OpenAPI**；前端只保留少量消費型別與必要回應辨識，沒有第二份 OpenAPI snapshot、型別產生器或 SDK。

## 試跑時看什麼

1. 開頁／重新整理時自動讀取商品現價，選擇商品與件數後檢視確認畫面；顯示各項小計與要求總計，此時尚未保留庫存。
2. 「確認並送出」才凍結原內容、建立意圖 key，先保存至本分頁，再發送一次。
3. 查看每項首次結果：全量受理或整項排除。全數排除也會保存，不是系統故障。
4. 結果已知後可向後端唯讀查詢。只有刻意「另買一次」才建立另一意圖，可能再保留庫存；不是重試鍵。

名稱／價格來自目前 DB，不是前端硬寫假資料。確認畫面的小計／總計只按這次凍結的同意價與件數計算，不是最終應付金額；送單仍可能部分或全部不受理。排除項的顯示名稱來自確認畫面，不冒充後端受理快照。異價的觀察值是第一次核價結果，不能當現在價格或自動同意新價。

### 回應遺失或重新整理

- 網路中斷、等待15秒仍無回應、500／503或格式無法辨識，都顯示「結果待確認」，不能直接宣稱失敗後另買。停止等待不代表後端 rollback，也不是端到端SLA。
- 重新整理只還原畫面，**不自動 POST**；按「確認原購買意圖」才用原 key、原內容確認。
- 首次無法保存恢復資料就不發 POST。收到結果後若保存失敗，仍顯示已知結果，請記下紀錄 ID。
- `sessionStorage` 只保留同分頁最近一次意圖；不承諾關分頁／清除瀏覽器資料後找回。原 key 與後端紀錄 ID 不同；可展開／複製原意圖，但這不是可靠備份或匯入功能。
- 本機 scope 只偵測環境，不是認證。後端重啟／切買方／切 DB 後，舊頁面 POST 會停止，不自動套新 scope 或新 key；即使同DB重啟也如此。只有 key 的跨啟動不明結果需人工核對原環境，不要清暫存後重買。既有不帶 scope 的 Swagger 重播能力仍保留。

## 測試與建置

```powershell
npm --prefix frontend test
npm --prefix frontend run build
```

- `ng test --watch=false`：CLI 內建 Vitest／jsdom 與 TestBed／HttpTestingController；報告在 ignored `test-results/unit.xml`。
- production build：執行 Angular AOT、strict TypeScript 與 strictTemplates；產物在 ignored `dist/frontend/browser/`。

另有不增加套件的真後端 HTTP 整合檢查：

```powershell
.\backend\gradlew.bat -p backend bootJar
npm --prefix frontend run test:integration
```

使用自己新建的暫存 H2 file／空閒port，核對實際 OpenAPI 與消費欄位、商品讀取、送單／重播／GET、scope拒絕與有限庫存一次保留。只對該程序啟用本機 Boot admin MBean，JDK Attach helper 先核對資料庫URL再正常關閉；不新增正式 shutdown endpoint、不強殺其他程序。報告僅複製啟停日誌至 `test-results/`，不提交／上傳DB。

[Frontend CI](../.github/workflows/frontend-ci.yml) 執行鎖檔安裝、Angular測試／建置與這個HTTP檢查；**不是瀏覽器 E2E**。目前未在repo安裝Playwright或瀏覽器。真瀏覽器本機證據與未完成範圍見 [Angular驗證](../docs/angular-verification.md)，可重現的Playwright工程留後續整合階段。
