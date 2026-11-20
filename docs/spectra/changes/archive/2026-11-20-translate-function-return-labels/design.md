## Context

- 現況：語言是「中文（繁體）」時，新對話輸入框下方的工作區選擇器仍顯示「Current checkout」「New worktree」。字典 `packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json` 已有這兩個 key 的譯文（來自 mobile 設定頁的 `label` 屬性），但 web 的標籤是 `apps/web/src/components/BranchToolbar.logic.ts` 的函式回傳值，沒有任何 overlay 規則會改寫函式回傳字串。
- 前一個 change `translate-module-scope-ui-strings` 的 design 把「函式回傳的字串」列為 Non-Goal，並註明需要追蹤資料流、另案評估。本 change 就是那個另案，但只處理「回傳值只用來顯示」的已審核函式。
- 同一個檔案裡同時有顯示字串與識別碼：`resolveEnvModeLabel` 回傳 `"New worktree"`（顯示），`resolveEffectiveEnvMode`、`resolveDraftEnvModeAfterBranchChange` 回傳 `"local"`／`"worktree"`（會被 `===` 比對，也會存進草稿狀態）。
- mobile 有相同情況：`apps/mobile/src/features/threads/new-task-context-presentation.ts` 的 `resolveNewTaskWorkspaceLabel`、`resolveNewTaskBranchLabel`。
- 已讀過呼叫端確認用途（見 Implementation Contract 的清單表）。
- web 的 Vitest 不載入 overlay plugin（`apps/web/vite.config.ts` 在 `process.env.VITEST` 有值時略過），所以 `apps/web/src/components/BranchToolbar.logic.test.ts` 以英文比對的斷言不受影響。
- 限制：這是個人 fork，要能經常同步上游，所以不改上游檔案（ADR-0001）；也不能把中文寫進資料或拿去比對。

## Goals / Non-Goals

**Goals:**

- 語言是「中文（繁體）」時，web／desktop 新對話的工作區選擇器、分支選擇器的觸發標籤，以及 mobile 新增工作畫面的工作區與分支標籤顯示中文；切回 English 時還原。
- 不修改任何上游檔案；改動都在 fork 自有的 overlay 檔案。
- 上游改掉清單內的函式名稱時，維護指令看得出清單失效。

**Non-Goals:**

- 不翻清單以外的函式回傳字串。其他函式要翻，就在之後的 change 逐一審核後加入清單。
- 不處理指派給變數的函式（`const f = () => "…"`）、`export default` 的函式，也不翻先存進區域變數再回傳的字串。
- 不提供「找出候選函式」的自動報告。回傳字串的函式有許多回傳的是識別碼，自動列出的雜訊會高於價值；要翻哪個函式，由看到未翻譯畫面的人回頭找。
- 不把 `resolveEnvironmentOptionLabel` 列入清單：它的結果在 `apps/web/src/components/settings/IntegrationsSettings.tsx` 以 `environmentName` 傳給其他程式，用途未審核。
- 不改變工作區選擇器本身的行為或外觀。
- 不新增 zh-TW 以外語系的字典，不提交回上游。

## Decisions

### 函式回傳字串只在已審核的函式裡改寫，清單以檔案加函式名稱為單位

在清單命中的檔案裡，對名稱在清單內的頂層函式宣告（`function name() {}`，前面可以有 `export`），把它自己的每個 `return` 引數交給既有的字串改寫流程：字串、template literal、條件運算式的兩個分支、`&&`／`||`／`??` 的右側。巢狀函式（函式運算式、箭頭函式、方法、內層函式宣告）裡的 `return` 不算這個函式的。

比較過的做法：

