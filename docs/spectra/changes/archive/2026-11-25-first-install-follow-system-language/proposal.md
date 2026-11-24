## Why

新安裝 T3 Code 時，UI 語言一律是英文，因為 `language` 設定讀不到值時會補上 `"en"`（`packages/contracts/src/settings.ts`）。系統是繁體中文的使用者得自己到設定裡找語言選項。「跟隨系統」的解析邏輯三個平台都已經有了，只差新安裝時沒有用上它。

## What Changes

- 新安裝（找不到任何已存設定）時，UI 語言預設為 `"system"`，也就是照作業系統或瀏覽器的語言順序挑一個支援的語系。
- web／桌面畫面：載入 client 設定時，如果完全沒有已存的設定，記憶體中的 `language` 用 `"system"`；之後使用者改任何設定而整份寫入時，`"system"` 也會一起被存下來。
- 桌面原生選單：啟動時讀不到已存設定，就用 `"system"` 套用語言，不再停在英文。
- 行動端：偏好設定的儲存區完全是空的時候，寫入 `language: "system"`，讓之後 App 自動寫入其他偏好時，語言不會翻回英文。
- web 設定頁把「系統預設」當成語言的預設值：新安裝的人不會看到語言「已修改」的重設箭頭；按語言重設或「還原裝置預設值」會回到「系統預設」，不再固定成英文。
- 已有設定的現有使用者維持原本行為：設定檔存在但沒有 `language` 欄位時，仍補上 `"en"`。

## Non-Goals (optional)

## Capabilities

### New Capabilities

- `first-install-language`: 新安裝時 UI 語言跟隨系統語言，現有使用者維持原本語言

### Modified Capabilities

## Impact

- 受影響程式碼：
  - apps/web/src/hooks/useSettings.ts
  - apps/desktop/src/window/DesktopApplicationMenu.ts
  - apps/mobile/src/state/preferences.ts
  - apps/web/src/components/settings/SettingsPanels.tsx
  - apps/web/src/components/settings/SettingsPanels.logic.ts
- 不變更：packages/contracts/src/settings.ts 的 `language` decoding default 維持 `"en"`；不新增 wire contract。
- 使用者可見影響：已選英文的現有使用者按「還原裝置預設值」後，會改成跟隨系統語言。
- 使用者可見影響：從沒改過任何設定的舊使用者，下次啟動也會被當成新安裝；web 的每個瀏覽器／origin 各自判斷一次。
