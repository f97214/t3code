# ui-translation-overlay Specification

## Purpose

The UI translation overlay translates the client user interface (web, desktop, and mobile) into a selected locale without editing component source. At build time it rewrites English UI strings into dictionary lookups, and it keeps the translations in standalone per-locale dictionaries so the fork stays easy to sync with upstream.

## Requirements

### Requirement: Build-time rewrite of JSX text

The overlay transform SHALL rewrite every JSX text segment that contains at least one Latin letter into a lookup call keyed by that text with whitespace collapsed to single spaces and trimmed. The transform SHALL keep the whitespace that JSX would render around the text, and SHALL NOT add or remove line breaks in the transformed source.

#### Scenario: Plain JSX text becomes a lookup

- **WHEN** a client source file contains a JSX element whose only child is English text
- **THEN** the transformed source renders the lookup result for that text in place of the literal text

##### Example: text rewrites

| Source                                                                             | Transformed child                        | Lookup key                      |
| ---------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------- |
| `<span>Save changes</span>`                                                        | `{__t("Save changes")}`                  | `Save changes`                  |
| `<p>` + newline + `Ask before deleting` + newline + `a thread.` + newline + `</p>` | `{__t("Ask before deleting a thread.")}` | `Ask before deleting a thread.` |
| `<span>—</span>`                                                                   | unchanged                                | none (no Latin letter)          |

#### Scenario: Line numbers are preserved

- **WHEN** a source file is transformed
- **THEN** the transformed source has the same number of lines as the original, and every untouched statement stays on its original line

<!-- @trace
source: add-zh-tw-i18n-overlay
updated: 2026-11-15
code:
  - pnpm-workspace.yaml
  - .agents/skills/spectra-commit/SKILL.md
  - docs/adr/0001-compile-time-translation-overlay.md
  - docs/adr/README.md
  - apps/mobile/src/App.tsx
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - scripts/i18n-overlay.ts
  - .agents/skills/spectra-analyze/SKILL.md
  - .agents/skills/spectra-archive/SKILL.md
  - apps/mobile/app.config.ts
  - .agents/skills/spectra-propose/SKILL.md
  - .agents/skills/spectra-verify/SKILL.md
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
  - .agents/skills/spectra-drift/SKILL.md
  - apps/web/vite.config.ts
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - .agents/skills/spectra-audit/SKILL.md
  - .agents/skills/spectra-debug/SKILL.md
  - .agents/skills/spectra-apply/SKILL.md
  - apps/web/vite/i18nOverlay.ts
  - .agents/skills/spectra-review/SKILL.md
  - apps/web/src/i18n/runtime.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/metro.config.js
  - vite.config.ts
  - AGENTS.md
  - .agents/skills/spectra-ingest/SKILL.md
  - .agents/skills/spectra-discuss/SKILL.md
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - apps/web/src/i18n/runtime.test.ts
-->

---

### Requirement: Mixed text and expressions form one message

When a JSX element's children contain a contiguous run of English text and non-text children (expression containers or JSX elements), the transform SHALL emit one message for the whole run, using positional placeholders `{0}`, `{1}`, and so on in source order, and SHALL pass the run's non-text children as values to a placeholder-aware lookup. An expression container holding only a string literal (such as `{" "}` or `{"\n"}`) SHALL be treated as text whose value is kept verbatim, including line breaks, so that the rendered output is unchanged. Text inside nested JSX elements SHALL be translated as its own message.

#### Scenario: Count inside a sentence

- **WHEN** a JSX element contains the children `Delete {count} files`
- **THEN** the transform emits the message `Delete {0} files` with `count` as value 0

##### Example: message construction

| Source children                                    | Message                                             | Values             |
| -------------------------------------------------- | --------------------------------------------------- | ------------------ |
| `Delete {count} files`                             | `Delete {0} files`                                  | `count`            |
| `Press <Kbd>K</Kbd> to search`                     | `Press {0} to search`                               | the `Kbd` element  |
| `{name} joined`                                    | `{0} joined`                                        | `name`             |
| `Nothing yet.{"\n"}Tap <Text>+</Text> to add one.` | `Nothing yet.` + line break + `Tap {0} to add one.` | the `Text` element |

<!-- @trace
source: add-zh-tw-i18n-overlay
updated: 2026-11-15
code:
  - pnpm-workspace.yaml
  - .agents/skills/spectra-commit/SKILL.md
  - docs/adr/0001-compile-time-translation-overlay.md
  - docs/adr/README.md
  - apps/mobile/src/App.tsx
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - scripts/i18n-overlay.ts
  - .agents/skills/spectra-analyze/SKILL.md
  - .agents/skills/spectra-archive/SKILL.md
  - apps/mobile/app.config.ts
  - .agents/skills/spectra-propose/SKILL.md
  - .agents/skills/spectra-verify/SKILL.md
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
  - .agents/skills/spectra-drift/SKILL.md
  - apps/web/vite.config.ts
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - .agents/skills/spectra-audit/SKILL.md
  - .agents/skills/spectra-debug/SKILL.md
  - .agents/skills/spectra-apply/SKILL.md
  - apps/web/vite/i18nOverlay.ts
  - .agents/skills/spectra-review/SKILL.md
  - apps/web/src/i18n/runtime.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/metro.config.js
  - vite.config.ts
  - AGENTS.md
  - .agents/skills/spectra-ingest/SKILL.md
  - .agents/skills/spectra-discuss/SKILL.md
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - apps/web/src/i18n/runtime.test.ts
-->

---

### Requirement: Visible attributes are rewritten

The transform SHALL rewrite the values of the JSX attributes `title`, `placeholder`, `aria-label`, `aria-description`, `alt`, `label`, `description`, and `tooltip` when the value is a string literal, an expression container holding a string literal, or a template literal. A template literal SHALL become a placeholder message whose values are its embedded expressions. The transform SHALL NOT rewrite any other attribute.

#### Scenario: Attribute allowlist

- **WHEN** a JSX element has `title="Close panel"` and `className="text-sm"`
- **THEN** the `title` value becomes a lookup of `Close panel` and `className` stays unchanged

##### Example: attribute rewrites

| Attribute                                              | Rewritten | Message          |
| ------------------------------------------------------ | --------- | ---------------- |
| `placeholder="Search threads"`                         | yes       | `Search threads` |
| `aria-label` set to a template literal `Close ${name}` | yes       | `Close {0}`      |
| `data-testid="close-button"`                           | no        | none             |
| `className="flex"`                                     | no        | none             |

