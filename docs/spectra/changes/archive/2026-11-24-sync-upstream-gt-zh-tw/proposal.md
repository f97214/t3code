## Why

上游 pingdotgg/t3code 在 2026-11-13 之後的 2,442 個 commit（實測：`git rev-list --count HEAD..<上游 main>`）把整個 app 改用 gt-react／gt-i18n 翻譯，提供 9 個語系卻沒有台灣繁中。fork 的編譯期 overlay 會跳過 `<T>` 內容與 `msg()`、`t()`、`m()` 呼叫，所以合併上游之後若只靠 overlay，大部分介面會退回英文。ADR-0001 的前提「上游只翻了設定頁」已不成立。

## What Changes

- 合併上游 `main` 到 fork，解決 10 個衝突檔案（實測：`git merge-tree --write-tree` 的結果），保留 fork 的 overlay 接線、zh-TW locale 對應與 Windows 免安裝版。
- 在 web、mobile、desktop 三個 app 新增 `zh-TW` gt 語系：`gt.config.json` 列出 `zh-TW`，各 app 載入 catalog 的地方加上 `zh-TW`，並提供與該 app `en.json` key 完全一致的 `translations/zh-TW.json`。
- zh-TW catalog 由英文翻譯成台灣繁體中文，沿用 fork 既有用語（Thread＝執行緒、Agent＝代理、Pull request＝提取要求、Worktree＝工作樹、Provider＝提供者、Project＝專案）；fork 已有的 overlay 譯文中英文原文完全相同者直接沿用。
- overlay 保留，改為只負責上游還沒包進 gt 的字串：補齊上游新增的未包字串，刪除已不在原始碼中的過時 key，`moduleScopeFiles.json` 移除已不存在的檔案。
- 新增 ADR-0003 記錄「繁中改走上游 gt catalog，overlay 只補洞」，ADR-0001 標為被取代。

## Capabilities

### New Capabilities

- `zh-tw-gt-catalogs`: web、mobile、desktop 的 zh-TW gt catalog 必須與各自的 `en.json` key 一致、被各 app 的 locale 清單與 catalog 載入表列出，且譯文保留 ICU 變數與 JSX 佔位結構。

### Modified Capabilities

- `ui-translation-overlay`: 「Complete zh-TW dictionary」改為只要求涵蓋 gt 以外的字串；「Exclusions」補上 gt 的 `msg()`、`t()`、`m()` 呼叫參數不被改寫。

## Impact

- Affected specs: `zh-tw-gt-catalogs`（新增）、`ui-translation-overlay`（修改）
- Affected code:
  - 合併衝突：apps/desktop/src/backend/DesktopBackendConfiguration.ts、apps/desktop/src/main.ts、apps/mobile/gt.config.json、apps/mobile/src/App.tsx、apps/mobile/src/i18n/I18nProvider.tsx、apps/web/gt.config.json、apps/web/src/i18n/runtime.ts、docs/README.md、docs/operations/development.md、packages/client-runtime/package.json
  - zh-TW 接線：apps/desktop/gt.config.json、apps/desktop/src/i18n/messages.ts、apps/mobile/src/i18n/OverlayLocaleRoot.tsx、apps/web/src/i18n/I18nProvider.tsx、packages/client-runtime/src/locales.ts、packages/client-runtime/src/locales.test.ts
  - catalog：apps/web/src/i18n/translations/zh-TW.json、apps/mobile/src/i18n/translations/zh-TW.json、apps/desktop/src/i18n/translations/zh-TW.json
  - overlay：packages/client-runtime/src/i18nOverlay/transform.test.ts、packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json、packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - 文件：docs/adr/0003-ride-upstream-gt-catalogs.md、docs/adr/0001-compile-time-translation-overlay.md、docs/adr/README.md
- Dependencies：pnpm-lock.yaml 依上游重新產生；不新增套件。
- 上游的 `scripts/i18n-check.ts` 會開始檢查 zh-TW catalog，之後每次同步上游都要補新 key。
