## 1. 改寫函式（TDD）

測試共通事項：案例都加在 `packages/client-runtime/src/i18nOverlay/transform.test.ts`，輸入輸出都是字串，使用真的 `vite-plus` `parseSync`，沒有檔案系統、網路或時間相依；在 `packages/client-runtime` 執行 `vp test run src/i18nOverlay/transform.test.ts`。

- [x] 1.1 實作 Reviewed function return strings are rewritten，遵循「函式回傳字串只在已審核的函式裡改寫，清單以檔案加函式名稱為單位」：`transformSource`／`collectMessages` 接受選項 `functionReturns`（路徑對函式名稱陣列），只在命中的檔案裡，把清單內頂層函式宣告自己的 `return` 引數改寫成查字典的呼叫；巢狀函式的 `return`、清單外的函式、指派給變數的函式、`export default` 函式都不動；選項省略或為空時，輸出與現在完全相同。
  - 先寫失敗的測試，再實作。`collectMessages` 要回傳同樣的 key。重用既有的字串改寫流程（條件與邏輯運算式的分支處理），不另寫一套。
  - 驗證：新增 `describe("Reviewed function return strings are rewritten")`，涵蓋 spec「return rewrites in a selected function」範例表十列、「which functions are selected」範例表十列，以及「Workspace label follows the active locale」「Unlisted function in the same file keeps its identifiers」「Other rules still apply inside a selected function」「Line count is preserved」四個案例。既有 `describe` 全部仍通過。
- [x] 1.2 實作 Module-scope file list 的新形狀，遵循「清單沿用 moduleScopeFiles.json，新增選用鍵 functionReturns」：`parseModuleScopeList` 回傳值多一個 `functionReturns`，檔案沒有這個鍵時是空物件；鍵存在但不是「物件，且每個值都是字串陣列」時（包含 `null`）回傳 `null`。同時在 `transform.ts` 匯出一個列出「改寫規則在這個檔案會選到的函式名稱」的函式，與 1.1 共用同一段選取判斷，解析失敗時回傳 `null`。[after: 1.1]
  - 先寫失敗的測試，再實作。
  - 驗證：在既有的 `parseModuleScopeList` 測試旁加上 spec「parsing the list file」範例表六列；新增案例確認列出函式名稱的函式對 `function a() {}`、`export function b() {}` 回傳兩個名稱，對 `export const c = () => 1`、`export default function d() {}`、只有 `declare function e(): string;`、巢狀函式不回傳，對語法錯誤的輸入回傳 `null`。

## 2. 接線與維護指令

- [x] 2.1 讓 web 與 mobile 的建置把清單的 `functionReturns` 傳給改寫函式，遵循「清單沿用 moduleScopeFiles.json，新增選用鍵 functionReturns」：`apps/web/vite/i18nOverlay.ts` 與 `apps/mobile/i18nOverlayTransformer.js` 讀清單後，把 `include` 與 `functionReturns` 一起傳給 `transformSource`；清單讀不到或格式錯誤時兩者都視為空，並沿用現有的 dev 模式 warn（只含清單檔路徑）。[after: 1.2]
  - 這個任務只有接線，邏輯由 1.x 的測試涵蓋，不新增自動化測試。mobile 的 `getCacheKey` 已把清單檔內容算進快取鍵，確認這一點仍成立即可。
  - 驗證：完成 3.1 後由 4.1 與 4.2 的建置輸出確認（bundle 中清單內函式的回傳是 `__t(` 呼叫）；本任務完成時先以 `vp run typecheck` 確認 `apps/web` 通過。
  - 已知缺口（verify 提出，接受不補）：「清單讀不到或格式錯誤時視為空」這條退回路徑，在兩個建置整合檔裡沒有自動化測試。`parseModuleScopeList` 回傳 `null` 的部分有測試，沒測到的只有呼叫端改回空清單的那一步；這沿用前一個 change 的既有寫法。要補就得把讀檔邏輯抽成可測的函式，留待之後另案處理。
