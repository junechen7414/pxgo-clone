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
| 已備妥，建議此時執行 | 里程碑與 compact | 狀態與下一步已留本頁；後端與CI維護均已推送驗證，可在同session compact後規劃前端。尚未替使用者執行compact，也不把它當備份 |
| 等待前項與新計畫 | 前端最小架構、選型與接後端 | 商品／現價 → 選數量 → 確認送單 → 逐項結果 → 原意圖重試／查詢；規劃框架／建置、目錄／狀態責任、開發proxy、OpenAPI整合與必要商品讀取端點。先畫流程再選最小架構，不默默開始實作 |
| 與前端規劃一起討論 | 回傳結構與錯誤呈現 | 以真畫面需求檢視兩層code／message、errors[]與成功DTO；本次只保留待議，不把現行格式視為不可調整 |

## Compact 後從這裡接續

先讀 [CONTRIBUTING](../CONTRIBUTING.md)、本頁與 [backend README](../backend/README.md)。後端提交 `984c1c8` 與 CI 維護 `8bcbd9c` 均已推送並通過各自 CI；證據分別在 [送單驗證](purchase-submission-verification.md) 與 [CI 說明](ci.md)。未合併 main、未選前端框架或建立前端。

下一步是**前端最小架構的計畫與討論**，不是直接寫前端。先設計正常／結果不明／重試的使用者流程，再評估最小選型與狀態責任；目前缺商品／現價讀取入口。回應格式（兩層 code／message 與 errors）留此步共同檢視，不在 CI 維護時擅改。前述兩項對應待辦 #30／#32；即使工具任務未還原，也以這些未完成事項接續。

## 不變的界線

- 當前 worktree：`.claude/worktrees/bootstrap-backend/`，分支 `worktree-bootstrap-backend`。
- 2026-11-30使用者同意繼續後續里程碑：後端提交／推送與CI先完成，CI維護獨立變更，不合併main；新前端仍需另行設計核准。
- 尚未提交的內容需保留worktree；持久化資料不納入git。
- 僅本機合成資料；固定開發買方不是正式認證。不要公開部署或使用真實使用者資料。
- 不重設日常 DB、不修改已套用的 V1／V2、不清理舊 Oracle 資源、不改來源兩個 repo。
- 人工揀貨、供應確認、門市取消／釋放、自動到期、真正登入與完整前端均未完成，不是可營運 MVP。
