# 工作指引

工作流程、驗證與 commit 規範見 [CONTRIBUTING.md](CONTRIBUTING.md)；做到對應部分時再看 [backend README](backend/README.md) 或 [frontend README](frontend/README.md)，不必每次預先讀完。

## 專案結構

- `backend/`：Spring Boot（JDK 25、Gradle wrapper、H2）。
- `frontend/`：目前的 Angular 學習起點。
- `frontend-legacy/`：完整的舊版前端，保留它的測試與 gates，不當成新版的驗收。
- `frontend-plain/`：純 JS 版本。

## 指令

- **前端一律用 pnpm，不用 npm 或 yarn。** 版本由 `package.json` 的 `packageManager` 固定，只有 `pnpm-lock.yaml`，沒有 `package-lock.json`。從工作區根目錄用 `pnpm --dir <frontend|frontend-legacy> <script>`：
  - 安裝：`pnpm --dir frontend install --frozen-lockfile`（換 worktree 或重新 clone 後要重裝）
  - 測試：`pnpm --dir frontend test`
  - 建置：`pnpm --dir frontend run build`
- 後端用 wrapper：`.\backend\gradlew.bat -p backend check bootJar javadoc`。不要另裝 Gradle。