| 做法                                                             | 上游檔案改動     | 改壞識別碼的風險                                                                                  | 結果                                             |
| ---------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 在呼叫端手動包 `__t()`                                           | 每個呼叫端都要改 | 低                                                                                                | 不選：違反「不改上游檔案」，前一個 change 已否決 |
| 改寫器在顯示位置自動包執行期查詢（`{expr}` 改成 `{__tv(expr)}`） | 無               | 會翻掉使用者內容，`missing` 也收集不到 key                                                        | 不選：前一個 change 已否決                       |
| 以檔案為單位，改寫清單內檔案所有函式的回傳字串                   | 無               | 高：`BranchToolbar.logic.ts` 的 `resolveEffectiveEnvMode` 回傳 `"worktree"`，會被比對也會存進草稿 | 不選                                             |
| 以檔案加函式名稱為單位                                           | 無               | 由逐一審核把關；清單外的函式維持原樣                                                              | 採用                                             |

前一個 change 的模組層規則刻意選了「以檔案為單位」，理由是同檔的模組層顯示字串用途相近，而且變數層級的清單在上游改名時容易失效。回傳字串不適用第一個理由（同檔就有識別碼），所以這裡接受第二個代價，並用下面的回報機制補上。

### 清單沿用 moduleScopeFiles.json，新增選用鍵 functionReturns

`packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json` 多一個選用鍵：`"functionReturns": { "<repo 相對路徑>": ["函式名稱", …] }`。不另開新檔的理由：三個呼叫端已經讀這個檔，mobile transformer 的 `getCacheKey` 已經把它的內容算進快取鍵，改清單後 Metro 不會用到舊結果。

- `parseModuleScopeList` 回傳值多一個 `functionReturns`；檔案沒有這個鍵時是空物件。鍵存在但不是「物件，且每個值都是字串陣列」時，整份清單視為格式錯誤（回傳 `null`），與現有 `include`／`exclude` 格式錯誤的處理一致。
- 改寫函式的選項多一個 `functionReturns`，由呼叫端讀清單後傳入（`transform.ts` 不能有執行期 import）。路徑比對與 `moduleScopeFiles` 相同：檔名轉成 `/` 分隔後，等於清單路徑或以 `/` 加清單路徑結尾就算命中。
- 這條規則與 `include`／`exclude` 無關：`BranchToolbar.logic.ts` 留在 `exclude`（它的模組層字串是 Tailwind class），仍可在 `functionReturns` 列出函式。

### module-candidates 回報清單中已不存在的函式

`node scripts/i18n-overlay.ts module-candidates` 的輸出多一個欄位 `missingFunctions: [{ file, functions }]`：`functionReturns` 列出的檔案存在且能解析，但其中某些名稱不會被改寫規則選到時，列出那些名稱。判準就是改寫規則自己的選取條件，不是「檔案裡有沒有這個名字」：上游把函式改成 `export default function`、箭頭函式常數，或只剩沒有本體的 `declare function` 時，改寫已經停止，所以也要回報。`functionReturns` 的路徑本身不存在時，併入既有的 `missingListed`。解析失敗的檔案略過，不回報。

`unlisted` 的計算不受 `functionReturns` 影響：只出現在 `functionReturns` 的檔案仍要掃描模組層候選字串，已審核函式的回傳字串也不得被算成模組層候選。

這是「函式層級清單在上游改名時會悄悄失效」的對應措施：同步上游後跑一次 `module-candidates`，三個欄位都空才算清單有效。

### 初始清單只收 worktree 與分支標籤的七個函式

本次只列使用者回報的畫面用到的函式，以及 mobile 的對應函式。其餘函式回傳的字串維持英文，等有人回報再審核加入。

## Implementation Contract

**使用者看到的行為**

- 語言是「中文（繁體）」時：
  - web／desktop 新對話輸入框下方的工作區選擇器，按鈕與選單項目顯示字典中「Current checkout」「New worktree」「Current worktree」「Previous worktree」對應的中文；已鎖定時的「Local checkout」「Worktree」也是中文。
  - 分支選擇器的觸發標籤：沒有選到 ref 時顯示「Select ref」的中文；新 worktree 模式顯示「From {分支}」「From {分支} (remote)」的中文，分支名稱維持原樣。
  - Settings 的專案預設值裡，新對話工作區的選項文字也是中文（它呼叫同一個 `resolveEnvModeLabel`）。
  - mobile 新增工作畫面的工作區與分支標籤顯示中文。
