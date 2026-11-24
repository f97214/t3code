# 開發

權威版本是 upstream 維護的 [`docs/operations/00_development.md`](operations/00_development.md) 與 [`AGENTS.md`](../AGENTS.md) 的「Dev servers」「Test data」兩節；本檔只整理入口，並記錄本 fork 在 Windows 上觀察到的狀況。

## 環境需求

| 項目            | 值                                                        | 來源                                                                |
| --------------- | --------------------------------------------------------- | ------------------------------------------------------------------- |
| 工具鏈          | Vite+ 的全域 `vp` 指令                                    | `docs/operations/00_development.md`                                 |
| Node.js         | `26.12.1`（由 `vp` 依 `package.json` 提供，不必另外安裝） | `package.json` 的 `engines`、`docs/operations/00_development.md`    |
| Package manager | `pnpm@12.14.0`（透過 `vp`）                               | `package.json` 的 `packageManager`                                  |
| Rust            | 只在建置 `native/*` 時需要                                | `package.json` 的 `build:resource-monitor`、`test:resource-monitor` |

安裝 `vp`（Windows PowerShell）：

```powershell
irm https://vite.plus/ps1 | iex
```

## 常用命令

全部在 repository 根目錄執行；命令定義見 `package.json` 的 `scripts`。

| 用途                         | 命令                                  |
| ---------------------------- | ------------------------------------- |
| 安裝依賴                     | `vp i`                                |
| 啟動 server 與 web           | `vp run dev`                          |
| 只啟動 server／web           | `vp run dev:server`、`vp run dev:web` |
| 啟動 Electron client         | `vp run dev:desktop`                  |
| 透過 tailnet 分享            | `vp run dev --share`                  |
| 更新開發資料庫（dev 停止時） | `vp run migrate-dev-db`               |
| 建置所有 app                 | `vp run build`                        |
| 推送前的變更檢查             | `vp run check:changed`                |
| Typecheck                    | `vp run typecheck`                    |
| Lint                         | `vp run lint`                         |
| 格式化                       | `vp run fmt`、`vp run fmt:check`      |

不要在本機執行 repository 全域的 `vp check`、`vp run -r test`、`vp run -r typecheck`，全量測試交給 CI。來源：[`AGENTS.md`](../AGENTS.md)「Verifying」

## 狀態與資料

- Worktree 的狀態預設放在該 worktree 的 `.t3/userdata`；主 checkout 預設為 `~/.t3/dev`。`--home-dir` 優先。
- 絕對不要讓開發 server 指向正在使用的 `~/.t3/userdata`。
- 第一次在 worktree 跑 `vp run dev` 時，會從 `~/.t3/userdata/statev2.sqlite` 的唯讀副本 seed（500 MiB 以內）；`--no-seed` 或 `T3CODE_DEV_SEED=0` 可略過。
- Dev 是單一 origin，不要為開發設定 `VITE_HTTP_URL` 或 `VITE_WS_URL`。

來源：[`AGENTS.md`](../AGENTS.md)「The three ways to hurt yourself」「Test data」、[`docs/operations/00_development.md`](operations/00_development.md)「State and ports」

## 設定鍵

[`.env.example`](../.env.example) 列出以下鍵；這裡只列鍵名，值與用途請見該檔與相關原始碼：

- `T3CODE_CLERK_CLI_OAUTH_CLIENT_ID`
- `T3CODE_CLERK_JWT_TEMPLATE`
- `T3CODE_CLERK_PUBLISHABLE_KEY`
- `T3CODE_RELAY_URL`

跨 worktree 重複使用的 web dev 驗證，見 [`docs/operations/00_development.md`](operations/00_development.md) 的 Reusable dev credential 一節。不要 commit 或公開 token 與啟動 URL。

## Windows 打包

打包命令的完整說明見上游的 [`docs/operations/00_development.md`](operations/00_development.md)；以下是本 fork 為 Windows 免安裝版新增的兩個命令。

