## Purpose

Thread lists on web, desktop, and mobile show the threads an agent started with `delegate_task` beneath the thread that delegated them, so a user can follow parallel delegated work from the sidebar the way Claude Code desktop nests child sessions under their parent.

## ADDED Requirements

### Requirement: Delegated children follow one retention rule

A single retention function SHALL decide which delegated children of one listed ancestor are retained: every live child SHALL be retained; when the ancestor is settled, no idle child SHALL be retained; when the ancestor is not settled, the idle children SHALL be ordered by update time descending, then scoped thread key descending, and only the first 20 SHALL be retained. Web and mobile SHALL both use this function, keyed by each child's scoped thread key; an ancestor is settled when its `settledOverride` is `"settled"`.

#### Scenario: Unsettled ancestor with more than 20 idle children

- **WHEN** an unsettled ancestor has 2 live children and 23 idle children
- **THEN** the function retains the 2 live children and the 20 most recently updated idle children

##### Example: retention outcomes

| Ancestor settled | Live children | Idle children | Retained                |
| ---------------- | ------------- | ------------- | ----------------------- |
| no               | 0             | 3             | all 3 idle              |
| no               | 2             | 23            | 2 live + 20 newest idle |
| yes              | 1             | 5             | 1 live                  |
| yes              | 0             | 4             | none                    |

### Requirement: Delegated child threads are grouped under their nearest listed ancestor

The client SHALL treat a thread as a delegated child when it is not archived and either (a) its lineage has `relationshipToParent` equal to `"subagent"`, a non-null `parentThreadId`, and a creation source other than `"provider"`, or (b) its `threadKey` is in the `delegatedUnderParent` set the caller passes. Side chats, workflow agent steps, and provider-native subagents SHALL NOT be delegated children. Each delegated child SHALL belong to its nearest listed ancestor: the first thread on its parent chain, following `parentThreadId` within an environment and `delegatedFrom` across environments, that thread lists draw as its own row, whether or not that row's section is currently collapsed. Descendants deeper than one level therefore flatten under that ancestor. A child whose parent chain reaches a thread missing from the client's shells, or loops, SHALL NOT be grouped. The client SHALL group under each ancestor only the children the retention rule retains. Grouped children of one parent SHALL be ordered by creation time ascending, then by thread id ascending.

#### Scenario: Delegated children appear under their parent

- **WHEN** an active listed thread P has two non-archived subagent threads created through `delegate_task`
- **THEN** grouping returns both children under P's scoped thread key, oldest first

#### Scenario: Settled parent keeps only live children

- **WHEN** a settled listed thread S has one running and one completed `delegate_task` child
- **THEN** grouping returns only the running child under S

##### Example: grouping outcomes

| Thread | Lineage / origin                                 | Creation source | Archived | Live | In `delegatedUnderParent` | Grouped under                |
| ------ | ------------------------------------------------ | --------------- | -------- | ---- | ------------------------- | ---------------------------- |
| C1     | subagent of active P                             | `mcp`           | no       | no   | no                        | P                            |
| C2     | subagent of active P                             | `provider`      | no       | yes  | no                        | none                         |
| C3     | subagent of active P                             | `mcp`           | yes      | no   | no                        | none                         |
| S1     | side chat of P                                   | `web`           | no       | no   | no                        | none                         |
| W1     | workflow step                                    | `server`        | no       | yes  | no                        | none                         |
| G1     | subagent of C1                                   | `mcp`           | no       | no   | no                        | P                            |
| R1     | listed, `delegatedFrom` P in another environment | `mcp`           | no       | no   | yes                       | P                            |
| R2     | listed, `delegatedFrom` P in another environment | `mcp`           | no       | no   | no                        | none (stays a top-level row) |
| D1     | subagent of settled S                            | `mcp`           | no       | no   | no                        | none                         |
| D2     | subagent of settled S                            | `mcp`           | no       | yes  | no                        | S                            |
| O1     | subagent of a thread missing from the shells     | `mcp`           | no       | yes  | no                        | none                         |

##### Example: child order

- **GIVEN** grouped children of P: A created 10:02, B created 10:01, C created 10:02 with an id lower than A's
- **WHEN** grouping runs
- **THEN** P's children are ordered B, C, A

### Requirement: Web and desktop sidebar rows show their delegated children

The web and desktop sidebar SHALL render, inside every listed thread row that has grouped children, a toggle row followed by the child rows when expanded. This SHALL apply in the pinned, active, working, snoozed, and settled sections and inside project folders. The toggle row SHALL show the number of grouped children and whether the group is expanded. Each child row SHALL show the child's live status with the same status indicator as other sidebar rows, and its display title. Groups SHALL be expanded unless the user collapsed that parent on this device. A row with no grouped children SHALL render no toggle row. Sidebar search result rows SHALL NOT render child groups.

#### Scenario: Parent with children in the active section

- **WHEN** an active thread has three grouped children and has never been collapsed on this device
- **THEN** its row shows a toggle row reporting three children and the three child rows beneath it

#### Scenario: Child status updates live

- **WHEN** a child thread's run finishes while its unsettled parent row is visible
- **THEN** the child row stays and its status indicator changes from the working indicator to the one other sidebar rows show for a finished run

### Requirement: Collapse state persists per device

Collapsing a parent's child group SHALL persist on the current device and survive a page reload or app restart; expanding it SHALL return the parent to the default expanded state. Web SHALL store the collapsed parent keys under the local storage key `t3code:sidebar:collapsed-child-parents`; mobile SHALL store them in the optional mobile preference `threadListCollapsedChildParentKeys`. The stored list SHALL hold at most 200 parent keys, most recently collapsed first, dropping the oldest key when a 201st is added. Unreadable or malformed stored state SHALL be treated as an empty list.