<!-- @trace
source: add-zh-tw-i18n-overlay
updated: 2026-11-15
code:
  - pnpm-workspace.yaml
  - .agents/skills/spectra-commit/SKILL.md
  - docs/adr/0001-compile-time-translation-overlay.md
  - docs/adr/README.md
  - apps/mobile/src/App.tsx
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - scripts/i18n-overlay.ts
  - .agents/skills/spectra-analyze/SKILL.md
  - .agents/skills/spectra-archive/SKILL.md
  - apps/mobile/app.config.ts
  - .agents/skills/spectra-propose/SKILL.md
  - .agents/skills/spectra-verify/SKILL.md
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
  - .agents/skills/spectra-drift/SKILL.md
  - apps/web/vite.config.ts
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - .agents/skills/spectra-audit/SKILL.md
  - .agents/skills/spectra-debug/SKILL.md
  - .agents/skills/spectra-apply/SKILL.md
  - apps/web/vite/i18nOverlay.ts
  - .agents/skills/spectra-review/SKILL.md
  - apps/web/src/i18n/runtime.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/metro.config.js
  - vite.config.ts
  - AGENTS.md
  - .agents/skills/spectra-ingest/SKILL.md
  - .agents/skills/spectra-discuss/SKILL.md
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - apps/web/src/i18n/runtime.test.ts
-->

---

### Requirement: Notification and confirmation call arguments are rewritten

The transform SHALL rewrite, when the value is a string literal or a template literal:

- the `title` and `description` properties of an object literal passed directly as an argument to `toastManager.add`;
- the first argument of `requestConfirmDialog`;
- the `title`, `message`, `confirmText`, and `cancelText` properties of an object literal passed directly as an argument to `Dialog.confirm` or `Dialog.prompt`;
- the first and second arguments of `Dialog.alert`.

The transform SHALL NOT rewrite properties of any other object literal, nor arguments of any other call.

#### Scenario: Toast title is translated at call time

- **WHEN** code calls `toastManager.add({ title: "Path copied", description: clipboardPath })`
- **THEN** `title` becomes a lookup of `Path copied` and `description` stays the expression `clipboardPath`

##### Example: dialog call rewrites

| Source                                                                                     | Rewritten              | Message                                   |
| ------------------------------------------------------------------------------------------ | ---------------------- | ----------------------------------------- |
| `requestConfirmDialog(` template literal `Add the backend at ${origin}?` `)`               | first argument         | `Add the backend at {0}?`                 |
| `Dialog.confirm({ title: "Discard changes?", confirmText: "Discard", destructive: true })` | `title`, `confirmText` | `Discard changes?`, `Discard`             |
| `Dialog.alert("Could not open attachment", "Try again.")`                                  | both arguments         | `Could not open attachment`, `Try again.` |

#### Scenario: Data objects are not translated

- **WHEN** code calls `createThread({ title: "New thread" })`
- **THEN** the transformed source passes the literal `"New thread"` unchanged

<!-- @trace
source: add-zh-tw-i18n-overlay
updated: 2026-11-15
code:
  - pnpm-workspace.yaml
  - .agents/skills/spectra-commit/SKILL.md
  - docs/adr/0001-compile-time-translation-overlay.md
  - docs/adr/README.md
  - apps/mobile/src/App.tsx
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - scripts/i18n-overlay.ts
  - .agents/skills/spectra-analyze/SKILL.md
  - .agents/skills/spectra-archive/SKILL.md
  - apps/mobile/app.config.ts
  - .agents/skills/spectra-propose/SKILL.md
  - .agents/skills/spectra-verify/SKILL.md
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
  - .agents/skills/spectra-drift/SKILL.md
  - apps/web/vite.config.ts
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - .agents/skills/spectra-audit/SKILL.md
  - .agents/skills/spectra-debug/SKILL.md
  - .agents/skills/spectra-apply/SKILL.md
  - apps/web/vite/i18nOverlay.ts
  - .agents/skills/spectra-review/SKILL.md
  - apps/web/src/i18n/runtime.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/metro.config.js
  - vite.config.ts
  - AGENTS.md
  - .agents/skills/spectra-ingest/SKILL.md
  - .agents/skills/spectra-discuss/SKILL.md
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - apps/web/src/i18n/runtime.test.ts
-->

---

### Requirement: Menu item labels are rewritten

The transform SHALL rewrite the `label` property of an object literal that is evaluated inside a function body, when the property value is a string literal or a template literal. The transform SHALL NOT rewrite a `label` property of an object literal evaluated at module scope, except as provided by the module-scope display property rule for files selected by the module-scope file list, of an object literal passed directly as an argument to a call whose callee name (identifier or member property) ends with `Command`, `Query`, `Action`, or `Result`, nor any other property name under this rule.

#### Scenario: Context menu item built at call time

- **WHEN** a function returns `[{ id: "pin", label: "Pin thread" }]`
- **THEN** `label` becomes a lookup of `Pin thread`

##### Example: label rewrites

| Source                                                                         | Rewritten | Message         |
| ------------------------------------------------------------------------------ | --------- | --------------- |
| `function items() { return [{ id: "pin", label: "Pin thread" }]; }`            | yes       | `Pin thread`    |
| inside a function, `label` set to a template literal `Filter by ${name}`       | yes       | `Filter by {0}` |
| module scope `const ACTIONS = [{ label: "Decline" }];` in an unlisted file     | no        | none            |
| inside a function, `{ id: "pin", value: "Pin thread" }`                        | no        | none            |
| inside a function, `useAtomCommand(command, { label: "answer link request" })` | no        | none            |
| inside a function, `useAction({ label: "Running source control action" })`     | no        | none            |

<!-- @trace
source: translate-module-scope-ui-strings
updated: 2026-11-15
code:
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - scripts/i18n-overlay.ts
  - apps/mobile/metro.config.js
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/web/src/i18n/runtime.ts
  - apps/web/vite/i18nOverlay.ts
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - apps/mobile/app.config.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - pnpm-workspace.yaml
  - apps/web/vite.config.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/src/App.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
tests:
  - apps/web/src/i18n/runtime.test.ts
  - scripts/i18n-overlay.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: Runnable item titles are rewritten

