# zh-tw-gt-catalogs Specification

## Purpose

The zh-TW gt catalogs give the web, desktop, and mobile clients a Taiwan Traditional Chinese translation for every string the upstream gt-react and gt-i18n integration extracts, so the fork can follow upstream's own translation pipeline instead of rewriting gt-wrapped strings itself.

## Requirements

### Requirement: zh-TW is a supported gt locale in every client

The web, mobile, and desktop apps SHALL each list `zh-TW` in the `locales` array of their `gt.config.json`. The mobile catalog loader table and the desktop catalog loader table SHALL each have a `zh-TW` entry that loads that app's `translations/zh-TW.json`. The web client SHALL load `translations/zh-TW.json` through its existing per-locale dynamic import without a dedicated entry.

#### Scenario: Selecting Traditional Chinese loads the zh-TW catalog

- **WHEN** the saved language is `zh-TW`
- **THEN** each client activates the `zh-TW` catalog, and a gt-wrapped string with a `zh-TW` translation renders that translation instead of English

##### Example: where zh-TW is declared

| App     | `gt.config.json` lists `zh-TW` | Loader entry for `zh-TW`             |
| ------- | ------------------------------ | ------------------------------------ |
| web     | yes                            | dynamic import by locale (no entry)  |
| mobile  | yes                            | `CATALOGS["zh-TW"]` in I18nProvider  |
| desktop | yes                            | `CATALOGS["zh-TW"]` in i18n/messages |

<!-- @trace
source: sync-upstream-gt-zh-tw
updated: 2026-11-24
code:
  - apps/mobile/gt.config.json
  - apps/mobile/src/i18n/translations/zh-TW.json
  - apps/desktop/src/i18n/messages.ts
  - apps/web/src/i18n/translations/zh-TW.json
  - apps/desktop/gt.config.json
  - docs/adr/README.md
  - docs/DEVELOPMENT.md
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - docs/adr/0001-compile-time-translation-overlay.md
  - apps/web/gt.config.json
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - apps/web/src/i18n/runtime.ts
  - docs/adr/0003-ride-upstream-gt-catalogs.md
  - apps/desktop/src/i18n/translations/zh-TW.json
  - apps/mobile/src/i18n/I18nProvider.tsx
tests:
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - apps/web/src/i18n/locales.test.ts
  - packages/client-runtime/src/locales.test.ts
  - apps/web/src/i18n/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: zh-TW catalog keys match the source catalog

For each of the web, mobile, and desktop apps, the set of keys in `translations/zh-TW.json` SHALL equal the set of keys in that app's `translations/en.json`. The upstream catalog check `node scripts/i18n-check.ts` SHALL report no problem for `zh-TW` in any app.

#### Scenario: Catalog check after an upstream sync

- **WHEN** the maintainer runs `node scripts/i18n-check.ts` on the commit that ships this change
- **THEN** it exits with status 0 and prints no line naming `zh-TW.json`

#### Scenario: Upstream adds a new message

- **WHEN** a later upstream sync adds a key to `apps/web/src/i18n/translations/en.json` and `apps/web/src/i18n/translations/zh-TW.json` is not updated
- **THEN** `node scripts/i18n-check.ts` exits with a non-zero status and names the missing key for `zh-TW.json`

<!-- @trace
source: sync-upstream-gt-zh-tw
updated: 2026-11-24
code:
  - apps/mobile/gt.config.json
  - apps/mobile/src/i18n/translations/zh-TW.json
  - apps/desktop/src/i18n/messages.ts
  - apps/web/src/i18n/translations/zh-TW.json
  - apps/desktop/gt.config.json
  - docs/adr/README.md
  - docs/DEVELOPMENT.md
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - docs/adr/0001-compile-time-translation-overlay.md
  - apps/web/gt.config.json
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - apps/web/src/i18n/runtime.ts
  - docs/adr/0003-ride-upstream-gt-catalogs.md
  - apps/desktop/src/i18n/translations/zh-TW.json
  - apps/mobile/src/i18n/I18nProvider.tsx
tests:
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - apps/web/src/i18n/locales.test.ts
  - packages/client-runtime/src/locales.test.ts
  - apps/web/src/i18n/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: zh-TW translations preserve message structure