#### Scenario: Collapse survives reload

- **WHEN** the user collapses a parent's group and reloads the web app
- **THEN** that parent's group is still collapsed and other parents remain expanded

##### Example: collapsed-key list updates

| Stored keys (before) | Parent key | Action   | Stored keys (after) |
| -------------------- | ---------- | -------- | ------------------- |
| `[]`                 | `a`        | collapse | `[a]`               |
| `[a, b]`             | `b`        | collapse | `[b, a]`            |
| `[a, b]`             | `a`        | expand   | `[b]`               |
| `[a]`                | `b`        | expand   | `[a]`               |
| `[k1 … k200]`        | `n`        | collapse | `[n, k1 … k199]`    |
| malformed            | `a`        | collapse | `[a]`               |

### Requirement: Child rows have no independent arrangement

Child rows SHALL move with their parent row whenever the parent changes section or position, including while the parent is being dragged. Pressing the pointer on a child row or the toggle row SHALL NOT start a drag of the parent. A file dropped on the child group SHALL attach to the parent thread, the same as a file dropped on the parent row. Child rows SHALL NOT offer pin, settle, snooze, archive, or rename actions.

#### Scenario: Dragging the parent carries its children

- **WHEN** the user drags an expanded parent row to a new position in the active section
- **THEN** its child rows stay beneath it during the drag and after the drop

#### Scenario: Pressing a child row does not drag the parent

- **WHEN** the user presses on a child row and moves the pointer past the drag activation distance
- **THEN** no drag starts and the parent stays in place

### Requirement: Opening a child row follows the side thread open setting

On web and desktop, activating a child row SHALL resolve its destination with the same rule as other side threads, using the `sideThreadOpenTarget` setting, the activation intent, and whether the parent's right panel can show the child, which holds only when the child is in the same environment as the parent. When the destination is the panel, the client SHALL open the child as a tab in the parent thread's right panel and, if the thread the sidebar currently shows is not the parent, navigate to the parent thread. When the destination is the main view, the client SHALL navigate to the child thread. The child row context menu SHALL offer "Open in side panel" when the panel is available and "Open in main view".

#### Scenario: Plain click with the panel preference

- **WHEN** the setting is side panel and the user clicks a same-environment child row while another thread is shown
- **THEN** the app navigates to the parent thread and shows the child as a tab in the parent's right panel

##### Example: navigation after the panel opens

| Destination | Thread the sidebar shows                 | Extra navigation                      |
| ----------- | ---------------------------------------- | ------------------------------------- |
| panel       | another thread                           | navigate to the parent                |
| panel       | the parent                               | none                                  |
| panel       | the parent, under an open Settings modal | none                                  |
| main view   | any                                      | none (already navigated to the child) |

### Requirement: Sidebar keyboard navigation reaches child rows

The toggle row SHALL be a sidebar navigation row that exposes its expanded state through `aria-expanded` and names the parent row as its navigation parent; child rows SHALL be navigation rows that name the toggle row as their navigation parent. With focus on a collapsed toggle row, ArrowRight SHALL expand the group; with focus on an expanded toggle row, ArrowLeft SHALL collapse it. ArrowLeft on a child row SHALL move focus to its toggle row. Enter and Space on a focused child row SHALL open it as a primary activation. When the thread the sidebar shows is a child in an expanded group, that child row SHALL show the active style without `aria-current`, and the parent row SHALL keep its existing highlight and `aria-current="page"` as the listed ancestor of that thread.

#### Scenario: Arrow keys expand and enter the group

- **WHEN** focus is on a collapsed toggle row and the user presses ArrowRight, then ArrowDown
- **THEN** the group expands and focus moves to the first child row

#### Scenario: Open child is shown as active

- **WHEN** the thread the sidebar shows is a child in an expanded group
- **THEN** that child row has the active style, only the parent row has `aria-current="page"`

### Requirement: Mobile thread lists show delegated children

The mobile home thread list and the iPad sidebar thread list SHALL insert, after each listed parent item with grouped children, a toggle item and, when expanded, one item per child, using the same grouping, retention, ordering, and collapse rules as web, including tasks delegated from another environment. Toggle and child items SHALL follow a parent item in whichever section lists it, and the list dividers SHALL separate a parent's last child item from the next parent item the same way they separate adjacent parent items. While a search query is active, or before mobile preferences have loaded, mobile SHALL NOT insert toggle or child items. Child items SHALL NOT offer swipe actions, a long-press menu, or move actions. Tapping a child item SHALL, when the child is in the parent's environment and the iOS thread inspector is available (the rule `useOpenThreadInspector` applies), navigate to the parent thread with the child open in the inspector, and otherwise, including on Android, iPhone, and for a child in another environment, navigate to the child thread full screen.

#### Scenario: Child items follow their parent

- **WHEN** the mobile list shows an active parent with two children and no search query
- **THEN** the list items are the parent, a toggle item reporting two children, and the two child items, in that order

#### Scenario: Search hides child items

- **WHEN** the user types a search query on the mobile thread list
- **THEN** the list contains no toggle or child items

#### Scenario: Tapping a child on a phone

- **WHEN** the user taps a child item on an iPhone layout
- **THEN** the app opens the child thread full screen

### Requirement: New sidebar copy is translated to Traditional Chinese

Every new user-facing string introduced for child groups, including the toggle row text and its accessible labels, SHALL be marked for translation with the gt APIs and SHALL have a `zh-TW` translation in the web and mobile catalogs.

#### Scenario: Toggle row in Traditional Chinese

- **WHEN** the UI language is `zh-TW` and a parent has three children
- **THEN** the toggle row reads `3 個子任務` instead of the English `3 delegated tasks`