- 切回 English 時以上全部還原。
- 清單以外的函式回傳字串維持英文；工作區模式的內部值 `"local"`／`"worktree"` 不變，選擇器的行為不變。

**介面**

- `transformSource(code, filename, parseSync, options?)`、`collectMessages(code, filename, parseSync, options?)`：`options` 多一個選用欄位 `functionReturns?: Readonly<Record<string, readonly string[]>>`。省略或為空物件時，輸出與本 change 之前完全相同。
- `parseModuleScopeList(text)` 回傳 `{ include, exclude, functionReturns }` 或 `null`。
- 改寫規則選取的函式：有本體的函式宣告，直接位在模組本體或 `export` 之下。`export default` 的函式、指派給變數的函式、沒有本體的 overload 與 `declare function`、巢狀函式都不選。
- `return` 引數的處理：字串、template literal、條件與邏輯運算式的分支，括號會被穿過。包在 `as`、`satisfies` 裡的字串不改寫；文字含 `{` 或 `}` 且有內插的 template literal 不改寫（沿用既有字串改寫流程的行為）。其他規則（例如函式內的 `label`、JSX 文字）在被選到的函式裡照常運作。
- `transform.ts` 匯出一個列出「改寫規則在這個檔案會選到的函式名稱」的函式，供維護指令判斷清單函式是否還有效；解析失敗時回傳可與「沒有函式」區分的結果（例如 `null`）。名稱由實作決定，但必須與 `transformSource` 共用同一段選取判斷，不得在 script 裡另寫一份。
- `module-candidates` 輸出：`{ unlisted, missingListed, missingFunctions }`，`missingFunctions` 是 `Array<{ file: string; functions: string[] }>`，依 `file` 排序，`functions` 依清單順序。
- 初始清單：

| 檔案                                                              | 函式                           | 呼叫端用途（已讀過確認只用於顯示）                                                                                                                                                               |
| ----------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| apps/web/src/components/BranchToolbar.logic.ts                    | `resolveEnvModeLabel`          | `BranchToolbar.tsx`、`BranchToolbarEnvModeSelector.tsx` 的按鈕、選單項目、tooltip、Select 的 `items` label；`settings/ProjectDefaultsSettings.tsx`、`settings/SettingInheritance.tsx` 的選項文字 |
| 同上                                                              | `resolveCurrentWorkspaceLabel` | `BranchToolbar.tsx`、`BranchToolbarEnvModeSelector.tsx` 的按鈕、選單項目、tooltip                                                                                                                |
| 同上                                                              | `resolveLockedWorkspaceLabel`  | 同上兩個檔案的鎖定狀態標籤與 tooltip                                                                                                                                                             |
| 同上                                                              | `resolvePreviousWorktreeLabel` | `BranchToolbar.tsx` 傳給選擇器的 `previousWorktreeLabel`，作為 Select 的 `items` label                                                                                                           |
| 同上                                                              | `resolveBranchTriggerLabel`    | `BranchToolbarBranchSelector.tsx`、`WorktreeBaseBranchPicker.tsx` 的觸發按鈕文字                                                                                                                 |
| apps/mobile/src/features/threads/new-task-context-presentation.ts | `resolveNewTaskWorkspaceLabel` | `NewTaskDraftScreen.tsx` 的 `label` 與 `accessibilityLabel`                                                                                                                                      |
| 同上                                                              | `resolveNewTaskBranchLabel`    | `NewTaskDraftScreen.tsx` 的 `label` 與 `accessibilityLabel`；`settings/SettingsScheduledTasksRouteScreen.tsx` 的列 `value` 顯示文字                                                              |

實作清單時要重新讀一次這些呼叫端；若發現任何一處把回傳值拿去比對、存檔或送出，該函式不得列入清單，並回報。

**失敗時的行為**

- 清單檔讀不到或格式錯誤（包含 `functionReturns` 形狀不對）：web 與 mobile 的建置整合把整份清單視為空（`include` 與 `functionReturns` 都是空的），其他規則照常，dev 模式印一行只含清單檔路徑的 warn。維護指令沿用現有行為：印出錯誤並以狀態 2 結束。
- 清單列了不存在的函式：建置不報錯，該名稱不產生任何改寫；由 `module-candidates` 的 `missingFunctions` 回報。
- 檔案解析失敗：沿用現有行為（該檔不改寫，dev 模式印 warn）。

