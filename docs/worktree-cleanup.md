# 合併後的工作區收尾

使用工作分支／worktree 的里程碑不以「PR 已合併」為結束：還須核對合併後 CI、同步本機 main，並清理本任務已合併的工作分支與 worktree。不預設長期沿用已完成的工作區。

範圍清楚的小改動或僅文件改動，可依[開發與提交](../CONTRIBUTING.md#工作與驗證)直接提交並推送 main，不必另開分支／PR。未建立工作分支／worktree 時，無須套用本流程的分支與工作區退休步驟；提交驗證與本機檔案保全仍須完成。

使用者確認試跑及合併後，正常範圍的收尾依本流程接續執行，不需再次逐項詢問；不包含代為合併或刪除本任務以外的工作。工具另要求的權限仍須取得，不能換工具繞過。

## 1. 確認工作真的進入 main

先記下本任務的 PR、完整 head SHA、merge commit、分支名稱及 worktree 絕對路徑。不要只憑分支名稱或 PR 綠燈刪除。

```powershell
gh pr view <PR編號> --json state,headRefName,headRefOid,mergeCommit,mergedAt
git fetch origin main
git worktree list --porcelain
git branch -vv
git ls-remote --heads origin
```

- PR 必須為 MERGED；確認合併的是已驗證 head，而非 review 後又有未驗提交。
- 核對合併後 main 有觸發的 Backend／Frontend CI，run 的 head SHA 須為該 merge commit；失敗或尚未結束時先處理，不借用合併前結果。純文件變更若被 workflow 路徑篩選排除，確認定義後記錄「未觸發／不適用」，不等待不存在的 run，也不把舊 CI 改稱本次驗證。
- 一般 merge 使用 `git merge-base --is-ancestor <原head-SHA> origin/main` 驗證完整包含；退出碼 0 才通過。若本任務是 main 最新合併，亦可用 `git diff --exit-code <原head-SHA> origin/main --` 核對 tree。
- squash／rebase 的原 head 不一定是祖先，須核對實際提交內容；後續 main 有其他變更時，也不能以整棵 tree 不同判定遺失。無法確認就停止，不改用強制刪分支。
- 遠端分支可能已由 GitHub 刪除；不存在就記錄已清理，不重建。若仍存在，核對最新遠端 tip，不能刪除合併後又新增提交的同名分支。

## 2. 盤點 Git 看不到的內容與使用者

在待退役 worktree 內執行：

```powershell
git status --short --branch --untracked-files=all
git status --short --ignored
git stash list --format='%gd %H %s'
```

| 內容 | 處理原則 |
| --- | --- |
| 未提交或未追蹤的程式／文件 | 先比較、保存或提交到適當工作分支；不能因已合併就丟掉 |
| `.env`、IDE 設定、個人檔案 | 判斷是否仍需要；需要時搬到 main 的本機同用途位置，不入 Git、不顯示秘密、不覆蓋既有檔，搬移前後核對 SHA-256 及 ignore 規則 |
| 架構報告、輸入資料或其他 session 的產物 | 與擁有者確認，需保留者放到持久本機位置並校驗；job tmp 不作唯一長期保存 |
| `node_modules`、build、工具快取、報告 | 只在確認為可重建且無需保存診斷後，隨該 worktree 移除，不搬整份到下一個工作區 |
| H2／其他 DB、key 或未知 ignored 檔案 | 停下確認；不把它們當快取，不清庫、不修改 migration |

- `git status` 乾淨不代表 ignored 檔案可丟。重複文件須比對內容，不能只因過時就整包刪；仍有價值的產品需求與已取代的工程快照分開判斷。
- 不為同步 main 自動執行 `git clean`、廣泛 restore／reset 或 stash。stash 是所有 worktree 共用的；不得裸用 `git stash pop`。若確實需要，先取得範圍決定，以唯一標籤保存並記下 SHA，使用該 SHA apply，核對完才移除自己的項目。單純檔案暫存不稱為 Git stash，也不需 pop。
- 盤點 IDE／終端、開發服務、其他 session 及子代理；它們完成讀取／保存並正常釋放前不移除目錄。只停止本次驗證擁有的程序；使用者服務請正常 Ctrl+C／IDE Stop，不強殺。

## 3. 離開 worktree，再同步主目錄

1. 先正常退出目前 session 的 worktree；在 Claude 工作階段使用 `ExitWorktree` 保留檔案回主目錄，再處理刪除，不能直接刪仍作 cwd 的目錄。其他工具則先真正離開該目錄。
2. 在主目錄重新檢查 status、分支與本機設定，確認 main 沒有未保存修改。
3. 執行 `git merge --ff-only origin/main`，再核對 main 與遠端追蹤是否一致。此操作只是本機 fast-forward，不在 main 新增提交或推送。
4. 遇到本機文件差異／未追蹤檔阻擋更新，先比較並保存；不直接覆蓋，不把舊 README 蓋回現行版本。

## 4. 移除本任務的工作區與分支

從主目錄或另一個安全工作區執行，以下目標須換成已盤點的確切值：

```powershell
git worktree remove <已確認的worktree路徑>
git branch -d <已合併的本機分支>
```

- 不加 `--force`、不使用 `branch -D`。若安全刪除失敗，先診斷；不要因 squash 或追蹤狀態而自動強刪。
- 遠端分支存在時，刪除前再核 tip 沒有變、完整包含於 main、沒有其他開啟 PR 使用它，再執行 `git push origin --delete <已合併的遠端分支>`。不刪 main，不批次清理未知分支，也不以 prune 冒充已刪遠端。
- 順序中任一步失敗即記錄實際結果；例如 Git 登記已解除，但目錄尚未刪除，不能報成全部成功。

### Windows 目錄占用：停止，不強刪

`Permission denied`、`Device or resource busy` 或錯誤 32 可能來自 VS Code、WSL／Podman，亦可能是承載目前 session 的程序。工具子程序 cwd 已改、或 command line 搜尋找不到舊路徑，**都不能證明原程序已釋放 handle**。

使用 Resource Monitor 的 Associated Handles 搜尋確切路徑，核對 PID 與目前程序鏈。低 CPU、父程序已退出或目錄為空，不代表是殭屍程序。不要強制關閉 handle、改 ACL、強殺程序或遞迴刪除。

若 Git 已解除登記且只剩經確認的空目錄，保留殘留待辦與路徑，待相關工作階段正常結束／釋放後再做非遞迴移除；不要反覆重試。不阻擋其他不依賴該路徑的新任務，也不重用該目錄。

## 5. 完成檢查與回報

```powershell
git status --short --branch --untracked-files=all
git worktree list --porcelain
git branch -vv
git ls-remote --heads origin
git ls-files --unmerged
```

收尾回報包含：

- PR／merge commit 與合併後 CI 已核實；本機 main 同步、沒有未處理衝突或待還原的本次暫存。
- 必要設定／報告保存位置及校驗結果；不把秘密列進回覆。
- 已移除的本機／遠端分支與 worktree；每個未完成項目另列原因、路徑及下一步，不標成完成。
- DB、全域快取、來源 repo、其他使用者工作未改。純清理不重跑應用測試；引用既有 CI 時明示那是合併提交的證據。
- roadmap 保留現行工作、未完成殘留與下一個任務入口。需要分支隔離的新任務使用新的專用 worktree，不沿用已完成的工作區；需要重新安裝的相依以 Wrapper／lockfile 重建。
