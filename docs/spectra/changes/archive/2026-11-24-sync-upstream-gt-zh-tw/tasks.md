## 1. 合併上游

- [x] 1.1 依「以 merge 合併上游，不新增 remote」把上游 `main` 合進 fork：用 `git fetch https://github.com/pingdotgg/t3code.git main` 取得上游、在本機 `main` 上執行 `git merge`（不 push）；不新增 remote，不 rebase。
  - 驗證：`git remote -v` 只有 origin；`git merge-base --is-ancestor <上游 commit> HEAD` 成立（在衝突解決完成、合併 commit 建立後確認，見 1.3）。
- [x] 1.2 依「衝突解決以上游為底再補回 fork 改動」解決 10 個衝突檔：web 的 `runtime.ts` 同時保留上游的 `resolveWebLocaleSelection`／`formattingLocale`／`setActiveLocale` 與 fork 的 overlay 啟動（`setOverlayLocale`、`overlayReady`、`whenLocaleReady` 同時等 gt catalog 與 overlay 字典）；mobile 的 `I18nProvider.tsx` 採上游的按需 `CATALOGS` 並 export `readSystemLocales`，`App.tsx` 把 `OverlayLocaleRoot` 放在上游 `<I18nProvider>` 內、`AppContent` 外並保留 `initialState`；`packages/client-runtime/package.json` 保留 fork 的三個 `i18n-overlay` exports；desktop 兩個檔保留 ADR-0002 的免安裝版行為；兩份 docs 兩邊內容都保留。依「合併 commit 先不宣告 zh-TW」，兩個 `gt.config.json` 採上游版本，並刪除 fork 舊的 `apps/web/src/i18n/translations/zh-TW.json` 與 `apps/mobile/src/i18n/translations/zh-TW.json`（刪除前把內容複製到 scratchpad 當翻譯記憶）。[after: 1.1]
  - 驗證：`git diff --name-only --diff-filter=U` 為空，且沒有任何檔案留有衝突標記（`git grep -n -E "^(<<<<<<<|>>>>>>>)"` 無結果）；`apps/web/src/i18n/runtime.test.ts` 與 `apps/mobile/src/i18n/overlayNavigationState.test.ts` 在 1.3 通過。
- [x] 1.3 讓合併後的樹可以安裝、測試、型別檢查，並建立合併 commit：執行 `vp i` 重新產生 `pnpm-lock.yaml`；修正自動合併造成的語意衝突（例如 `packages/client-runtime/src/locales.ts` 的 fork 繁中對應要套在上游新的 `resolveLocaleSelection` 上）。外部相依：測試只用純函式與 vitest 的模組 mock，不碰網路與真實的 `~/.t3`。[after: 1.2]
  - 驗證：`vp test run packages/client-runtime/src/locales.test.ts packages/client-runtime/src/i18nOverlay scripts/i18n-overlay.test.ts apps/web/src/i18n apps/mobile/src/i18n apps/desktop/src/app/DesktopEnvironment.test.ts apps/desktop/src/app/DesktopPortable.test.ts apps/desktop/src/app/DesktopCliShim.test.ts apps/desktop/src/backend/DesktopBackendConfiguration.test.ts apps/desktop/src/updates/DesktopUpdates.test.ts scripts/build-desktop-artifact.test.ts` 全部通過；`packages/client-runtime`、`apps/web`、`apps/mobile`、`apps/desktop` 的 `vp run typecheck` 通過；`node scripts/i18n-check.ts` exit 0。

## 2. 回歸測試先行

- [x] 2.1 實作「Traditional Chinese system locales resolve to zh-TW」：在 `packages/client-runtime/src/locales.test.ts` 新增 `describe("resolveLocaleSelection")`，涵蓋 spec 範例表「system locale resolution with zh-TW supported」七列與「zh-TW not supported」一例（catalog locale 與 formatting locale 都要斷言）；既有 `describe("resolveLocale")` 保留。先跑新測試，若在 1.3 之後已通過就記錄為回歸測試；若失敗，修正 `packages/client-runtime/src/locales.ts` 的 `matchSupportedLocale` 直到通過。純函式測試，沒有外部相依。[after: 1.3]
  - 驗證：`vp test run packages/client-runtime/src/locales.test.ts` 通過。
- [x] 2.2 實作「gt-translated strings are left to gt」的回歸測試：在 `packages/client-runtime/src/i18nOverlay/transform.test.ts` 新增 `describe("gt-translated strings are left to gt")`，涵蓋 spec 情境「Upstream gt patterns pass through unchanged」與範例表七列，`collectMessages` 的結果也要斷言；module-scope 那一列以 `moduleScopeFiles` 選項列入該檔案。若有任何一列失敗，在 `packages/client-runtime/src/i18nOverlay/transform.ts` 修正排除規則，既有 `describe` 全部仍需通過。輸入輸出都是字串，使用真的 `vite-plus` `parseSync`，沒有檔案系統、網路或時間相依。[after: 1.3]
  - 驗證：在 `packages/client-runtime` 執行 `vp test run src/i18nOverlay/transform.test.ts` 通過。

## 3. zh-TW gt catalog