The transform SHALL rewrite the `title` and `description` properties of an object literal that is evaluated inside a function body and also has a property named `run`, when the property value is a string literal or a template literal. The same module-scope and `Command`/`Query`/`Action`/`Result` callee exclusions as for menu item labels SHALL apply, including the exception for files selected by the module-scope file list. The transform SHALL NOT rewrite `title` or `description` of an object literal evaluated inside a function body without a `run` property.

#### Scenario: Command palette action

- **WHEN** a function pushes `{ value: "action:triage", title: "Triage an issue", description: "An agent investigates a T3 Code problem", run: () => startTriage() }`
- **THEN** `title` becomes a lookup of `Triage an issue` and `description` becomes a lookup of `An agent investigates a T3 Code problem`

##### Example: runnable item rewrites

| Source                                                                               | Rewritten | Message              |
| ------------------------------------------------------------------------------------ | --------- | -------------------- |
| inside a function, `{ title: "Open pull requests", run: async () => {} }`            | yes       | `Open pull requests` |
| inside a function, `{ title: "New thread" }` without `run`                           | no        | none                 |
| inside a function, `createThread({ title: "New thread" })`                           | no        | none                 |
| module scope `const ITEM = { title: "Change theme", run() {} };` in an unlisted file | no        | none                 |

<!-- @trace
source: translate-module-scope-ui-strings
updated: 2026-11-15
code:
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - scripts/i18n-overlay.ts
  - apps/mobile/metro.config.js
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/web/src/i18n/runtime.ts
  - apps/web/vite/i18nOverlay.ts
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - apps/mobile/app.config.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - pnpm-workspace.yaml
  - apps/web/vite.config.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/src/App.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
tests:
  - apps/web/src/i18n/runtime.test.ts
  - scripts/i18n-overlay.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: Exclusions

The transform SHALL leave the following unchanged: content inside a gt-react `T` element, content inside elements named `code`, `pre`, or `kbd` compared case-insensitively (so `Code`, `Pre`, and `Kbd` components are included), strings without a Latin letter, JSX text runs that contain a literal `{` or `}` or an HTML entity the transform cannot decode, test files (file names containing `.test.`), and files under `node_modules`. When a file has nothing to rewrite, the transform SHALL return no result so the build uses the original source, and SHALL NOT inject the runtime import.

#### Scenario: Upstream-translated content is left alone

- **WHEN** a component renders `<T>Language</T>`
- **THEN** the text inside `T` is not rewritten

#### Scenario: File without UI strings

- **WHEN** a source file contains no rewritable string
- **THEN** the transform returns no result and the file has no added import

<!-- @trace
source: add-zh-tw-i18n-overlay
updated: 2026-11-15
code:
  - pnpm-workspace.yaml
  - .agents/skills/spectra-commit/SKILL.md
  - docs/adr/0001-compile-time-translation-overlay.md
  - docs/adr/README.md
  - apps/mobile/src/App.tsx
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - scripts/i18n-overlay.ts
  - .agents/skills/spectra-analyze/SKILL.md
  - .agents/skills/spectra-archive/SKILL.md
  - apps/mobile/app.config.ts
  - .agents/skills/spectra-propose/SKILL.md
  - .agents/skills/spectra-verify/SKILL.md
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
  - .agents/skills/spectra-drift/SKILL.md
  - apps/web/vite.config.ts
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - .agents/skills/spectra-audit/SKILL.md
  - .agents/skills/spectra-debug/SKILL.md
  - .agents/skills/spectra-apply/SKILL.md
  - apps/web/vite/i18nOverlay.ts
  - .agents/skills/spectra-review/SKILL.md
  - apps/web/src/i18n/runtime.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/metro.config.js
  - vite.config.ts
  - AGENTS.md
  - .agents/skills/spectra-ingest/SKILL.md
  - .agents/skills/spectra-discuss/SKILL.md
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - apps/web/src/i18n/runtime.test.ts
-->

---

### Requirement: Runtime lookup with source fallback

The overlay runtime SHALL return the active locale's translation for a message key when the active locale's dictionary contains that key, and SHALL return the source English text otherwise. When the active locale is English, the runtime SHALL return the source text without consulting a dictionary.

#### Scenario: Missing translation falls back to English

- **WHEN** the active locale is `zh-TW` and the dictionary has no entry for `Codex`
- **THEN** the UI shows `Codex`

##### Example: lookups

| Active locale | Key            | Dictionary entry | Result         |
| ------------- | -------------- | ---------------- | -------------- |
| `zh-TW`       | `Save changes` | `儲存變更`       | `儲存變更`     |
| `zh-TW`       | `Codex`        | none             | `Codex`        |
| `en`          | `Save changes` | any              | `Save changes` |

<!-- @trace
source: add-zh-tw-i18n-overlay
updated: 2026-11-15
code:
  - pnpm-workspace.yaml
  - .agents/skills/spectra-commit/SKILL.md
  - docs/adr/0001-compile-time-translation-overlay.md
  - docs/adr/README.md
  - apps/mobile/src/App.tsx
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - scripts/i18n-overlay.ts
  - .agents/skills/spectra-analyze/SKILL.md
  - .agents/skills/spectra-archive/SKILL.md
  - apps/mobile/app.config.ts
  - .agents/skills/spectra-propose/SKILL.md
  - .agents/skills/spectra-verify/SKILL.md
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
  - .agents/skills/spectra-drift/SKILL.md
  - apps/web/vite.config.ts
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - .agents/skills/spectra-audit/SKILL.md
  - .agents/skills/spectra-debug/SKILL.md
  - .agents/skills/spectra-apply/SKILL.md
  - apps/web/vite/i18nOverlay.ts
  - .agents/skills/spectra-review/SKILL.md
  - apps/web/src/i18n/runtime.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/metro.config.js
  - vite.config.ts
  - AGENTS.md
  - .agents/skills/spectra-ingest/SKILL.md
  - .agents/skills/spectra-discuss/SKILL.md
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - apps/web/src/i18n/runtime.test.ts
-->

---

### Requirement: Placeholder substitution

The placeholder-aware lookup SHALL replace each `{n}` in the translated message with value `n`, SHALL allow a translation to reorder placeholders or omit any of them, and SHALL leave the message unchanged when it contains no placeholders. When a value is a React element, the result SHALL render that element in the placeholder's position.

#### Scenario: Reordered and omitted placeholders

- **WHEN** the dictionary maps `Delete {0} file{1}` to `刪除 {0} 個檔案`
- **THEN** rendering with values `3` and `"s"` shows `刪除 3 個檔案`

