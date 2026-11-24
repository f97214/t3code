## Context

fork 的上游基準是 `095611d1b`，上游 `main` 目前是 `d73e41a3f`，領先 2,442 個 commit（實測）。上游在這段期間全面導入 gt-react（web）、gt-react-native（mobile）與 gt-i18n（desktop main process）：

- 各 app 的 `translations/en.json` 以 hash 為 key，web 10,207 則（9,965 則字串、242 則 JSX 陣列）、mobile 5,061 則、desktop 125 則（皆為實測）。
- 語系清單是 `de es fr ja ko pt-BR ru sv zh`，沒有 `zh-TW`。上游 `packages/client-runtime/src/locales.ts` 讓繁中系統標籤「只配對完全相同的語系」，因此目前繁中裝置會落到英文。
- 上游的 `scripts/i18n-check.ts` 檢查每個 app：`gt generate` 產出的 `en.json` 要和 commit 的一致，且 `gt.config.json` 列出的每個語系 catalog key 都和 `en.json` 相同。

fork 目前的繁中做法（ADR-0001）是編譯期 overlay：把 JSX 文字與特定位置的字串改寫成查 `packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json` 的呼叫，跳過 `<T>`，也不改任何未列入規則的呼叫參數。上游把字串改成 `<T>`、`msg()`、`useGT()`、`useMessages()` 之後，這些字串 overlay 都碰不到。

`git merge-tree --write-tree HEAD <上游 main>` 的實測結果：10 個檔案衝突——apps/desktop/src/backend/DesktopBackendConfiguration.ts、apps/desktop/src/main.ts、apps/mobile/gt.config.json、apps/mobile/src/App.tsx、apps/mobile/src/i18n/I18nProvider.tsx、apps/web/gt.config.json、apps/web/src/i18n/runtime.ts、docs/README.md、docs/operations/development.md、packages/client-runtime/package.json。

## Goals / Non-Goals

**Goals:**

- fork 合併到上游最新 `main`，fork 自己的功能（overlay、zh-TW locale 對應、Windows 免安裝版、Spectra 與 AI 設定）全部保留。
- 選繁體中文時，gt 包起來的字串顯示 zh-TW catalog 的譯文，gt 沒包的字串由 overlay 翻譯；繁中系統語系自動選到 zh-TW。
- 之後每次同步上游，`node scripts/i18n-check.ts` 會指出要補的 zh-TW key。

**Non-Goals:**

- 不拿掉 overlay，也不重寫 overlay 的改寫規則（只補回歸測試）。
- 不把 fork 的 zh-TW 推回上游，也不修改上游的 gt 寫法或其他語系 catalog。
- 不新增套件、不 commit 翻譯用的一次性腳本。
- 不處理 server 端或 provider 輸出的英文訊息（gt 與 overlay 都只涵蓋 client）。

## Decisions

### 以 merge 合併上游，不新增 remote

用 `git fetch https://github.com/pingdotgg/t3code.git main` 取得上游，直接在本機 `main` 上 `git merge` 上游 commit（專案設定禁止代理建立分支；合併結果在使用者同意前不 push）。fork 的 commit 已推到 origin，rebase 會改寫歷史；merge 也讓下次同步只需再 merge 一次。依 CLAUDE.local.md，不新增可推往上游的 remote。

替代方案：rebase fork commit 到上游之上——歷史乾淨，但要 force push，且每個 fork commit 都要重解一次衝突。

### 衝突解決以上游為底再補回 fork 改動

每個衝突檔先取上游版本，再把 fork 的最小改動補回去：