- [x] 3.1 依「zh-TW catalog 由英文翻譯並沿用 fork 譯文」與「詞彙表沿用 fork 既有譯法」準備翻譯材料（全部在 scratchpad，不 commit）：Node 腳本讀 web、mobile、desktop 的 `en.json`，以英文值的 JSON 文字去重；先填 fork 舊 gt catalog（1.2 保存的副本）同 hash 的譯文、overlay 字典英文原文完全相同的譯文，以及依 design 的佔位對應規則（具名佔位依出現順序換成 `{0}`、`{1}` 後與 overlay key 相同者，譯文的 `{n}` 換回對應的具名佔位）沿用的譯文；從 overlay 字典整理 `glossary.json`（含 spec 詞彙表全部詞條）；其餘條目切成每批約 500 則的批次檔。[after: 1.3]
  - 驗證：腳本輸出唯一條目數、已有譯文數（依同 hash、英文完全相同、佔位對應三種來源分列）、批次數，且「已有譯文＋批次內條目」等於唯一條目數；佔位對應的單元檢查至少涵蓋三例：`Delete {name}?` 對上 overlay key `Delete {0}?`、兩個佔位且譯文調換順序（`{1} 的 {0}` 換回 `{b} 的 {a}`）、含 `plural` 引數的英文不參與對應。
- [x] 3.2 撰寫 scratchpad 驗證腳本，實作「zh-TW translations preserve message structure」與「zh-TW translations use Taiwan Traditional Chinese terms」的檢查：ICU 以 node_modules 內 gt／formatjs 的 parser 解析並比對引數名稱、`select` 選項與 `plural` 的 `other`；JSX 陣列比對每個佔位的 `i`、`t`、`k`；掃描 spec 的大陸用語表與簡體字；檢查詞彙表的英文詞出現時譯文含對應繁中詞。[after: 3.1]
  - 驗證：以 spec「structure checks」範例表八列與「terms that SHALL NOT appear」表當輸入，腳本判定結果與表格的 Valid 欄完全相同。
- [x] 3.3 翻譯其餘條目：用 Agent 工具分波平行派發翻譯 subagent（每波最多 8 個），每個 subagent 拿一個批次檔、`glossary.json` 與規則（台灣用語、ICU 與 JSX 佔位原樣保留、產品／提供者／指令名稱不翻、`code`／`pre`／`kbd` 元素內容不翻），輸出 `id → 譯文` JSON；每批輸出後以 3.2 的腳本檢查，不過的條目退回重譯；現成譯文（3.1）也要通過同一檢查。[after: 3.2]
  - 驗證：3.2 的腳本對全部條目回報 0 個結構錯誤、0 個大陸用語、0 個詞彙表不一致。
- [x] 3.4 實作「zh-TW catalog keys match the source catalog」與「zh-TW is a supported gt locale in every client」：依各 app `en.json` 的 key 順序寫出 `apps/web/src/i18n/translations/zh-TW.json`、`apps/mobile/src/i18n/translations/zh-TW.json`、`apps/desktop/src/i18n/translations/zh-TW.json`；三個 `gt.config.json` 的 `locales` 加 `zh-TW`；mobile `I18nProvider` 與 desktop `i18n/messages.ts` 的 `CATALOGS` 加 `zh-TW` 項目。[after: 3.3]
  - 驗證：`node scripts/i18n-check.ts` exit 0；`apps/mobile`、`apps/desktop` 的 `vp run typecheck` 通過；每個 app 隨機抽 50 則對照英文，記錄抽查結果。

## 4. overlay 字典

- [x] 4.1 依「overlay 改為只補 gt 沒包的字串」實作「Complete zh-TW dictionary」：`node scripts/i18n-overlay.ts module-candidates` 回報的 `missingListed`、`missingFunctions` 從 `packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json` 移除或更新；`unlisted` 的新檔案逐一檢查顯示用途後決定列入 `include` 或 `exclude`（附理由）；`missing` 列出的 key 用 3.3 的同一套規則翻譯後補進 `packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json`；`stale` 列出的 key 刪除。[after: 3.3]
  - 驗證：`node scripts/i18n-overlay.ts missing --locale zh-TW` 與 `node scripts/i18n-overlay.ts stale --locale zh-TW` 都回報 0 筆；`module-candidates` 的 `missingListed`、`missingFunctions`、`unlisted` 都是空陣列；`vp test run scripts/i18n-overlay.test.ts packages/client-runtime/src/i18nOverlay` 通過。

## 5. 文件

- [x] 5.1 依「以 ADR-0003 取代 ADR-0001」確認 `docs/adr/0003-ride-upstream-gt-catalogs.md` 已建立、ADR-0001 狀態為 `superseded by ADR-0003`、`docs/adr/README.md` 索引已同步；並檢查 fork 自己的翻譯說明文件（`docs/README.md` 的 fork 導覽、`docs/DEVELOPMENT.md`、`docs/FEATURES.md`）中描述「overlay 翻全 app」或同步上游後補翻譯步驟的段落，改寫成「gt catalog 為主、overlay 補洞，同步後先跑 `node scripts/i18n-check.ts` 再跑 overlay 的 `missing`」。
  - 驗證：內容審查；`vp fmt --check` 對這些檔案通過。

## 6. 驗收

- [x] 6.1 完整檢查：`vp fmt --check`、`vp lint`、`vp run knip:check:files`、`vp run knip:check:exports`，並在背景執行 `node scripts/check-changed.ts --timeout 2400`（輸出導到檔案保留退出碼）。[after: 2.1, 2.2, 3.4, 4.1, 5.1]
  - 驗證：各命令 exit 0；若有既有失敗，對照合併前基準照實記錄。
- [x] 6.2 實機驗收：以隔離的 dev server（`T3CODE_DEV_INSTANCE=sync node scripts/dev-runner.ts dev --home-dir .t3 --auto-bootstrap-project-from-cwd --no-browser`，不與 typecheck 或 git 掃描同時跑）在內建瀏覽器把語言切到「中文（繁體）」，確認側邊欄、composer、設定頁、指令面板、toast 都是繁中、首次載入沒有英文閃爍；切回英文後全部恢復英文。[after: 6.1]
  - 驗證：截圖紀錄繁中與英文兩種狀態；結束後以啟動時記下的 PID 停止 dev server。
