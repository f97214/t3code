# 驗收紀錄（task 6.1）

日期：2026-11-24，Windows 主 checkout。

## check:changed

- `node scripts/check-changed.ts --timeout 2400`（基準 origin/main）：5,739 個檔案變更，執行到測試步驟時以 `spawn ENAMETOOLONG` 中止，是 Windows 指令列長度限制，無法在本機完成。
- 改以 `node scripts/check-changed.ts --timeout 2400 refs/upstream-sync/main`（只檢查 fork 相對上游的差異）執行，exit 1：
  - knip 1/2、2/2：pass。typecheck（43 packages）：pass。
  - format、lint：唯一問題是 `scripts/fork-guard.mjs`（上游新增的 `t3code/namespace-node-imports` 規則與格式）。此檔依 CLAUDE.local.md 不得修改，留給使用者決定。
  - test（32 files）：19 個失敗，全部與純上游基準相同（DesktopCliCommand、DesktopCliShim、DesktopBackendConfiguration 的 WSL probe、DesktopUpdates、build-desktop-artifact；在純上游程式上同樣失敗，屬 Windows 平台限制）。
  - react compiler：`apps/mobile/src/reactCompilerCoverage.test.ts` 的 "Metro's transformer applies the compiler" 在平行執行時逾時（60 秒）；單獨執行 `vp test run apps/mobile/src/reactCompilerCoverage.test.ts -t "Metro's transformer applies the compiler"` 通過（59 秒總時長）。

## desktop 測試基準比對

把 fork 改過的 desktop 檔暫時換回純上游版本後執行同一組測試，失敗清單與合併後逐行相同（各 27 筆：desktop 14 筆＋build-desktop-artifact 13 筆），差集為空。

## i18n

- 上游 `scripts/i18n-check.ts` 在 Windows 上 spawn `node_modules/.bin/gt` 失敗（上游平台限制）；以只改為 `gt.cmd`＋shell 執行的等效副本驗證：`i18n catalogs match the source in apps/web, apps/mobile, apps/desktop.`，exit 0。
- `node scripts/i18n-overlay.ts missing|stale --locale zh-TW`：皆 0 筆；`module-candidates`：unlisted、missingListed、missingFunctions 皆空。
- `vp test run packages/client-runtime/src/i18nOverlay apps/web/src/i18n apps/mobile/src/i18n scripts/i18n-overlay.test.ts`：209 passed。
- 翻譯驗證腳本（scratchpad，不進 repo）：12,001 個唯一條目，0 結構錯誤、0 大陸用語；6 個詞彙表警告皆為專有名詞（Gemini Agent Platform、agent-device token 等），接受。

## 實機驗收（task 6.2）

隔離 dev server：`T3CODE_DEV_INSTANCE=sync node scripts/dev-runner.ts dev --home-dir .t3 --auto-bootstrap-project-from-cwd --no-browser`（web 6304、server 14344），內建瀏覽器。

- 設定 > 一般 > 語言 選「中文（繁體）」：設定頁側欄與內容（一般、外觀、執行緒、工作樹、差異與提取要求、提供者、確認、顯示、語言）立即變成繁中。
- 主畫面重新載入：啟動畫面後直接顯示繁中（搜尋、已結案、輸入框提示「問任何問題・@ 檔案、$ 技能、/ 指令」、「傳送訊息以開始對話。」），未見英文畫面閃過。
- 指令面板（Ctrl+K）：動作、新執行緒位於…、在目前的執行緒中尋找、將提取要求連結至執行緒、導覽／選擇／關閉 等皆為繁中。
- 切回 English：設定頁全部恢復英文。
- 未翻譯：伺服器端錯誤訊息（例：Codex 提供者狀態逾時的內文），屬 design 的範圍外；執行緒標題 "New thread" 是資料而非介面字串。
- 結束後以背景任務停止 dev server（整個程序樹），連接埠 6304／14344 已無監聽。
