# first-install-language Specification

## Purpose

A fresh install of T3 Code picks its UI language from the operating system or browser instead of always starting in English, while users who already have saved settings keep the language they had.

## Requirements

### Requirement: Web and desktop renderer default to system language when no client settings are saved

When the web or desktop renderer loads client settings and no saved client settings exist, the in-memory client settings SHALL use `language: "system"`. When saved client settings exist, the renderer SHALL use their `language` value, and a saved object without a `language` field SHALL continue to decode to `"en"`. Once the user changes any client setting, the persisted client settings SHALL contain the `language` value that was in memory.

#### Scenario: No saved client settings

- **WHEN** the renderer hydrates client settings and the persistence layer returns no saved settings
- **THEN** the client settings snapshot has `language: "system"` and the UI language resolves from the host's preferred languages

##### Example: hydration outcomes

| Saved client settings           | Host languages   | Snapshot `language` | UI catalog |
| ------------------------------- | ---------------- | ------------------- | ---------- |
| none                            | `zh-TW`, `en-US` | `system`            | `zh-TW`    |
| none                            | `nl-NL`          | `system`            | `en`       |
| `{ language: "zh" }`            | `zh-TW`          | `zh`                | `zh`       |
| saved object without `language` | `zh-TW`          | `en`                | `en`       |

#### Scenario: First setting change persists the system language

- **WHEN** a user on a fresh install changes any client setting
- **THEN** the persisted client settings contain `language: "system"`

<!-- @trace
source: first-install-follow-system-language
updated: 2026-11-25
code:
  - apps/web/src/hooks/useSettings.ts
  - apps/web/src/components/settings/SettingsPanels.logic.ts
  - apps/web/src/i18n/runtime.ts
  - apps/web/src/components/settings/SettingsPanels.tsx
  - apps/mobile/src/persistence/mobile-preferences.ts
  - apps/mobile/src/state/preferences.ts
  - apps/desktop/src/window/DesktopApplicationMenu.ts
tests:
  - apps/web/src/components/settings/SettingsPanels.logic.test.ts
  - apps/web/src/hooks/useSettings.test.ts
  - apps/mobile/src/state/preferences.test.ts
  - apps/web/src/i18n/runtime.test.ts
  - apps/mobile/src/features/agent-awareness/remoteRegistration.test.ts
  - apps/mobile/src/persistence/mobile-preferences.test.ts
  - apps/desktop/src/window/DesktopApplicationMenu.test.ts
-->

---

### Requirement: Desktop application menu follows system language when no client settings are saved

When the desktop main process builds its application menu and no saved client settings exist, it SHALL apply the language `"system"`, resolving against the OS preferred languages. When saved client settings exist, it SHALL apply their `language` value.

#### Scenario: Menu on a fresh install

- **WHEN** the desktop app starts with no saved client settings on a system whose preferred languages begin with `zh-Hant-TW`
- **THEN** the application menu is built with the `zh-TW` catalog

<!-- @trace
source: first-install-follow-system-language
updated: 2026-11-25
code:
  - apps/web/src/hooks/useSettings.ts
  - apps/web/src/components/settings/SettingsPanels.logic.ts
  - apps/web/src/i18n/runtime.ts
  - apps/web/src/components/settings/SettingsPanels.tsx
  - apps/mobile/src/persistence/mobile-preferences.ts
  - apps/mobile/src/state/preferences.ts
  - apps/desktop/src/window/DesktopApplicationMenu.ts
tests:
  - apps/web/src/components/settings/SettingsPanels.logic.test.ts
  - apps/web/src/hooks/useSettings.test.ts
  - apps/mobile/src/state/preferences.test.ts
  - apps/web/src/i18n/runtime.test.ts
  - apps/mobile/src/features/agent-awareness/remoteRegistration.test.ts
  - apps/mobile/src/persistence/mobile-preferences.test.ts
  - apps/desktop/src/window/DesktopApplicationMenu.test.ts
-->

---

### Requirement: Mobile stores system language on a fresh install

When the mobile app loads its preferences and the preferences storage is confirmed empty, it SHALL persist `language: "system"` so that later automatic preference writes do not revert the language to English. Storage is confirmed empty only when the preferences database was read successfully and returned no stored row, and neither the secure-storage fallback nor the legacy secure-storage entry holds preferences. When the database read fails, or a stored row exists but cannot be parsed, the app SHALL NOT write preferences during load. When stored preferences are non-empty and lack `language`, the language SHALL remain the existing default `"en"`.

#### Scenario: Empty mobile preferences

- **WHEN** the mobile app loads preferences, the database read succeeds with no stored row, and secure storage holds no fallback or legacy preferences
- **THEN** the store contains `language: "system"` afterward and the UI language resolves from the device languages

#### Scenario: Existing mobile preferences without a language

- **WHEN** the mobile app loads preferences that contain other keys but no `language`
- **THEN** the store is not modified and the UI language is `en`

#### Scenario: Database unavailable at launch

- **WHEN** the preferences database read fails and secure storage holds no fallback or legacy preferences
- **THEN** no preferences are written during load, so a later database recovery cannot be overwritten by a newer fallback that only holds `language`

##### Example: when load writes the system language