**驗收**

- `packages/client-runtime/src/i18nOverlay/transform.test.ts` 新增的案例通過，且既有 `describe` 全部仍通過（在 `packages/client-runtime` 執行 `vp test run src/i18nOverlay/transform.test.ts`）。
- `scripts/i18n-overlay.test.ts` 新增的案例通過（在 repo 根目錄執行 `vp test run scripts/i18n-overlay.test.ts`）。
- `node scripts/i18n-overlay.ts missing --locale zh-TW` 輸出零筆。
- `node scripts/i18n-overlay.ts module-candidates` 的 `missingListed` 與 `missingFunctions` 都是空陣列，`unlisted` 與本 change 之前相同。
- web 實際畫面：語言切到「中文（繁體）」，新對話輸入框下方的工作區選擇器按鈕顯示「Current checkout」的字典譯文，打開選單可看到「New worktree」的譯文；切回 English 後還原。附前後截圖。
- mobile：`vp exec expo export --platform android` 成功，bundle 中 `resolveNewTaskWorkspaceLabel` 的回傳已是 `__t(` 呼叫。無法在裝置上驗證時明確標示「未在裝置上驗證」。
- `vp run check:changed` 通過。

**範圍**

- 範圍內：上述改寫規則、清單鍵與其解析、三個呼叫端傳入清單、`module-candidates` 的新欄位、初始清單的七個函式、新收集到的 key 的 zh-TW 譯文。
- 範圍外：Non-Goals 列出的項目、任何上游檔案的修改（包含 `BranchToolbar.logic.ts` 與 `new-task-context-presentation.ts` 的原始碼）、既有改寫規則的行為。

## Risks / Trade-offs

- [上游把清單內的函式改名，該標籤悄悄變回英文] → `module-candidates` 的 `missingFunctions` 會列出；同步上游後的例行檢查加上這一項。只會少翻，不會錯。
- [上游在清單內的函式新增一個「不是顯示文字」的回傳字串，或新增一個把回傳值拿去比對的呼叫端] → 清單只審核了當時的內容。`missing` 會列出新 key，翻譯前先確認用途；必要時讓該 key 在字典中對應到自己，或把函式移出清單。
- [mobile 的 `resolveNewTaskWorkspaceLabel` 回傳型別宣告是字串字面值的聯集，改寫後實際回傳的是翻譯結果] → 改寫發生在建置時，typecheck 看的是原始碼，兩邊都不受影響。但呼叫端若依賴這個聯集做窮舉比對就會出錯；已確認兩個呼叫端都只拿去顯示。
- [清單內的函式被另一個清單外的函式呼叫，再把結果拿去比對] → 審核以「讀過所有呼叫端」為準，包含經由其他函式轉手的情況；初始清單中 `resolveCurrentWorkspaceLabel`、`resolveLockedWorkspaceLabel` 會呼叫 `resolveEnvModeLabel`，三者都在清單內、都只用於顯示。
- [上游把清單內函式的回傳改成 `return "New worktree" as const`，該字串悄悄不再翻譯，`missingFunctions` 也不會回報（函式仍被選到）] → 接受：只會少翻、不會錯，且會在畫面上看到。不為此穿過 `as`／`satisfies`，因為那會讓「哪些運算式會被改寫」的範圍擴大到既有規則之外。
- [`functionReturns` 任何一個值格式錯誤，整份清單（含約 110 個 `include` 檔案）都視為空，模組層翻譯一起消失；web 只在 dev 模式印 warn，production build 沒有提示] → 接受，沿用現有「格式錯誤即整份無效」的處理，不做逐鍵降級。維護指令遇到格式錯誤會以狀態 2 結束，`vp run check:changed` 前跑一次 `module-candidates` 就能發現。
- [執行期成本] → 每次呼叫清單內的函式多一次 Map 查詢，只發生在渲染這幾個標籤時，不影響畫面更新頻率。