- `vp run dist:desktop:win:portable`：建置本 fork 的免安裝版 Windows zip（x64）。在 Windows 上使用 `zip` target 時，打包後的 app 會被標記為免安裝版，並且不附更新來源。設計理由見 [ADR-0002](adr/0002-portable-build-flag.md)。
- `vp run dist:desktop:win:all`：只建置一次 bundle，同時打包 x64 的 NSIS 安裝程式與免安裝版 zip。`--build-version` 這類參數會套用到兩者；`--platform`、`--target`、`--arch` 由命令自行設定。
  - 會先用 Cargo 建置 resource monitor 並重複使用，因此略過上游文件所述的 MSVC 與 Rust 前置檢查，不需要有 Spectre 緩解的函式庫；但 Cargo 仍需要 MSVC linker 與 Rust target。
  - 暫存檔放在檢出目錄旁的 `t3code-build-tmp` 之下、每次執行各一個資料夾。原因是 packaged-bundle 探測在 `%TEMP%` 上層有 `node_modules` 資料夾（例如使用者家目錄）時會失敗；若從該處也看得到 `node_modules`，命令會在建置前停止。
  - 結束時會移除該次的暫存資料夾；若防毒軟體仍鎖著被探測的執行檔，會重試。傳入 `--keep-stage` 則保留。
  - 交付給使用者時，請連同兩個檔案附上 [Windows 安裝指南](user/windows-install-guide.html)（繁體中文）。

## 同步上游後補翻譯

繁中改走上游 gt-react 的 zh-TW catalog（各 app 的 `src/i18n/translations/zh-TW.json`），overlay 只翻上游沒包進 gt 的字串。理由見 [ADR-0003](adr/0003-ride-upstream-gt-catalogs.md)，用語表見 [zh-tw-gt-catalogs spec](spectra/specs/zh-tw-gt-catalogs/spec.md)。合併上游後：

1. 執行 `node scripts/i18n-check.ts`（`vp run i18n:check`），它會列出各 app 的 zh-TW.json 缺少或多出的 key。新 key 依該用語表補進對應 app 的 zh-TW.json，ICU 變數與 JSX 佔位要原樣保留。
2. Windows 上該腳本 spawn `node_modules/.bin/gt` 會失敗（顯示 gt generate failed），這是上游腳本的平台限制。可改在各 app 目錄執行 `node_modules\.bin\gt.cmd generate` 確認 en.json 無變動，再自行比對 zh-TW.json 與 en.json 的 key，或在 Linux／CI 上跑原指令。
3. 執行 `node scripts/i18n-overlay.ts missing --locale zh-TW` 與 `stale --locale zh-TW`，補上 overlay 缺的字串、刪除過時 key；再執行 `node scripts/i18n-overlay.ts module-candidates`，審查新出現的模組層字串檔。

## 本 fork 的 Windows 觀察（2026-11-13）

以下是在一台 Windows 11 開發機上安裝時觀察到的狀況，屬環境問題，其他機器未確認：

- 該網路解析 `registry.npmjs.org` 時拿到無法連線的位址，`vp` 安裝腳本與 `vp i` 都會逾時。在命令前設定 `NPM_CONFIG_REGISTRY=https://registry.npmmirror.com` 後才裝成功，代價是套件來源改成第三方鏡像。
- 安裝後，Claude Code 的 PowerShell 工具無法經由 `%LOCALAPPDATA%\vite-plus\data\current` 這個 junction 執行 `vp.exe`，但 Git Bash 可以。若 `vp` 回報 `Windows error 3`，可改把 `%LOCALAPPDATA%\vite-plus\data\<版本>\bin` 放到 PATH 最前面。
- `vp i` 時 `react-native-enriched-markdown` 的 postinstall 會被 Git Bash 的 `tar` 把 `C:` 誤當成遠端主機而解壓失敗。這只影響 mobile 的語法高亮與 iOS 數學渲染，可以改在 PowerShell 重跑 `node node_modules/react-native-enriched-markdown/postinstall.mjs`。
