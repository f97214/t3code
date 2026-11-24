## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Complete zh-TW dictionary

The `zh-TW` overlay dictionary SHALL contain an entry for every message key the maintenance command finds in the client sources at the time a change that syncs upstream ships, and SHALL NOT contain any key that the `stale` command reports for `zh-TW`. Because the transform leaves gt-translated strings to gt, these keys are the strings upstream has not routed through gt. Strings intentionally kept in English (product, provider, and command names) SHALL be entries that map to themselves, so that the missing-keys report for `zh-TW` is empty.

#### Scenario: No missing keys at ship time

- **WHEN** the missing-keys command runs for `zh-TW` on the shipped commit
- **THEN** it reports zero missing keys

#### Scenario: No stale keys at ship time

- **WHEN** `node scripts/i18n-overlay.ts stale --locale zh-TW` runs on the shipped commit
- **THEN** it reports zero stale keys
