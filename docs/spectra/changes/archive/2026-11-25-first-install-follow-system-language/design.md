## Context

三個平台都已經能解析 `language: "system"`：web 用 `navigator.languages`（`apps/web/src/i18n/runtime.ts`）、桌面原生選單用 Electron 的 `getPreferredSystemLanguages()`（`apps/desktop/src/i18n/messages.ts` 的 `applyLanguage`）、行動端讀裝置語言（`apps/mobile/src/i18n/I18nProvider.tsx`）。新安裝停在英文，是因為 `language` 讀不到時補上 `"en"`（`packages/contracts/src/settings.ts` 的 `ClientSettingsSchema`）。

儲存方式不同，判斷「新安裝」的方法也不同：

- web／桌面畫面：`persistClientSettingsPatch` 每次都整份寫入 client 設定，`getClientSettings` 在沒有設定時回傳 `null`（瀏覽器 localStorage 或桌面 `DesktopClientSettings`）。
- 桌面主程序：`DesktopApplicationMenu` 的 `applySavedLanguage` 在 `clientSettings.get` 回傳 `Option.none()` 時直接跳過。
- 行動端：`MobilePreferencesStore` 只存改過的欄位，`load` 在沒有資料時回傳 `{}`；App 會自動寫入其他偏好（例如 `useRememberThreadProject`），所以「現在是空的」撐不到下次啟動。

## Goals / Non-Goals

**Goals:**

- 沒有任何已存設定時，三個平台的 UI 語言都跟隨系統。
- 已有設定的使用者行為不變。

**Non-Goals:**

- 不改 contracts 的 `language` decoding default（`"en"`），避免把沒選過語言的現有使用者一起切換。
- 不新增「第一次啟動」標記或 migration。
- 不處理設定載入完成前短暫顯示英文的現象（現有行為）。
- 不改語系解析規則（`resolveLocale`／`resolveLocaleSelection`）。

## Decisions

### 用「沒有已存設定」判斷新安裝

web／桌面讀到 `null`、桌面主程序讀到 `Option.none()`、行動端 store 是 `{}`，就當成新安裝。替代方案是新增一個 first-run 標記；但三個平台都需要各自加一份狀態，而現有的「有沒有設定」已經足夠區分，所以不採用。代價是從沒改過任何設定的舊使用者也會被當成新安裝，這種使用者本來就沒選過語言，可以接受。

### web／桌面只改記憶體中的 snapshot，不主動寫檔

`hydrateClientSettings` 在 `persistedSettings` 為 `null` 時，把 snapshot 換成 `{ ...DEFAULT_CLIENT_SETTINGS, language: "system" }`。因為之後任何設定變更都整份寫入，`"system"` 會自然被存下來。主動寫檔會在每個新瀏覽器開啟時產生多餘寫入，而且會讓「完全沒設定」這個判斷依據消失，沒有好處。

### 桌面畫面優先讀 OS 語言清單

審查時發現：打包版桌面只帶 `en-US` 語系（`scripts/build-desktop-artifact.ts` 的 `DESKTOP_ELECTRON_LANGUAGES`），畫面的 `navigator.languages` 永遠是英文，所以 `"system"` 在打包版畫面上一律是英文，而原生選單讀的是 OS 真正的語言，兩邊會不一致。`apps/web/src/i18n/runtime.ts` 的 `applyLanguageSetting` 改成把 `window.desktopBridge.getPreferredSystemLanguages()` 放在 `navigator.languages` 前面，做法與 `apps/web/src/speech/preferredSpeechLanguages.ts` 相同。不用 `getSystemLocale()`，因為那是地區／時間格式的語系，不是 UI 語言。

### 行動端主動寫入 `language: "system"`

行動端是只存改過欄位的儲存方式，其他偏好被自動寫入後，`language` 仍是 undefined，下次啟動就會變回英文。所以在 `createMobilePreferencesState` 載入偏好時，如果 store 回傳 `{}`，就透過 store 的 `update` 寫入 `{ language: "system" }`，並以此作為載入結果。替代方案是改 `useLanguagePreference` 只在讀取時判斷 `{}`，但上述自動寫入會讓它失效，所以不採用。

審查時發現：資料庫讀取失敗時 `load` 也回傳 `{}`。若此時寫入，資料會進 secure storage fallback 且時間較新，資料庫恢復後會以只含 `language` 的 fallback 蓋掉完整偏好。所以寫入改由 `MobilePreferencesStore` 新增的 `initializeIfEmpty(defaults)` 負責：在 store 的鎖內載入，只有「資料庫讀取成功且沒有任何列、沒有 fallback、沒有 legacy 資料」時才寫入 defaults；其餘情況只回傳載入結果，不寫入。`createMobilePreferencesState` 以它取代原本的 `load`。代價是資料庫故障那次啟動語言為英文。