Every `zh-TW` catalog value SHALL have the same shape as the English value of the same key. For a string value, the translation SHALL parse as an ICU message, SHALL use the same set of argument names as the English message, SHALL keep each `select` argument's option keys, and SHALL keep an `other` option for each `plural` argument. For an array value (a JSX entry), the translation SHALL be an array that contains every element and variable placeholder of the English entry exactly once, identified by its `i` value, with the same `t` (element tag) or `k` (variable key). The order of placeholders and the way surrounding text is split into strings SHALL NOT affect validity.

#### Scenario: Placeholder and ICU parity

- **WHEN** the English value is `{organization} manages T3 Code updates.`
- **THEN** the translation contains the argument `{organization}` and no other argument

##### Example: structure checks

| English value                                                                      | Translation                                                                          | Valid |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----- |
| `{organization} manages T3 Code updates.`                                          | `{organization} 管理 T3 Code 更新。`                                                 | yes   |
| `{organization} manages T3 Code updates.`                                          | `{org} 管理 T3 Code 更新。`                                                          | no    |
| `{runtime, select, codex {Codex} other {{providerName}}}`                          | `{runtime, select, codex {Codex} other {{providerName}}}`                            | yes   |
| `{runtime, select, codex {Codex} other {{providerName}}}`                          | `{runtime, select, other {{providerName}}}`                                          | no    |
| `{n, plural, one {# file} other {# files}}`                                        | `{n, plural, other {# 個檔案}}`                                                      | yes   |
| `["Clone ", {"i":1,"k":"_gt_value_1","v":"v"}, " and bring the files."]`           | `["複製 ", {"i":1,"k":"_gt_value_1","v":"v"}, "，並帶上檔案。"]`                     | yes   |
| `["New thread in", " ", {"t":"span","i":1,"c":{"i":2,"k":"_gt_value_2","v":"v"}}]` | `["在 ", {"t":"span","i":1,"c":{"i":2,"k":"_gt_value_2","v":"v"}}, " 中新增執行緒"]` | yes   |
| `["Clone ", {"i":1,"k":"_gt_value_1","v":"v"}, " and bring the files."]`           | `"複製並帶上檔案。"`                                                                 | no    |

<!-- @trace
source: sync-upstream-gt-zh-tw
updated: 2026-11-24
code:
  - apps/mobile/gt.config.json
  - apps/mobile/src/i18n/translations/zh-TW.json
  - apps/desktop/src/i18n/messages.ts
  - apps/web/src/i18n/translations/zh-TW.json
  - apps/desktop/gt.config.json
  - docs/adr/README.md
  - docs/DEVELOPMENT.md
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - docs/adr/0001-compile-time-translation-overlay.md
  - apps/web/gt.config.json
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - apps/web/src/i18n/runtime.ts
  - docs/adr/0003-ride-upstream-gt-catalogs.md
  - apps/desktop/src/i18n/translations/zh-TW.json
  - apps/mobile/src/i18n/I18nProvider.tsx
tests:
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - apps/web/src/i18n/locales.test.ts
  - packages/client-runtime/src/locales.test.ts
  - apps/web/src/i18n/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: zh-TW translations use Taiwan Traditional Chinese terms

Every `zh-TW` catalog value SHALL be written in Traditional Chinese as used in Taiwan. The catalogs SHALL use the fork glossary for core terms and SHALL keep product, provider, and command names in their original form. The catalogs SHALL NOT contain the Mainland Chinese terms in the table below, except where the term is part of a longer Taiwan term (for example `用戶` inside `用戶端`, the Taiwan term for "client").

#### Scenario: Core term in a translated message

- **WHEN** the English value is `Thread on {machine}`
- **THEN** the translation uses `執行緒` for "Thread" and keeps `{machine}`

##### Example: glossary

| English      | zh-TW    |
| ------------ | -------- |
| Thread       | 執行緒   |
| Agent        | 代理     |
| Pull request | 提取要求 |
| Worktree     | 工作樹   |
| Provider     | 提供者   |
| Project      | 專案     |
| Side chat    | 旁支對話 |
| Full access  | 完整存取 |
| Supervised   | 受監督   |
| Settings     | 設定     |
| Terminal     | 終端機   |