- `apps/web/src/i18n/runtime.ts`：採用上游的 `resolveWebLocaleSelection`、`requestedLocale.catalogLocale`、`formattingLocale`、`setActiveLocale`；補回 overlay 的 `setOverlayLocale`、`hasOverlayDictionary`、`loadOverlayDictionary` 與 snapshot 的 `overlayReady`，並讓 `whenLocaleReady` 同時等 gt catalog 與 overlay 字典。`apps/web/src/i18n/I18nProvider.tsx` 保留上游的 `useFormattingLocale`，並維持 `key={locale:overlayReady}` 的重新掛載。
- `apps/mobile/src/i18n/I18nProvider.tsx`：採用上游的 `CATALOGS` 按需 `require`、`resolveLocaleSelection`、`FormattingLocaleContext`；`readSystemLocales` 補回 `export`（`OverlayLocaleRoot` 會用）。`apps/mobile/src/App.tsx`：保留上游的 `<I18nProvider>`，`OverlayLocaleRoot` 包在 `I18nProvider` 內、`AppContent` 外，並保留 `initialState={initialNavigationState}`。
- `apps/web/gt.config.json`、`apps/mobile/gt.config.json`：採用上游版本（含 `src`、`sv`）；`zh-TW` 在 catalog 齊了之後才加（見下一個決策）。
- `packages/client-runtime/package.json`：上游的 exports 加上 fork 的 `./i18n-overlay`、`./i18n-overlay/transform`、`./i18n-overlay/dictionaries/zh-TW.json`。
- desktop 兩個檔（ADR-0002 的免安裝版）：以上游為底，補回 portable 旗標造成的路徑改寫與 CLI shim 行為。
- docs 兩個檔：兩邊內容都保留。
- 自動合併的 `packages/client-runtime/src/locales.ts` 要確認 fork 的繁中對應仍套在上游新的 `resolveLocaleSelection` 上；`pnpm-lock.yaml` 合併後執行 `vp i` 重新產生。

### 合併 commit 先不宣告 zh-TW

合併 commit 只解衝突，`gt.config.json` 不加 `zh-TW`、fork 舊的 `translations/zh-TW.json`（web 72 則、mobile 32 則）先刪除，讓合併 commit 本身通過 `node scripts/i18n-check.ts`；`zh-TW` 等完整 catalog 寫好時才在三個 app 一起宣告。這樣 fork 的 git 歷史裡每個 commit 都能通過上游的檢查，有問題時也能單獨回退翻譯。舊 catalog 的內容先複製到 scratchpad 當翻譯記憶。

### zh-TW catalog 由英文翻譯並沿用 fork 譯文

翻譯在 scratchpad 進行，產物只有三個 `translations/zh-TW.json`：

1. 一次性 Node 腳本讀三個 app 的 `en.json`，以「英文值的 JSON 文字」去重。
2. 先填現成譯文，依序為：
   - fork 舊 gt catalog 中同 hash 的條目。
   - overlay 字典中英文原文完全相同的字串條目（三個 app 合計實測 4,404 則命中）。
   - 佔位對應：overlay 字典的 key 用位置佔位（`{0}`、`{1}`），gt 用具名佔位（`{name}`）。對 gt 的英文字串，把每個簡單具名佔位（`{` 加識別字加 `}`，不含 ICU 的 `plural`／`select` 引數）依出現順序編號為 0、1、2…，換成位置佔位後若與某個 overlay key 完全相同，就沿用該 overlay 譯文，並把譯文裡的每個 `{n}` 換回第 n 個具名佔位（譯文可以調換佔位順序）。同一個具名佔位在英文出現多次時，各次依出現順序分別編號。實測 overlay 5,741 則中有 955 則含位置佔位，其中 496 則可用此方式對上。
   - 現成譯文同樣要通過第 4 步的檢查，不過的退回重譯。
3. 其餘條目切成每批約 500 則，用 Agent 工具分波平行派發翻譯 subagent（每波最多 8 個）。每個 subagent 拿到批次檔、詞彙表與規則（台灣用語、保留 ICU 與 JSX 佔位、產品與指令名稱不翻、`code`／`pre`／`kbd` 元素內容不翻），輸出 `id → 譯文` 的 JSON。
4. 驗證腳本依 `zh-tw-gt-catalogs` spec 檢查 key 集合、ICU 解析與引數、JSX 佔位、大陸用語清單與詞彙表，不過的條目退回重譯。
5. 依 `en.json` 的 key 順序寫出 catalog。

選擇由英文翻譯（使用者決定），不用上游簡中轉換：簡中的用語（會話、智能體、拉取請求）和 fork 詞彙表衝突，轉換後仍要逐則改。

### 詞彙表沿用 fork 既有譯法

核心名詞以 overlay 字典既有譯法為準：Thread＝執行緒、Agent＝代理、Pull request＝提取要求、Worktree＝工作樹、Provider＝提供者、Project＝專案、Side chat＝旁支對話、Full access＝完整存取、Supervised＝受監督。gt catalog 與 overlay 字典用同一份詞彙表，避免同一畫面出現兩種講法。