### 設定頁把「系統預設」當成語言的預設值

實作後實際開啟設定頁才發現：設定頁用 `DEFAULT_UNIFIED_SETTINGS.language`（`"en"`）判斷語言有沒有被改過，也用它當重設目標。新安裝使用者的 `language` 是 `"system"`，所以會看到「已修改」的重設箭頭和「還原裝置預設值」，按下去反而變成英文。使用者決定：設定頁的語言預設值改成 `"system"`。做法是在 `apps/web/src/components/settings/SettingsPanels.logic.ts` 提供判斷語言是否偏離預設的函式，`SettingsPanels.tsx` 的變更清單、語言列重設按鈕與 `useSettingsRestore` 的還原都改用 `"system"`。替代方案是改 contracts 的 `DEFAULT_UNIFIED_SETTINGS.language`，但那也是 decoding default，會把沒選過語言的現有使用者一起切換，違反「現有使用者維持英文」，所以不採用。行動端的語言設定頁沒有重設功能，不需要改。

## Implementation Contract

**可觀察行為：**

- web／桌面畫面：`ensureClientSettingsHydrated()` 完成後，若 persistence 回傳 `null`，`getClientSettings().language === "system"`；若回傳已存設定，`language` 等於已存值（缺欄位時為 `"en"`）。
- 桌面選單：`clientSettings.get` 為 `Option.none()` 時，選單建立前會以 `"system"` 呼叫 `applyLanguage`；為 `Option.some(settings)` 時以 `settings.language` 呼叫。
- 行動端：`MobilePreferencesStore.initializeIfEmpty(defaults)` 只在確定為空時寫入 defaults 並回傳；資料庫讀取失敗或已有列（包括無法解析的列）時不寫入。`createMobilePreferencesState` 以 `initializeIfEmpty({ language: "system" })` 載入。
- 桌面畫面：有 `window.desktopBridge` 時，`"system"` 先以 `getPreferredSystemLanguages()` 解析，再用 `navigator.languages`。
- 寫入失敗（行動端 `update` 失敗）時，記錄 warning 並以 `{}` 繼續，UI 退回英文，不得讓偏好載入整體失敗。

**驗收方式：**

- `apps/web/src/hooks/useSettings.test.ts` 新增測試：persistence 回傳 `null` → snapshot `language` 為 `"system"`；回傳不含 `language` 的設定 → `"en"`。
- `apps/desktop/src/window/DesktopApplicationMenu.test.ts` 新增測試：沒有已存設定時，選單以 OS 語言（例如 `zh-Hant-TW` → `zh-TW` catalog）建立。
- `apps/mobile/src/state/preferences.test.ts` 新增測試：空 store → 寫入 `language: "system"`；非空且無 `language` → 不寫入。
- `apps/web/src/components/settings/SettingsPanels.logic.test.ts` 新增測試：`system` 不算已修改，`en`、`zh-TW` 算已修改；重設值本身不算已修改。
- `apps/mobile/src/persistence/mobile-preferences.test.ts` 新增 `initializeIfEmpty` 的表格測試（見 spec 範例表）。
- `apps/web/src/i18n/runtime.test.ts` 新增：有 desktop bridge 時用 OS 語言清單；沒有時用 `navigator.languages`。

- 設定頁：`language` 為 `"system"` 時，語言列不顯示重設按鈕，「還原裝置預設值」的變更清單不含「語言」；按語言重設或「還原裝置預設值」後，`language` 變成 `"system"`。

**範圍內：** `apps/web/src/hooks/useSettings.ts`、`apps/desktop/src/window/DesktopApplicationMenu.ts`、`apps/mobile/src/state/preferences.ts`、`apps/web/src/components/settings/SettingsPanels.tsx`、`apps/web/src/components/settings/SettingsPanels.logic.ts`、`apps/web/src/i18n/runtime.ts`、`apps/mobile/src/persistence/mobile-preferences.ts` 及其測試。

**範圍外：** contracts（包括 `DEFAULT_UNIFIED_SETTINGS`）、語系解析、行動端設定頁、翻譯檔、server。

## Risks / Trade-offs

- [從沒改過任何設定的舊使用者會被切換到系統語言] → 他們沒有選過語言，且可在設定頁改回；接受。
- [web 每個瀏覽器／origin 各算一次新安裝] → 設定本來就存在各瀏覽器，行為一致；接受。
- [行動端寫入失敗或資料庫讀取失敗時退回英文] → 只影響當次顯示語言，下次啟動會再判斷。
- [舊使用者（已存 `"en"`、從沒選過語言）在設定頁會看到語言有重設箭頭，「還原裝置預設值」也可按] → 設定頁以 `"system"` 為預設的直接結果，使用者已接受。
