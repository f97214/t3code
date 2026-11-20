## Why

語言選「中文（繁體）」時，新對話輸入框下方的工作區選擇器仍顯示英文的「Current checkout」「New worktree」，使用者因此沒認出那就是「這個對話要不要用 worktree」的開關。字典已有這些字的譯文，但標籤是由函式回傳的字串，翻譯 overlay 目前沒有任何規則會改寫函式回傳字串；前一個 change `translate-module-scope-ui-strings` 把這一類列為「另案評估」。

## What Changes

- 新增一條 overlay 改寫規則：在已審核的函式裡，把 `return` 的字串、template literal，以及條件／邏輯運算式的字串分支改寫成查字典的呼叫。
- 已審核清單以「檔案＋函式名稱」為單位，放在既有的 `packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json`，新增選用鍵 `functionReturns`。
- web 與 mobile 的建置整合、字典維護指令都把這份清單傳給改寫函式；`missing` 與 `stale` 計入這些字串。
- `module-candidates` 多回報「清單列出、但檔案裡已經找不到的函式」，讓上游改名後清單失效時看得出來。
- 初始清單：web 的 `apps/web/src/components/BranchToolbar.logic.ts` 五個標籤函式，mobile 的 `apps/mobile/src/features/threads/new-task-context-presentation.ts` 兩個標籤函式。
- 補上新收集到的 zh-TW 譯文。

## Non-Goals (optional)

詳見 design.md 的 Goals / Non-Goals。

## Capabilities

### New Capabilities

（無）

### Modified Capabilities

- `ui-translation-overlay`: 新增「已審核函式的回傳字串」改寫規則；清單檔多一個選用鍵 `functionReturns`；`module-candidates` 多回報已不存在的清單函式。

## Impact

- Affected specs: `ui-translation-overlay`
- Affected code:
  - Modified:
    - packages/client-runtime/src/i18nOverlay/transform.ts
    - packages/client-runtime/src/i18nOverlay/transform.test.ts
    - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
    - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
    - apps/web/vite/i18nOverlay.ts
    - apps/mobile/i18nOverlayTransformer.js
    - scripts/i18n-overlay.ts
    - scripts/i18n-overlay.test.ts
  - New: （無）
  - Removed: （無）
- 不修改任何上游元件檔；`BranchToolbar.logic.ts` 與 `new-task-context-presentation.ts` 的原始碼不動，只在建置時改寫。
- 效能：建置時不多解析；執行期每次呼叫這七個函式多一次 Map 查詢，英文語系下直接回傳原文。
- 不影響 server、contracts 與通訊協定，也不會把翻譯後的文字寫進資料。
