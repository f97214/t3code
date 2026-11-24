## 1. 判斷依據：用「沒有已存設定」判斷新安裝

- [x] 1.1 實作「Web and desktop renderer default to system language when no client settings are saved」：在 `apps/web/src/hooks/useSettings.ts` 的 `hydrateClientSettings` 中，persistence 回傳 `null` 時，把 snapshot 換成 `{ ...DEFAULT_CLIENT_SETTINGS, language: "system" }`，依照「web／桌面只改記憶體中的 snapshot，不主動寫檔」不主動寫入。完成時：沒有已存設定 → `getClientSettings().language === "system"`；已存設定不含 `language` → `"en"`；新安裝後第一次 `persistClientSettingsPatch` 寫入的設定含 `language: "system"`。驗證：在 `apps/web/src/hooks/useSettings.test.ts` 的 hydration 區塊新增這三個測試，並以 `vp test run apps/web/src/hooks/useSettings.test.ts` 通過。
- [x] 1.2 實作「Desktop application menu follows system language when no client settings are saved」：`apps/desktop/src/window/DesktopApplicationMenu.ts` 的 `applySavedLanguage` 在 `clientSettings.get` 為 `Option.none()` 時，以 `"system"` 呼叫 `applyLanguage`，`Option.some` 時維持用已存的 `language`。完成時：新安裝且 OS 語言為 `zh-Hant-TW` 時，選單以 `zh-TW` catalog 建立。驗證：在 `apps/desktop/src/window/DesktopApplicationMenu.test.ts` 新增測試，並以 `vp test run apps/desktop/src/window/DesktopApplicationMenu.test.ts` 通過。

## 2. 行動端主動寫入 `language: "system"`

- [x] 2.1 實作「Mobile stores system language on a fresh install」：在 `apps/mobile/src/state/preferences.ts` 的 `createMobilePreferencesState` 載入偏好時，store 回傳 `{}` 就透過 store 的 `update` 寫入 `{ language: "system" }`，並以寫入後的偏好作為載入結果；寫入失敗時記錄 warning 並以 `{}` 繼續。完成時：空 store → `mobilePreferencesAtom` 與之後的 store `load` 都含 `language: "system"`；store 有其他欄位但沒有 `language` → 不寫入，UI 為 `en`。驗證：在 `apps/mobile/src/state/preferences.test.ts` 新增空 store、非空 store、寫入失敗三個測試，並以 `vp test run apps/mobile/src/state/preferences.test.ts` 通過。

## 3. 整體驗證

- [x] 3.1 [after: 1.1, 1.2, 2.1] 確認改動通過型別檢查與相關檢查：`vp run typecheck` 與 `vp run check:changed` 都無錯誤。另外在隔離的開發資料下用 `test-t3-app` 開啟 web（沒有已存設定、瀏覽器語言為 `zh-TW`），手動確認首頁與設定頁「語言」欄位顯示繁體中文與「系統預設」。

## 4. 設定頁把「系統預設」當成語言的預設值

- [x] 4.1 實作「Web settings treat system language as the language default」，依照「設定頁把「系統預設」當成語言的預設值」：在 `apps/web/src/components/settings/SettingsPanels.logic.ts` 新增判斷 `language` 是否偏離 `"system"` 的函式，`SettingsPanels.tsx` 的「還原裝置預設值」變更清單、語言列重設按鈕、`useSettingsRestore` 的還原都改用它與 `"system"`。完成時：`language` 為 `system` 時不算已修改，`en`、`zh-TW` 算已修改；重設與還原後 `language` 為 `system`。驗證：`apps/web/src/components/settings/SettingsPanels.logic.test.ts` 新增表格測試並以 `vp test run apps/web/src/components/settings/SettingsPanels.logic.test.ts` 通過；在 dev server 開設定頁，手動確認新安裝時語言列沒有重設箭頭，改成 English 後按重設會回到「系統預設」。
- [x] 4.2 [after: 4.1] 重新跑 `vp run check:changed`，確認全部通過。

## 5. 審查後修正

- [x] 5.1 實作「Desktop renderer resolves system language from the OS」，依照「桌面畫面優先讀 OS 語言清單」：`apps/web/src/i18n/runtime.ts` 的 `applyLanguageSetting` 把 `window.desktopBridge?.getPreferredSystemLanguages?.()` 放在 `navigator.languages` 前面。完成時：bridge 回報 `zh-Hant-TW`、`navigator.languages` 為 `en-US` 時 catalog 為 `zh-TW`；沒有 bridge 時沿用 `navigator.languages`。驗證：`apps/web/src/i18n/runtime.test.ts` 新增兩個測試並以 `vp test run apps/web/src/i18n/runtime.test.ts` 通過。
- [x] 5.2 修正「Mobile stores system language on a fresh install」只在確定為空時寫入：`apps/mobile/src/persistence/mobile-preferences.ts` 的 `MobilePreferencesStore` 新增 `initializeIfEmpty(defaults)`，`apps/mobile/src/state/preferences.ts` 改用它載入，並更新所有 `MobilePreferencesStore.of` 替身。完成時：符合 spec 範例表四列（只有資料庫讀取成功且無列、無 fallback、無 legacy 時寫入）。驗證：新增 `apps/mobile/src/persistence/mobile-preferences.test.ts` 的表格測試，並以 `vp test run` 執行該檔、`apps/mobile/src/state/preferences.test.ts`、`apps/mobile/src/features/agent-awareness/remoteRegistration.test.ts` 通過。
- [x] 5.3 補「Web settings treat system language as the language default」的重設值測試：`apps/web/src/components/settings/SettingsPanels.logic.test.ts` 斷言 `LANGUAGE_RESET_VALUE` 為 `"system"` 且 `hasChangedLanguage(LANGUAGE_RESET_VALUE)` 為 false。驗證：`vp test run apps/web/src/components/settings/SettingsPanels.logic.test.ts` 通過。
- [x] 5.4 [after: 5.1, 5.2, 5.3] 重新跑 `vp run check:changed` 確認全部通過。