##### Example: terms that SHALL NOT appear

| Mainland term | Taiwan term |
| ------------- | ----------- |
| 軟件          | 軟體        |
| 文件夾        | 資料夾      |
| 默認          | 預設        |
| 鏈接          | 連結        |
| 網絡          | 網路        |
| 視頻          | 影片        |
| 用戶          | 使用者      |
| 智能體        | 代理        |
| 會話          | 執行緒      |

<!-- @trace
source: sync-upstream-gt-zh-tw
updated: 2026-11-24
code:
  - apps/mobile/gt.config.json
  - apps/mobile/src/i18n/translations/zh-TW.json
  - apps/desktop/src/i18n/messages.ts
  - apps/web/src/i18n/translations/zh-TW.json
  - apps/desktop/gt.config.json
  - docs/adr/README.md
  - docs/DEVELOPMENT.md
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - docs/adr/0001-compile-time-translation-overlay.md
  - apps/web/gt.config.json
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - apps/web/src/i18n/runtime.ts
  - docs/adr/0003-ride-upstream-gt-catalogs.md
  - apps/desktop/src/i18n/translations/zh-TW.json
  - apps/mobile/src/i18n/I18nProvider.tsx
tests:
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - apps/web/src/i18n/locales.test.ts
  - packages/client-runtime/src/locales.test.ts
  - apps/web/src/i18n/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: Traditional Chinese system locales resolve to zh-TW

When the saved language is `system` or a value that is not a supported locale, the shared locale resolution used by the web, mobile, and desktop clients SHALL map a system language tag whose language is `zh` and whose script or region is `Hant`, `TW`, `HK`, or `MO` (compared case-insensitively, separated by `-` or `_`) to the `zh-TW` catalog when `zh-TW` is supported, and SHALL NOT map such a tag to `zh`. The formatting locale SHALL be the matching system tag with `_` replaced by `-`. Other tags SHALL resolve as they do upstream.

#### Scenario: Taiwan device

- **WHEN** the saved language is `system` and the first system locale is `zh-Hant-TW`
- **THEN** the catalog locale is `zh-TW` and the formatting locale is `zh-Hant-TW`

##### Example: system locale resolution with zh-TW supported

| Saved language | System locales   | Catalog locale | Formatting locale |
| -------------- | ---------------- | -------------- | ----------------- |
| `system`       | `zh-Hant-TW`     | `zh-TW`        | `zh-Hant-TW`      |
| `system`       | `zh_HK`          | `zh-TW`        | `zh-HK`           |
| `system`       | `zh-MO`, `en-US` | `zh-TW`        | `zh-MO`           |
| `system`       | `zh-CN`          | `zh`           | `zh-CN`           |
| `system`       | `zh-Hans`        | `zh`           | `zh-Hans`         |
| `zh-TW`        | `en-US`          | `zh-TW`        | `zh-TW`           |
| `system`       | `fr-CA`          | `fr`           | `fr-CA`           |

##### Example: zh-TW not supported

- **GIVEN** the supported locales are `en`, `zh`
- **WHEN** the saved language is `system` and the system locales are `zh-TW`, `en-GB`
- **THEN** the catalog locale is `en` and the formatting locale is `en-GB`

<!-- @trace
source: sync-upstream-gt-zh-tw
updated: 2026-11-24
code:
  - apps/mobile/gt.config.json
  - apps/mobile/src/i18n/translations/zh-TW.json
  - apps/desktop/src/i18n/messages.ts
  - apps/web/src/i18n/translations/zh-TW.json
  - apps/desktop/gt.config.json
  - docs/adr/README.md
  - docs/DEVELOPMENT.md
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - docs/adr/0001-compile-time-translation-overlay.md
  - apps/web/gt.config.json
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - apps/web/src/i18n/runtime.ts
  - docs/adr/0003-ride-upstream-gt-catalogs.md
  - apps/desktop/src/i18n/translations/zh-TW.json
  - apps/mobile/src/i18n/I18nProvider.tsx
tests:
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - apps/web/src/i18n/locales.test.ts
  - packages/client-runtime/src/locales.test.ts
  - apps/web/src/i18n/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->