<!-- @trace
source: add-zh-tw-i18n-overlay
updated: 2026-11-15
code:
  - pnpm-workspace.yaml
  - .agents/skills/spectra-commit/SKILL.md
  - docs/adr/0001-compile-time-translation-overlay.md
  - docs/adr/README.md
  - apps/mobile/src/App.tsx
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - scripts/i18n-overlay.ts
  - .agents/skills/spectra-analyze/SKILL.md
  - .agents/skills/spectra-archive/SKILL.md
  - apps/mobile/app.config.ts
  - .agents/skills/spectra-propose/SKILL.md
  - .agents/skills/spectra-verify/SKILL.md
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
  - .agents/skills/spectra-drift/SKILL.md
  - apps/web/vite.config.ts
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - .agents/skills/spectra-audit/SKILL.md
  - .agents/skills/spectra-debug/SKILL.md
  - .agents/skills/spectra-apply/SKILL.md
  - apps/web/vite/i18nOverlay.ts
  - .agents/skills/spectra-review/SKILL.md
  - apps/web/src/i18n/runtime.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/metro.config.js
  - vite.config.ts
  - AGENTS.md
  - .agents/skills/spectra-ingest/SKILL.md
  - .agents/skills/spectra-discuss/SKILL.md
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - apps/web/src/i18n/runtime.test.ts
-->

---

### Requirement: Locale activation in clients

On the web and desktop clients, the first render after startup SHALL already use the resolved locale's overlay dictionary. On every client, changing the language setting SHALL remount the translated UI so that every rewritten string shows the newly selected locale, including strings that were memoized before the change.

#### Scenario: Startup in Traditional Chinese

- **WHEN** the saved language is `zh-TW` and the web app starts
- **THEN** the first rendered screen shows translated sidebar and composer strings without an English frame first

#### Scenario: Switching back to English

- **WHEN** the user changes the language from `zh-TW` to English in Settings
- **THEN** every rewritten string shows its English source text

<!-- @trace
source: add-zh-tw-i18n-overlay
updated: 2026-11-15
code:
  - pnpm-workspace.yaml
  - .agents/skills/spectra-commit/SKILL.md
  - docs/adr/0001-compile-time-translation-overlay.md
  - docs/adr/README.md
  - apps/mobile/src/App.tsx
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - scripts/i18n-overlay.ts
  - .agents/skills/spectra-analyze/SKILL.md
  - .agents/skills/spectra-archive/SKILL.md
  - apps/mobile/app.config.ts
  - .agents/skills/spectra-propose/SKILL.md
  - .agents/skills/spectra-verify/SKILL.md
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
  - .agents/skills/spectra-drift/SKILL.md
  - apps/web/vite.config.ts
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - .agents/skills/spectra-audit/SKILL.md
  - .agents/skills/spectra-debug/SKILL.md
  - .agents/skills/spectra-apply/SKILL.md
  - apps/web/vite/i18nOverlay.ts
  - .agents/skills/spectra-review/SKILL.md
  - apps/web/src/i18n/runtime.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/metro.config.js
  - vite.config.ts
  - AGENTS.md
  - .agents/skills/spectra-ingest/SKILL.md
  - .agents/skills/spectra-discuss/SKILL.md
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - apps/web/src/i18n/runtime.test.ts
-->

---

### Requirement: Dictionary maintenance command

The repository SHALL provide a command that scans `apps/web/src` and `apps/mobile/src` with the same transform rules and reports, as JSON, (a) message keys absent from a given locale's dictionary, each with the source files that contain it, and (b) dictionary keys that no longer occur in the source. The command SHALL exit with status 0 when it produces a report, SHALL exit with a non-zero status on invalid arguments, and SHALL NOT write to the dictionary.

#### Scenario: Reporting missing keys after an upstream sync

- **WHEN** upstream adds `<span>Export logs</span>` and the maintainer runs the missing-keys command for `zh-TW`
- **THEN** the output lists `Export logs` with the source file that contains it

<!-- @trace
source: add-zh-tw-i18n-overlay
updated: 2026-11-15
code:
  - pnpm-workspace.yaml
  - .agents/skills/spectra-commit/SKILL.md
  - docs/adr/0001-compile-time-translation-overlay.md
  - docs/adr/README.md
  - apps/mobile/src/App.tsx
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - scripts/i18n-overlay.ts
  - .agents/skills/spectra-analyze/SKILL.md
  - .agents/skills/spectra-archive/SKILL.md
  - apps/mobile/app.config.ts
  - .agents/skills/spectra-propose/SKILL.md
  - .agents/skills/spectra-verify/SKILL.md
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
  - .agents/skills/spectra-drift/SKILL.md
  - apps/web/vite.config.ts
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - .agents/skills/spectra-audit/SKILL.md
  - .agents/skills/spectra-debug/SKILL.md
  - .agents/skills/spectra-apply/SKILL.md
  - apps/web/vite/i18nOverlay.ts
  - .agents/skills/spectra-review/SKILL.md
  - apps/web/src/i18n/runtime.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/metro.config.js
  - vite.config.ts
  - AGENTS.md
  - .agents/skills/spectra-ingest/SKILL.md
  - .agents/skills/spectra-discuss/SKILL.md
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - apps/web/src/i18n/runtime.test.ts
-->

---

### Requirement: Complete zh-TW dictionary

The `zh-TW` overlay dictionary SHALL contain an entry for every message key the maintenance command finds in the client sources at the time a change that syncs upstream ships, and SHALL NOT contain any key that the `stale` command reports for `zh-TW`. Because the transform leaves gt-translated strings to gt, these keys are the strings upstream has not routed through gt. Strings intentionally kept in English (product, provider, and command names) SHALL be entries that map to themselves, so that the missing-keys report for `zh-TW` is empty.

#### Scenario: No missing keys at ship time

- **WHEN** the missing-keys command runs for `zh-TW` on the shipped commit
- **THEN** it reports zero missing keys

#### Scenario: No stale keys at ship time

- **WHEN** `node scripts/i18n-overlay.ts stale --locale zh-TW` runs on the shipped commit
- **THEN** it reports zero stale keys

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

### Requirement: Conditional string branches in display positions