### overlay 改為只補 gt 沒包的字串

overlay 的程式不改，只補回歸測試確認上游 gt 寫法不被改寫。字典用維護指令收斂：`missing` 補到 0（同一套翻譯流程），`stale` 列出的 key 在當作翻譯記憶用完後刪除，`moduleScopeFiles.json` 移除上游已刪除的檔案並重新跑 `module-candidates`。

### 以 ADR-0003 取代 ADR-0001

ADR-0001 的決策（不逐檔包 gt-react，用 overlay 翻全 app）前提已變。新增 ADR-0003：「fork 繁中改走上游 gt-react 的 zh-TW catalog，overlay 只補上游未包的字串」，ADR-0001 狀態改為 `superseded by ADR-0003`，`docs/adr/README.md` 同步更新。

## Implementation Contract

**行為**

- 選「中文（繁體）」或繁中系統語系時，web、desktop、mobile 介面上 gt 包起來的字串與 overlay 涵蓋的字串都顯示台灣繁中；切回英文全部顯示英文。
- desktop main process 的選單、對話框等 gt-i18n 字串跟著 `language` 設定顯示繁中。

**介面與資料形狀**

- `apps/{web,mobile,desktop}/gt.config.json` 的 `locales` 含 `zh-TW`。
- `apps/{web,mobile,desktop}/src/i18n/translations/zh-TW.json`：key 與同目錄 `en.json` 相同；值為 ICU 字串或 JSX 陣列，形狀規則見 `zh-tw-gt-catalogs` spec。
- mobile `I18nProvider` 與 desktop `i18n/messages.ts` 的 `CATALOGS` 各有 `zh-TW` 項目。
- `packages/client-runtime/src/locales.ts` 的 `resolveLocale` 與 `resolveLocaleSelection` 依 spec 把繁中標籤對應到 `zh-TW`。

**失敗模式**

- 某則 zh-TW 譯文缺漏時，gt 會顯示英文原文（上游既有行為），不會壞畫面；`i18n-check` 會在 CI 報錯。
- overlay 字典缺 key 時同樣顯示英文。

**驗收**

- `node scripts/i18n-check.ts` exit 0。
- `node scripts/i18n-overlay.ts missing --locale zh-TW` 與 `stale --locale zh-TW` 都回報 0 筆。
- `vp test run` 下列測試通過：packages/client-runtime/src/locales.test.ts、packages/client-runtime/src/i18nOverlay/transform.test.ts、packages/client-runtime/src/i18nOverlay/runtime.test.ts、scripts/i18n-overlay.test.ts、apps/web/src/i18n/runtime.test.ts、apps/mobile/src/i18n/overlayNavigationState.test.ts，以及 desktop 免安裝版相關測試。
- scratchpad 驗證腳本對三個 catalog 回報 0 個結構錯誤、0 個大陸用語、0 個詞彙表不一致。
- 實機：隔離的 dev server 上切換繁中／英文，抽查側邊欄、composer、設定頁、指令面板、toast。

**範圍**

- 範圍內：合併上游、衝突解決、zh-TW gt catalog 與接線、locale 對應、overlay 字典與清單維護、overlay 回歸測試、ADR 與相關文件。
- 範圍外：overlay 改寫規則的新功能、其他語系、server 訊息翻譯、推送到 origin（需另外取得使用者同意）。

## Risks / Trade-offs

- [約 1 萬則譯文由多個 subagent 翻譯，語氣與用詞可能不一致] → 共用詞彙表與規則；驗證腳本檢查詞彙表；每個 app 隨機抽 50 則人工對照。
- [overlay 與 gt 同時存在，同一則英文可能兩邊都有譯文且不同] → 兩邊用同一份詞彙表；overlay 現成譯文優先作為 gt 譯文來源。
- [合併 2,442 個 commit，自動合併的檔案也可能語意衝突] → 合併後跑 i18n、overlay、locale、desktop 相關測試與受影響套件的 typecheck，並以 `node scripts/check-changed.ts --timeout 2400` 跑一次完整的變更檢查。
- [JSX 陣列條目被 subagent 改壞] → 驗證腳本逐則比對佔位的 `i`、`t`、`k`，不過的退回重譯。
- [`i18n-check` 需要 `gt generate`，若本機無法執行] → 以驗證腳本的 key 集合比對作為替代證據，並照實回報。