| Database read | Stored row             | Fallback | Legacy | Writes `language: "system"` |
| ------------- | ---------------------- | -------- | ------ | --------------------------- |
| succeeds      | none                   | none     | none   | yes                         |
| fails         | n/a                    | none     | none   | no                          |
| succeeds      | unparseable            | none     | none   | no                          |
| succeeds      | `{ baseFontSize: 16 }` | none     | none   | no                          |

<!-- @trace
source: first-install-follow-system-language
updated: 2026-11-25
code:
  - apps/web/src/hooks/useSettings.ts
  - apps/web/src/components/settings/SettingsPanels.logic.ts
  - apps/web/src/i18n/runtime.ts
  - apps/web/src/components/settings/SettingsPanels.tsx
  - apps/mobile/src/persistence/mobile-preferences.ts
  - apps/mobile/src/state/preferences.ts
  - apps/desktop/src/window/DesktopApplicationMenu.ts
tests:
  - apps/web/src/components/settings/SettingsPanels.logic.test.ts
  - apps/web/src/hooks/useSettings.test.ts
  - apps/mobile/src/state/preferences.test.ts
  - apps/web/src/i18n/runtime.test.ts
  - apps/mobile/src/features/agent-awareness/remoteRegistration.test.ts
  - apps/mobile/src/persistence/mobile-preferences.test.ts
  - apps/desktop/src/window/DesktopApplicationMenu.test.ts
-->

---

### Requirement: Desktop renderer resolves system language from the OS

When the web UI runs inside the desktop app and `language` resolves as `"system"`, the renderer SHALL use the OS preferred languages reported by the desktop bridge ahead of `navigator.languages`, because packaged desktop builds pin `navigator.languages` to `en-US`. Outside the desktop app the renderer SHALL keep using `navigator.languages`.

#### Scenario: Packaged desktop on a Traditional Chinese OS

- **WHEN** the desktop bridge reports preferred languages `zh-Hant-TW` and `navigator.languages` is `en-US`, with `language: "system"`
- **THEN** the UI catalog is `zh-TW`

#### Scenario: Browser without a desktop bridge

- **WHEN** no desktop bridge exists and `navigator.languages` is `zh-TW`, with `language: "system"`
- **THEN** the UI catalog is `zh-TW`

<!-- @trace
source: first-install-follow-system-language
updated: 2026-11-25
code:
  - apps/web/src/hooks/useSettings.ts
  - apps/web/src/components/settings/SettingsPanels.logic.ts
  - apps/web/src/i18n/runtime.ts
  - apps/web/src/components/settings/SettingsPanels.tsx
  - apps/mobile/src/persistence/mobile-preferences.ts
  - apps/mobile/src/state/preferences.ts
  - apps/desktop/src/window/DesktopApplicationMenu.ts
tests:
  - apps/web/src/components/settings/SettingsPanels.logic.test.ts
  - apps/web/src/hooks/useSettings.test.ts
  - apps/mobile/src/state/preferences.test.ts
  - apps/web/src/i18n/runtime.test.ts
  - apps/mobile/src/features/agent-awareness/remoteRegistration.test.ts
  - apps/mobile/src/persistence/mobile-preferences.test.ts
  - apps/desktop/src/window/DesktopApplicationMenu.test.ts
-->

---

### Requirement: Web settings treat system language as the language default

The web settings page SHALL treat `"system"` as the default `language` value. The language row SHALL show its reset action only when `language` is not `"system"`, the reset action SHALL set `language` to `"system"`, the list of changed settings that enables "Restore defaults" SHALL include Language only when `language` is not `"system"`, and "Restore defaults" SHALL set `language` to `"system"`. The decoding default of the `language` client setting SHALL remain `"en"`.

#### Scenario: Fresh install sees no language change

- **WHEN** a user on a fresh install opens the settings page with `language: "system"`
- **THEN** the language row shows no reset action and Language is not listed as a changed setting

##### Example: language change detection

| `language` | Counts as changed |
| ---------- | ----------------- |
| `system`   | no                |
| `en`       | yes               |
| `zh-TW`    | yes               |

#### Scenario: Reset returns to the system language

- **WHEN** a user whose `language` is `en` presses the language reset action or "Restore defaults"
- **THEN** the saved `language` becomes `system`

<!-- @trace
source: first-install-follow-system-language
updated: 2026-11-25
code:
  - apps/web/src/hooks/useSettings.ts
  - apps/web/src/components/settings/SettingsPanels.logic.ts
  - apps/web/src/i18n/runtime.ts
  - apps/web/src/components/settings/SettingsPanels.tsx
  - apps/mobile/src/persistence/mobile-preferences.ts
  - apps/mobile/src/state/preferences.ts
  - apps/desktop/src/window/DesktopApplicationMenu.ts
tests:
  - apps/web/src/components/settings/SettingsPanels.logic.test.ts
  - apps/web/src/hooks/useSettings.test.ts
  - apps/mobile/src/state/preferences.test.ts
  - apps/web/src/i18n/runtime.test.ts
  - apps/mobile/src/features/agent-awareness/remoteRegistration.test.ts
  - apps/mobile/src/persistence/mobile-preferences.test.ts
  - apps/desktop/src/window/DesktopApplicationMenu.test.ts
-->