Wherever another overlay rule rewrites a string literal or template literal, the transform SHALL also accept a conditional expression or a logical expression (`&&`, `||`, `??`) in that position, and SHALL rewrite each of its branches that is a string literal or template literal containing a Latin letter. The branches of a conditional expression are its consequent and alternate; the branch of a logical expression is its right operand. The transform SHALL descend through parentheses and through nested conditional and logical branches. It SHALL NOT rewrite the test of a conditional expression nor the left operand of a logical expression. A JSX child expression container whose expression is a conditional or logical expression SHALL be treated as such a position; when that container is part of a mixed text run, it SHALL remain a placeholder value of the run's message and its branches SHALL be rewritten inside that value.

#### Scenario: Attribute with a ternary

- **WHEN** a JSX element has `title={busy ? "Saving…" : "Save"}`
- **THEN** the transformed attribute is `title={busy ? __t("Saving…") : __t("Save")}`

##### Example: branch rewrites

| Source                                                                       | Rewritten branches             | Messages                         |
| ---------------------------------------------------------------------------- | ------------------------------ | -------------------------------- |
| JSX child `{open ? "Hide details" : "Show details"}`                         | both                           | `Hide details`, `Show details`   |
| JSX child `{error && "Could not connect"}`                                   | right operand                  | `Could not connect`              |
| `placeholder={hint ?? "Search threads"}`                                     | right operand                  | `Search threads`                 |
| `aria-label` set to `a ? "Pin" : (b ? "Unpin" : "Pinned")`                   | all three strings              | `Pin`, `Unpin`, `Pinned`         |
| JSX children `Status: {ok ? "Ready" : "Failed"}`                             | both, inside placeholder `{0}` | `Status: {0}`, `Ready`, `Failed` |
| `className={active ? "font-bold" : "font-normal"}`                           | none                           | none                             |
| `data-state={open ? "Open" : "Closed"}`                                      | none                           | none                             |
| inside a function, `createThread({ title: draft ? "Draft" : "New thread" })` | none                           | none                             |

#### Scenario: Conditions are left alone

- **WHEN** a JSX child is `{mode === "Plan" ? "Planning" : "Building"}`
- **THEN** the string `"Plan"` in the test stays unchanged and only `Planning` and `Building` become lookups

<!-- @trace
source: translate-module-scope-ui-strings
updated: 2026-11-15
code:
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - scripts/i18n-overlay.ts
  - apps/mobile/metro.config.js
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/web/src/i18n/runtime.ts
  - apps/web/vite/i18nOverlay.ts
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - apps/mobile/app.config.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - pnpm-workspace.yaml
  - apps/web/vite.config.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/src/App.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
tests:
  - apps/web/src/i18n/runtime.test.ts
  - scripts/i18n-overlay.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: Module-scope file list

The repository SHALL keep a module-scope file list at `packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json` with the shape `{ "include": string[], "exclude": { [path: string]: string }, "functionReturns": { [path: string]: string[] } }`, where each path is relative to the repository root, each `exclude` value states why the file was rejected, and each `functionReturns` value lists the reviewed function names of that file. The `functionReturns` key is optional; a list file without it SHALL be read as having an empty `functionReturns` map. The transform SHALL accept an option `moduleScopeFiles` (a list of repository-relative paths) and SHALL apply the module-scope rules only to a file whose `/`-separated filename equals a listed path or ends with `/` followed by a listed path. The web and mobile build integrations and the dictionary maintenance command SHALL pass the `include` list as `moduleScopeFiles` and the `functionReturns` map as the transform option `functionReturns`. When the list file cannot be read or does not have this shape, including a `functionReturns` value that is not an object whose values are arrays of strings, the build integrations SHALL treat the list as empty (no included files and no reviewed functions) and SHALL keep applying every other rule.

#### Scenario: Unlisted file keeps module-scope strings in English

- **WHEN** `apps/web/src/components/settings/customModelEditor.logic.ts` is in `exclude` and contains the module-scope object `{ id: "low", label: "Low" }`
- **THEN** the transformed file keeps `label: "Low"` unchanged

##### Example: path matching

| `include` entry                       | Filename passed to the transform                 | Module-scope rules apply |
| ------------------------------------- | ------------------------------------------------ | ------------------------ |
| `apps/web/src/composerPlaceholder.ts` | `D:/repo/apps/web/src/composerPlaceholder.ts`    | yes                      |
| `apps/web/src/composerPlaceholder.ts` | `apps/web/src/composerPlaceholder.ts`            | yes                      |
| `apps/web/src/composerPlaceholder.ts` | `D:\repo\apps\web\src\composerPlaceholder.ts`    | yes                      |
| `apps/web/src/composerPlaceholder.ts` | `D:/repo/apps/web/src/oldcomposerPlaceholder.ts` | no                       |
| none                                  | any                                              | no                       |

#### Scenario: List file shapes

- **WHEN** the list file is parsed
- **THEN** the result follows the table below

##### Example: parsing the list file

| List file content                                                               | Parsed result                                              |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `{ "include": ["a.ts"], "exclude": {} }`                                        | `include` is `["a.ts"]`, `functionReturns` is an empty map |
| `{ "include": [], "exclude": {}, "functionReturns": { "a.ts": ["label"] } }`    | `functionReturns` maps `a.ts` to `["label"]`               |
| `{ "include": [], "exclude": {}, "functionReturns": ["a.ts"] }`                 | not a valid list                                           |
| `{ "include": [], "exclude": {}, "functionReturns": null }`                     | not a valid list                                           |
| `{ "include": [], "exclude": {}, "functionReturns": { "a.ts": "label" } }`      | not a valid list                                           |
| `{ "include": [], "exclude": {}, "functionReturns": { "a.ts": ["label", 3] } }` | not a valid list                                           |

<!-- @trace
source: translate-function-return-labels
updated: 2026-11-20
code:
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - scripts/i18n-overlay.ts
  - apps/mobile/i18nOverlayTransformer.js
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - apps/web/vite/i18nOverlay.ts
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: Module-scope display properties become getters

In a file selected by the module-scope file list, the transform SHALL rewrite a property of an object literal evaluated at module scope into a getter that performs the lookup on every read, when the property name is `label`, `title`, `description`, `placeholder`, `hint`, `detail`, `detailLabel`, or `accessibilityLabel`, the key is an identifier or a string literal, and the value is a string literal or template literal containing a Latin letter, or a conditional or logical expression with such branches. The transform SHALL NOT rewrite computed keys, shorthand properties, methods, spread elements, or any other property name under this rule, and SHALL NOT rewrite an object literal passed directly to a call whose callee name ends with `Command`, `Query`, `Action`, or `Result`.

