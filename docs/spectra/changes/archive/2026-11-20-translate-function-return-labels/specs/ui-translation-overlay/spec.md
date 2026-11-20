## ADDED Requirements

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

## MODIFIED Requirements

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