- [x] 2.2 更新 Module-scope candidate report，遵循「module-candidates 回報清單中已不存在的函式」：`scripts/i18n-overlay.ts` 的 `missing`、`stale` 把 `functionReturns` 傳給 `collectMessages`；`module-candidates` 的輸出多一個欄位 `missingFunctions`（`[{ file, functions }]`，依 `file` 排序，`functions` 依清單順序），列出清單中改寫規則不會選到的名稱；`functionReturns` 的路徑不存在時併入 `missingListed`；解析失敗的檔案略過。`unlisted` 的結果不受 `functionReturns` 影響。[after: 1.2]
  - 先寫失敗的測試，再實作。測試沿用 `scripts/i18n-overlay.test.ts` 既有作法，在暫存目錄建立範例 repo（檔案系統只碰暫存目錄，不碰真的字典與清單）。
  - 兩個要避開的做法：不要把 `functionReturns` 的路徑加進「跳過模組層候選掃描」的那個集合（只列在 `functionReturns` 的檔案仍要掃描）；計算模組層候選的兩次 `collectMessages` 要嘛都帶同一份 `functionReturns`、要嘛都不帶，否則回傳字串會被誤算成模組層候選。
  - 驗證：`scripts/i18n-overlay.test.ts` 新增「module-candidates lists reviewed functions the rule no longer selects」（涵蓋 spec「when a listed name is reported」範例表五列）、「module-candidates lists functionReturns paths that no longer exist」「module-candidates still scans a file listed only in functionReturns」「missing includes return strings of reviewed functions」四個案例，並更新既有 `module-candidates` 案例的預期輸出（多一個空的 `missingFunctions`）；在 repo 根目錄執行 `vp test run scripts/i18n-overlay.test.ts` 通過。

## 3. 清單與翻譯

- [x] 3.1 依「初始清單只收 worktree 與分支標籤的七個函式」填入清單：在 `packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json` 新增 `functionReturns`，列入 `apps/web/src/components/BranchToolbar.logic.ts` 的 `resolveEnvModeLabel`、`resolveCurrentWorkspaceLabel`、`resolveLockedWorkspaceLabel`、`resolvePreviousWorktreeLabel`、`resolveBranchTriggerLabel`，以及 `apps/mobile/src/features/threads/new-task-context-presentation.ts` 的 `resolveNewTaskWorkspaceLabel`、`resolveNewTaskBranchLabel`。列入前重新讀一次 design.md 清單表列出的每個呼叫端，確認回傳值只用於顯示；發現任何比對、存檔或送出的用途時，該函式不列入並回報。[after: 2.2]
  - 驗證：`node scripts/i18n-overlay.ts module-candidates` 的 `missingListed` 與 `missingFunctions` 都是空陣列，`unlisted` 與修改清單前相同；`node scripts/i18n-overlay.ts missing --locale zh-TW` 列出的新 key 都來自這兩個檔案。
- [x] 3.2 補上 zh-TW 譯文：把 3.1 之後 `missing` 列出的 key 加進 `packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json`，用語沿用字典既有的講法（worktree 是「工作樹」，checkout 是「簽出目錄」），佔位 `{0}`、`{1}` 保留，分支名稱不翻；key 依字典既有的排序方式放入。[after: 3.1]
  - 驗證：`node scripts/i18n-overlay.ts missing --locale zh-TW` 輸出零筆；`node scripts/i18n-overlay.ts stale --locale zh-TW` 沒有本 change 造成的新過時 key。

## 4. 驗收

- [x] 4.1 確認 web 實際畫面：依 `.agents/skills/test-t3-app/SKILL.md` 啟動 `vp run dev`，語言切到「中文（繁體）」，在 Git 專案的新對話確認輸入框下方的工作區選擇器按鈕與選單項目是中文，Settings 的專案預設值裡新對話工作區的選項也是中文；切回 English 後還原。[after: 2.1] [after: 3.2]
  - 驗證：附 zh-TW 與 English 各一張選擇器展開的截圖；回報實際看到的標籤文字。dev server 由啟動它的 session 以追蹤的 PID 關閉。
  - 結果：新對話的工作區選擇器已在畫面確認，zh-TW 顯示「目前的簽出目錄」「新工作樹」，選新工作樹後分支標籤為「來自 main（遠端）」，沒有 ref 時顯示「選擇 ref」；切回 English 還原為 Current checkout／New worktree／From main (remote)。未在畫面確認：Settings 的「預設工作區」選項文字，測試環境中該控制項顯示 Unavailable、無法展開；它呼叫的是同一個已列入清單的 `resolveEnvModeLabel`。
- [x] 4.2 確認 mobile 建置輸出：在 `apps/mobile` 執行 `vp exec expo export --platform android --output-dir <scratchpad>`，bundle 中 `resolveNewTaskWorkspaceLabel` 與 `resolveNewTaskBranchLabel` 的回傳是 `__t(`／`__ts(` 呼叫。[after: 2.1] [after: 3.2]
  - 驗證：回報 export 的退出碼與 bundle 中對應片段；無法在裝置上驗證，回報時標示「未在裝置上驗證」。
  - 結果：export 退出碼 0。預設產物是 Hermes 位元碼，無法直接檢視，另以 `--no-bytecode --no-minify` 匯出確認兩個函式的回傳已是 `__t(`／`__ts(` 呼叫，同檔未列入清單的函式未改寫。未在裝置上驗證。
- [x] 4.3 跑 `vp run check:changed`，確認 format、lint、knip、typecheck 與變更旁的測試全部通過。[after: 4.1] [after: 4.2]
  - 驗證：回報指令的退出碼與各項結果統計；有失敗就列出失敗項目。