#### Scenario: Settings row title follows the active locale

- **WHEN** `apps/web/src/components/settings/settingsSearch.ts` is listed and its module-scope array holds `{ id: "theme", title: "Theme", to: "/settings/appearance" }`
- **THEN** the transformed property is `get title() { return __t("Theme"); }`, and a settings row rendered after the locale switches to `zh-TW` shows the `zh-TW` translation of `Theme`

##### Example: getter rewrites in a listed file

| Module-scope source                               | Transformed property                                        | Message               |
| ------------------------------------------------- | ----------------------------------------------------------- | --------------------- |
| `{ decision: "accept", label: "Approve" }`        | `get label() { return __t("Approve"); }`                    | `Approve`             |
| `{ "aria-label": "Close" }`                       | unchanged                                                   | none                  |
| `{ title: "Theme", to: "/settings/appearance" }`  | `title` becomes a getter; `to` unchanged                    | `Theme`               |
| `{ description: isMac ? "Uses ⌘" : "Uses Ctrl" }` | getter returning `isMac ? __t("Uses ⌘") : __t("Uses Ctrl")` | `Uses ⌘`, `Uses Ctrl` |
| `{ label }` (shorthand)                           | unchanged                                                   | none                  |
| `{ [key]: "Theme" }` (computed)                   | unchanged                                                   | none                  |
| `{ name: "Dev server" }`                          | unchanged                                                   | none                  |

#### Scenario: Line count is preserved

- **WHEN** a listed file has a module-scope property whose template literal value spans two lines
- **THEN** the transformed file has the same number of lines as the original

##### Example: two-line template literal

- **GIVEN** a listed file with `export const HELP = {` on line 3, a `hint` property whose template literal value `Press Enter` + newline + `to send` starts on line 4 and ends on line 5, and `};` on line 6
- **WHEN** the file is transformed
- **THEN** `hint` becomes a getter whose lookup key is `Press Enter` + newline + `to send`, the getter spans lines 4–5, and `};` stays on line 6

<!-- @trace
source: translate-module-scope-ui-strings
updated: 2026-11-15
code:
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - scripts/i18n-overlay.ts
  - apps/mobile/metro.config.js
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/web/src/i18n/runtime.ts
  - apps/web/vite/i18nOverlay.ts
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - apps/mobile/app.config.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - pnpm-workspace.yaml
  - apps/web/vite.config.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/src/App.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
tests:
  - apps/web/src/i18n/runtime.test.ts
  - scripts/i18n-overlay.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: Module-scope string constants are rebound on locale change

In a file selected by the module-scope file list, the transform SHALL rewrite a module-scope `const` declaration (including `export const`) that has exactly one declarator, an identifier binding, and an initializer that is a string literal or template literal containing a Latin letter, or a conditional or logical expression with such branches, into a `let` declaration without an initializer followed by a call to the overlay runtime's rebinding function whose callback assigns the rewritten initializer to the binding. The transform SHALL NOT rewrite declarations with several declarators, destructuring patterns, or initializers of any other kind.

#### Scenario: Composer placeholder constant

- **WHEN** `apps/web/src/composerPlaceholder.ts` is listed and contains `export const DEFAULT_COMPOSER_PLACEHOLDER = "Ask anything. @ files, $ skills, / commands";`
- **THEN** the transformed source is `export let DEFAULT_COMPOSER_PLACEHOLDER; __tb(() => { DEFAULT_COMPOSER_PLACEHOLDER = __t("Ask anything. @ files, $ skills, / commands"); });` on the same line

##### Example: constant rewrites in a listed file

| Module-scope source                                 | Rewritten          | Message                    |
| --------------------------------------------------- | ------------------ | -------------------------- |
| `const NOTE = "Uses custom intervals.";`            | yes                | `Uses custom intervals.`   |
| `const HINT = isMac ? "Press ⌘K" : "Press Ctrl K";` | yes, both branches | `Press ⌘K`, `Press Ctrl K` |
| `const A = "One", B = "Two";`                       | no                 | none                       |
| `const LIMIT = 50;`                                 | no                 | none                       |
| `let TITLE = "Draft";`                              | no                 | none                       |
| inside a function, `const label = "Save";`          | no                 | none                       |

<!-- @trace
source: translate-module-scope-ui-strings
updated: 2026-11-15
code:
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - scripts/i18n-overlay.ts
  - apps/mobile/metro.config.js
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/web/src/i18n/runtime.ts
  - apps/web/vite/i18nOverlay.ts
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - apps/mobile/app.config.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - pnpm-workspace.yaml
  - apps/web/vite.config.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/src/App.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
tests:
  - apps/web/src/i18n/runtime.test.ts
  - scripts/i18n-overlay.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: Rebinding runtime

The overlay runtime SHALL export a function `__tb(assign)` that calls `assign` once immediately and registers it. Whenever `setOverlayLocale` or `registerOverlayDictionary` changes which dictionary is active (including changing to no dictionary for English), the runtime SHALL call every registered `assign` in registration order before returning. When a call leaves the active dictionary unchanged, the runtime SHALL NOT call them.

#### Scenario: Switching locale rebinds constants

- **WHEN** a module registered `__tb(() => { X = __t("Save changes"); })`, the `zh-TW` dictionary maps `Save changes` to `儲存變更`, and `setOverlayLocale("zh-TW")` is called
- **THEN** `X` is `儲存變更`, and after `setOverlayLocale("en")` it is `Save changes`

##### Example: when callbacks run

| Step                                                         | Active dictionary before | Active dictionary after | Callbacks run     |
| ------------------------------------------------------------ | ------------------------ | ----------------------- | ----------------- |
| `__tb(assign)`                                               | none                     | none                    | once, immediately |
| `setOverlayLocale("zh-TW")` with the dictionary registered   | none                     | zh-TW                   | yes               |
| `setOverlayLocale("zh-TW")` again                            | zh-TW                    | zh-TW                   | no                |
| `registerOverlayDictionary("ja", …)` while `zh-TW` is active | zh-TW                    | zh-TW                   | no                |
| `setOverlayLocale("en")`                                     | zh-TW                    | none                    | yes               |

<!-- @trace
source: translate-module-scope-ui-strings
updated: 2026-11-15
code:
  - packages/client-runtime/package.json
  - apps/mobile/src/i18n/I18nProvider.tsx
  - knip.jsonc
  - packages/client-runtime/src/i18nOverlay/runtime.ts
  - scripts/i18n-overlay.ts
  - apps/mobile/metro.config.js
  - apps/mobile/src/i18n/OverlayLocaleRoot.tsx
  - apps/web/src/i18n/I18nProvider.tsx
  - apps/web/src/i18n/runtime.ts
  - apps/web/vite/i18nOverlay.ts
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - apps/mobile/app.config.ts
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - pnpm-workspace.yaml
  - apps/web/vite.config.ts
  - apps/mobile/i18nOverlayTransformer.js
  - apps/mobile/src/App.tsx
  - apps/mobile/src/i18n/overlayNavigationState.ts
tests:
  - apps/web/src/i18n/runtime.test.ts
  - scripts/i18n-overlay.test.ts
  - apps/mobile/src/features/observability/tracing.test.ts
  - apps/mobile/src/i18n/overlayNavigationState.test.ts
  - packages/client-runtime/src/i18nOverlay/runtime.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: Module-scope candidate report

The dictionary maintenance command SHALL provide a `module-candidates` subcommand that scans `apps/web/src` and `apps/mobile/src` and reports, as JSON on stdout, (a) under `unlisted`, every file in which the module-scope rules would collect at least one message but which is listed in neither `include` nor `exclude`, with its count of such messages and up to five sample keys, (b) under `missingListed`, every `include`, `exclude`, or `functionReturns` path that does not exist, and (c) under `missingFunctions`, for every `functionReturns` path that exists and parses, the listed function names that the reviewed function return rule does not select in that file, as `{ file, functions }` entries sorted by `file` with `functions` in list order; a path whose listed functions are all selected SHALL NOT appear under `missingFunctions`. The `unlisted` report SHALL NOT depend on `functionReturns`: a path that appears only in `functionReturns` SHALL still be scanned for module-scope candidates, and return strings of reviewed functions SHALL NOT be counted as module-scope candidates. The subcommand SHALL exit with status 0, SHALL NOT write any file, and SHALL skip files that fail to parse. The `missing` and `stale` subcommands SHALL apply the module-scope rules to files in `include` and the reviewed function return rule to the functions in `functionReturns`.

#### Scenario: Upstream adds a new constants file

- **WHEN** upstream adds `apps/web/src/exportOptions.ts` containing the module-scope array `[{ id: "csv", label: "Export as CSV" }]` and the maintainer runs `node scripts/i18n-overlay.ts module-candidates`
- **THEN** the output lists `apps/web/src/exportOptions.ts` under `unlisted` with count 1 and sample `Export as CSV`

#### Scenario: Listed file was removed upstream

- **WHEN** `include` lists `apps/web/src/composerPlaceholder.ts` and that file no longer exists
- **THEN** the output lists `apps/web/src/composerPlaceholder.ts` under `missingListed`

#### Scenario: Reviewed file was removed upstream

- **WHEN** `functionReturns` maps `apps/web/src/labels.ts` to `["workspaceLabel"]` and that file no longer exists
- **THEN** the output lists `apps/web/src/labels.ts` under `missingListed` and has no entry for it under `missingFunctions`

#### Scenario: Upstream renames a reviewed function

- **WHEN** `functionReturns` maps `apps/web/src/components/BranchToolbar.logic.ts` to `["resolveEnvModeLabel", "resolveBranchTriggerLabel"]` and upstream renames `resolveEnvModeLabel` to `resolveWorkspaceModeLabel` in that file
- **THEN** the output lists `{ "file": "apps/web/src/components/BranchToolbar.logic.ts", "functions": ["resolveEnvModeLabel"] }` under `missingFunctions`

##### Example: when a listed name is reported

| Source of the listed name `label` in an existing file | Reported under `missingFunctions` |
| ----------------------------------------------------- | --------------------------------- |
| `export function label() { return "Save"; }`          | no                                |
| `export default function label() { return "Save"; }`  | yes                               |
| `export const label = () => "Save";`                  | yes                               |
| only `declare function label(): string;`              | yes                               |
| no declaration named `label`                          | yes                               |

#### Scenario: A file listed only in functionReturns is still scanned for module-scope candidates

- **WHEN** `functionReturns` maps `apps/web/src/labels.ts` to `["workspaceLabel"]`, that file is in neither `include` nor `exclude`, and it contains `export function workspaceLabel() { return "Current checkout"; }` and the module-scope array `[{ id: "csv", label: "Export as CSV" }]`
- **THEN** the output lists `apps/web/src/labels.ts` under `unlisted` with count 1 and sample `Export as CSV`

#### Scenario: Reviewed function strings count as present

- **WHEN** `functionReturns` maps `apps/web/src/labels.ts` to `["workspaceLabel"]`, that file's first line is `export function workspaceLabel() { return "Current checkout"; }`, and the `zh-TW` dictionary has no entry for `Current checkout`
- **THEN** `node scripts/i18n-overlay.ts missing --locale zh-TW` lists the key `Current checkout` with the occurrence `apps/web/src/labels.ts:1`

<!-- @trace
source: translate-function-return-labels
updated: 2026-11-20
code:
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - scripts/i18n-overlay.ts
  - apps/mobile/i18nOverlayTransformer.js
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - apps/web/vite/i18nOverlay.ts
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: Reviewed function return strings are rewritten

The transform SHALL accept an option `functionReturns`, a map from a repository-relative path to a list of function names. In a file whose `/`-separated filename equals a map key or ends with `/` followed by a map key, this rule SHALL select each function declaration that has a body, is located directly in the module body or directly under a named `export`, and whose name is in that key's list; when several map keys match the same file, the names of all of them SHALL apply. For each selected function the transform SHALL rewrite the argument of every `return` statement that belongs to that function, when the argument is a string literal or template literal containing a Latin letter, or a conditional or logical expression with such branches; parentheses around the argument or around a branch SHALL be descended through. A `return` statement belongs to the function when no other function (function declaration, function expression, arrow function, or method) encloses it inside that function; a `return` inside a nested block such as `if`, `switch`, `try`, or a loop still belongs to the function.

This rule SHALL NOT select an `export default` function declaration, a function bound to a variable, an overload signature or `declare function` without a body, nor a function declared inside another function. Under this rule the transform SHALL NOT rewrite a return argument of any other kind, including a string wrapped in a TypeScript `as` or `satisfies` expression and a template literal that has embedded expressions and whose text contains a literal `{` or `}` anywhere. Every other overlay rule SHALL keep applying inside and outside selected functions exactly as it does without this rule. When the option is absent or is an empty map, the transform output SHALL be identical to the output without this rule.

#### Scenario: Workspace label follows the active locale

- **WHEN** `functionReturns` maps `apps/web/src/components/BranchToolbar.logic.ts` to `["resolveEnvModeLabel"]` and that file contains `export function resolveEnvModeLabel(mode) { return mode === "worktree" ? "New worktree" : "Current checkout"; }`
- **THEN** the transformed statement is `return mode === "worktree" ? __t("New worktree") : __t("Current checkout");`, the string `"worktree"` in the test stays unchanged, and the collected messages are `New worktree` and `Current checkout`

##### Example: return rewrites in a selected function

| Source inside the selected function                              | Transformed                                              | Messages                  |
| ---------------------------------------------------------------- | -------------------------------------------------------- | ------------------------- |
| `return "Select ref";`                                           | `return __t("Select ref");`                              | `Select ref`              |
| `return` a template literal `Previous worktree (${seed.branch})` | `return __ts("Previous worktree ({0})", [seed.branch]);` | `Previous worktree ({0})` |
| `return path.split("/").findLast(Boolean) ?? "Worktree";`        | right operand becomes `__t("Worktree")`                  | `Worktree`                |
| `if (!branch) { return "Choose branch"; }`                       | `return __t("Choose branch");` inside the block          | `Choose branch`           |
| `return ("Select ref");`                                         | `return (__t("Select ref"));`                            | `Select ref`              |
| `return "New worktree" as const;`                                | unchanged                                                | none                      |
| `return` a template literal `Use {braces} ${name}`               | unchanged                                                | none                      |
| `return activeBranch;`                                           | unchanged                                                | none                      |
| `const pick = () => { return "Inner"; }; return pick();`         | unchanged                                                | none                      |
| `const label = "Draft"; return label;`                           | unchanged                                                | none                      |

#### Scenario: Unlisted function in the same file keeps its identifiers

- **WHEN** `functionReturns` maps `apps/web/src/components/BranchToolbar.logic.ts` to `["resolveEnvModeLabel"]` and that file also contains `export function resolveEffectiveEnvMode(input) { return input.draft === "worktree" ? "worktree" : "local"; }`
- **THEN** the return statement of `resolveEffectiveEnvMode` stays unchanged

##### Example: which functions are selected

| `functionReturns` entry              | Source                                                                        | Selected |
| ------------------------------------ | ----------------------------------------------------------------------------- | -------- |
| `{ "apps/web/src/a.ts": ["label"] }` | `apps/web/src/a.ts` with `function label() { return "Save"; }`                | yes      |
| `{ "apps/web/src/a.ts": ["label"] }` | `apps/web/src/a.ts` with `export function label() { return "Save"; }`         | yes      |
| `{ "apps/web/src/a.ts": ["label"] }` | `D:\repo\apps\web\src\a.ts` with `function label() { return "Save"; }`        | yes      |
| `{ "apps/web/src/a.ts": ["label"] }` | `apps/web/src/b.ts` with `function label() { return "Save"; }`                | no       |
| `{ "apps/web/src/a.ts": ["label"] }` | `apps/web/src/a.ts` with `function other() { return "Save"; }`                | no       |
| `{ "apps/web/src/a.ts": ["label"] }` | `apps/web/src/a.ts` with `export const label = () => "Save";`                 | no       |
| `{ "apps/web/src/a.ts": ["label"] }` | `apps/web/src/a.ts` with `export default function label() { return "Save"; }` | no       |
| `{ "apps/web/src/a.ts": ["label"] }` | `apps/web/src/a.ts` with only `declare function label(): string;`             | no       |
| `{ "apps/web/src/a.ts": ["label"] }` | a function `label` declared inside another function                           | no       |
| option absent                        | any                                                                           | no       |

#### Scenario: Other rules still apply inside a selected function

- **WHEN** a selected function contains `return [{ id: "pin", label: "Pin thread" }];`
- **THEN** this rule leaves the return argument alone and the menu item label rule still rewrites `label` into a lookup of `Pin thread`

#### Scenario: Line count is preserved

- **WHEN** a selected function returns a template literal whose text `Previous worktree` + newline + `(${branch})` spans two lines
- **THEN** the transformed file has the same number of lines as the original and the statement after that function stays on its original line

<!-- @trace
source: translate-function-return-labels
updated: 2026-11-20
code:
  - packages/client-runtime/src/i18nOverlay/transform.ts
  - scripts/i18n-overlay.ts
  - apps/mobile/i18nOverlayTransformer.js
  - packages/client-runtime/src/i18nOverlay/dictionaries/zh-TW.json
  - packages/client-runtime/src/i18nOverlay/moduleScopeFiles.json
  - apps/web/vite/i18nOverlay.ts
tests:
  - scripts/i18n-overlay.test.ts
  - packages/client-runtime/src/i18nOverlay/transform.test.ts
-->

---

### Requirement: gt-translated strings are left to gt

The transform SHALL NOT rewrite a string that upstream already routes through gt: text and attributes inside a gt-react `T` element, the arguments of calls to `msg`, and the arguments of calls to a function obtained from `useGT()` or `useMessages()`. A JSX attribute or object property whose value is such a call SHALL stay unchanged, and a conditional or logical expression SHALL have only its string-literal branches rewritten, leaving call branches unchanged.

#### Scenario: Upstream gt patterns pass through unchanged

- **WHEN** a client source file contains `const gt = useGT();` and renders `<button title={gt("Close panel")}>{gt("Close")}</button>`
- **THEN** the transformed file has no `__t` or `__ts` call for `Close panel` or `Close`, and the transform collects no message from that element

##### Example: gt patterns

| Source                                                             | Rewritten                | Messages collected |
| ------------------------------------------------------------------ | ------------------------ | ------------------ |
| `<T>Language</T>`                                                  | no                       | none               |
| `<T>Delete <Var>{name}</Var> forever</T>`                          | no                       | none               |
| `const label = msg("Side chat");` at module scope in a listed file | no                       | none               |
| inside a function, `[{ id: "pin", label: msg("Pin thread") }]`     | no                       | none               |
| `toastManager.add({ title: m(msg("Path copied")) })`               | no                       | none               |
| `placeholder={gt("Search threads")}`                               | no                       | none               |
| `title={busy ? gt("Saving…") : "Save"}`                            | only the `"Save"` branch | `Save`             |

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
