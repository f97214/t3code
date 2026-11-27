## Context

`delegate_task` 派出的子 thread 在資料上已經記錄父子關係：子 thread 的 `lineage.parentThreadId` 指向父 thread，`lineage.relationshipToParent` 為 `"subagent"`，`creationSource` 不是 `"provider"`（`"provider"` 是 provider 原生 subagent，判斷式見 contracts 的 `isProviderNativeSubagentThread`）。從 linked environment 委派過來的任務則是另一個環境裡的列表 thread，以 `delegatedFrom` 指向父 thread，並登記在 client 的 `delegatedUnderParent` 集合。

現況與限制：

- **client 手上未必有做完的子 thread。** 現行 server 對所有 client 宣告 `shellThreadFamilies: true`，client 因此以 `omitIdleSubagents` 訂閱 shell；server 的 `omitIdleSubagentShellsWith` 只送進行中、本身有 subagent 子代、或有跨環境委派任務的 subagent。增量更新依事件送出、不會主動移除 shell（依審查時讀 `ws.ts` 的結論，未實測），所以同一個 session 內看著做完的子 thread 會留在 client；重新整理後就沒有了。打開父 thread 時，client 的 thread family 讀取（`createThreadFamilyAtoms`）會把整個 family 的閒置子 thread 併進 snapshot。本 change 不改 server（見 Non-Goals）。
- **client 的 `EnvironmentThreadShell` 沒有 `creationSource`，也沒有判斷「進行中」所需的全部欄位。** 原始的 `OrchestrationV2ThreadShell` 都有，可經 thread shell atoms 的 `environmentThreadsAtom(environmentId)` 讀到。
- **web sidebar** 的 thread 列放在 dnd-kit 的 `SortableContext` 裡，拖曳 listener 與 transform 掛在每列的 `<li>` 上，檔案拖放 handler 也掛在 `<li>` 上；鍵盤導覽由 `attachSidebarTree` 依 `data-sidebar-row`、`data-sidebar-parent` 與 `aria-expanded` 處理，Enter 與 Space 交給列自己處理。sidebar 以 `useShownThreadRouteTarget().shownTarget` 決定目前顯示的 thread（Settings 等 modal 開著時是 modal 底下的 thread）。
- **mobile 列表的輸入不含子 thread。** Home 與 iPad sidebar 的 thread 清單來自 `steadyNavigationThreadShellsAtom`，它已用 `isShownUnderParent` 濾掉 subagent 與父列有列出的跨環境委派任務；Home 以 `useAtomValueWhileVisible` 讀它，Thread 蓋住 Home 時不重建列表。列表元件只拿到 `onSelectThread(thread)`；組路由參數的是上層的 `HomeRouteScreen`（`selectThreadRoute`，含清除搜尋）與 `WorkspaceThreadSidebar`，兩者都只傳 `{ environmentId, threadId }`。分隔線由 `buildThreadListV2ListItems` 最後依下一個項目的類型計算。
- `apps/web/src/components/Sidebar.tsx`（3,816 行）在最近 60 天有 132 個 commit（絕大多數來自上游）修改過（2026-11-25 以 `git log --since="60 days ago"` 實測）；fork 的改動越少，同步上游時越不容易衝突。

本文用語：

- **列表 thread**：thread 清單會為它畫一列的 thread，也就是未封存，且 `isShownUnderParent` 為 false。父列是否因區段收合（Working 區、settled 區的分頁、收合的專案資料夾）暫時看不到，不影響分組：子清單畫在父列裡，父列畫在哪裡就跟到哪裡。
- **列表祖先**：沿父鏈往上遇到的第一個列表 thread。同環境走 `lineage.parentThreadId`；跨環境委派任務走 `delegatedFrom`。
- **delegated 子 thread**：未封存，且符合其一：(a) `lineage.relationshipToParent === "subagent"`、`parentThreadId` 不為 null、`creationSource` 不是 `"provider"`；(b) 它的 `threadKey` 在 `delegatedUnderParent` 裡。side chat、workflow 的 agent step、provider 原生 subagent 都不是。
- **進行中**：contracts 的 `isLiveSubagentShell` 為 true（有進行中的 run、待處理的 request 或背景工作）。
- **settled**：thread 的 `settledOverride === "settled"`。
- **保留規則**：對一個列表祖先的 delegated 子 thread，進行中的一律保留；閒置的只在祖先未 settled 時保留，且只保留依（更新時間新到舊、`scopedThreadKey` 大到小）排序的前 20 個。
- **兩種 thread key**：`scopedThreadKey(ref)`（`@t3tools/client-runtime/environment`）產生 `環境 id:thread id`，是 web sidebar 列、分組結果、保留規則的 id 與收合清單使用的格式；`threadKey(ref)`（client-runtime `state/entities`）產生 `環境 id` + U+0000 + `thread id`，是 `delegatedUnderParent` 使用的格式。
- **面板可用**：與 `sideChatPane.ts` 的 `openSideThread` 判斷相同，子 thread 與面板宿主（父 thread）在同一個環境、且不是同一個 thread。

## Goals / Non-Goals

**Goals:**

- web、desktop 與 mobile 的 thread 列表在父 thread 底下顯示 delegated 子 thread，最多兩層，並依保留規則決定顯示哪些。
- 只改 client，不改 `apps/server` 與 `packages/contracts`，不增加 WebSocket 傳輸量。
- fork 的修改集中在新檔案；上游檔案只留必要的插入點。
- 每個父列只在自己的子清單或收合狀態改變時重新 render；mobile 列表不因串流更新而重建。

**Non-Goals:**

- 不修改 server 的 shell 同步規則。讓 server 保留做完的 `delegate_task` 子 thread 是後續的獨立 change：三輪對抗審查顯示它涉及「由 app 派出」的判斷依據統一（索引的 subagent 紀錄與 shell 的 `creationSource` 在既有資料上就不一致）、索引讀取與裁剪的資料流、傳輸預算（`FLEET_SHELL_BUDGET`）的調整，以及總量為「20 × 未 settle 的祖先數」的確認，需要另行設計與審查。該 change 應把本 change 的保留規則函式抽到 `packages/shared`，讓 server 與 client 共用。
- 不把 `create_threads` 或 `t3_thread_launch` 開出的頂層 thread 掛到開它的 thread 底下。
- 不顯示 provider 原生 subagent、side chat 與 workflow 的 agent step。
- 不主動向 server 補讀做完的子 thread。
- 不讓子列擁有自己的釘選、settle、snooze、封存、改名、拖曳或獨立的檔案拖放。
- 不改 sidebar 搜尋結果、command palette、thread 跳轉快捷鍵（`mod+1` 到 `mod+9`）的行為。
- 不改「打開子 thread 時反白並以 `aria-current` 標示最近一個列表祖先」的既有規則。

## Decisions

### 子 thread 清單在 client 端從原始 thread shell 推導

分組以純函式 `groupSidebarChildThreads` 實作，放在新檔 `packages/client-runtime/src/state/sidebarChildThreads.ts`，以 subpath export `@t3tools/client-runtime/state/sidebar-child-threads` 提供給 web 與 mobile。輸入是各環境的原始 `OrchestrationV2ThreadShell` 陣列與 `delegatedUnderParent`，所以能直接讀 `creationSource`、`settledOverride`、更新時間與判斷「進行中」所需的欄位；輸出是以父 thread `scopedThreadKey` 為 key、值為子 thread `ScopedThreadRef` 陣列的唯讀 Map。替代方案是在 `EnvironmentThreadShell` 加欄位，但那要改上游的 `models.ts` 與 shell 轉換。

### 保留規則以單一純函式實作

保留規則寫成同檔的純函式 `retainDelegatedChildren`，上限常數 `DELEGATED_CHILD_RETENTION_LIMIT = 20` 也在這裡，`groupSidebarChildThreads` 對每個列表祖先呼叫它。候選的 id 用 `scopedThreadKey`，因為同一個祖先底下可能同時有本環境的子 thread 與其他環境委派來的任務。20 是估計值，未實測：一般協調者 thread 同時需要回看的做完子任務遠少於此；超過時最舊的不在 sidebar，打開父 thread 的 **Agents** 面板仍看得到。在 server 尚未保留做完的子 thread 前，這條規則讓「同一 session 累積的做完子 thread」與「父 thread 剛 settle」時的畫面有上限、可預期；後續的 server change 會把它抽到 `packages/shared` 共用。

### 第三層以下攤平到最近的列表祖先

每個 delegated 子 thread 歸到它的列表祖先底下，孫代以下因此攤平在最上層的父列底下，sidebar 最多兩層。這與既有 `resolveListedAncestorThreadRef` 的語意一致。祖先不在 client 的 shell 裡（例如已封存）或父鏈循環時，該 thread 不歸入任何父列，維持目前哪裡都不顯示的狀態。

### 子列排序依建立時間

同一父列顯示的子列依 `createdAt` 由舊到新排列，相同時依 thread id 排序，讓「平行線 1、2、3」維持派出順序。保留規則的「前 20 個」依更新時間挑選，與顯示順序無關。

### 子 thread 清單渲染在父列的 li 內

web 的子 thread 清單由新元件 `SidebarChildThreadList` 渲染，放在 `SidebarThreadRow` 兩種列版型（card 與 slim／folder）的 `<li>` 裡、列本體之後。替代方案是在 `Sidebar.tsx` 的列迴圈中把子列當成 `<li>` 的兄弟節點插入，但子列不是 sortable item，拖曳父列時不會跟著移動，dnd-kit 與自訂 sorting strategy 量到的位置也不含子列。

因為拖曳 listener 掛在 `<li>` 上，子 thread 清單的容器攔下 `pointerdown` 的傳遞，避免在子列上按下時開始拖曳父列；拖曳 sensor 只有以 `onPointerDown` 啟動的 `SidebarPointerSensor`，攔下即可（`ProjectPinButton`、`DiffPanel` 已有相同做法）。檔案拖放則不攔：`<li>` 整列（含子清單）是同一個投放目標，拖到子清單上的檔案與拖到父列一樣附加到父 thread，與拖放時整列高亮的視覺一致。

### 以清單開頭的切換列控制展開與收合

每個有子列的父列底下，子 thread 清單的第一列是切換列（「▾ 3 個子任務」），點它展開或收合；收合時只顯示這一列與數量。替代方案是在父列標題旁加 chevron，但那要改 `SidebarThreadRow` 兩種版型的內部排版，且父列本身是「點擊即開啟 thread」的列，不能帶 `aria-expanded`（`attachSidebarTree` 的方向鍵會把帶 `aria-expanded` 的列當成開關點擊）。切換列與子列都用原生 `<button>`，Enter 與 Space 由瀏覽器觸發 click；切換列帶 `data-sidebar-row`、指向父列 key 的 `data-sidebar-parent` 與 `aria-expanded`，子列帶 `data-sidebar-row` 與指向切換列 row id 的 `data-sidebar-parent`。mobile 以同樣的切換列項目呈現。

### 收合狀態以已收合父 thread key 清單存在裝置上

預設展開，只記錄「使用者收合過的父 thread」。純函式 `setSidebarChildrenCollapsed` 與分組函式同檔：收合時把 key 移到最前並截到 200 筆，展開時移除該 key，key 本來就不在清單時回傳內容相同的清單。上限 200 是估計值，未實測：一般使用者同時存在、且收合過的父 thread 遠少於此，超過時捨棄最舊的項目只會讓那些父列回到預設展開。

web 以工廠函式建立收合清單的 atom，工廠接收讀寫函式；正式環境傳入 `useLocalStorage.ts` 的 `readLocalStorageValue`／`writeLocalStorageValue`（讀取或解碼失敗回傳初值、不拋例外，寫入後發出 change 事件），key 為 `t3code:sidebar:collapsed-child-parents`（沿用 sidebar 既有 `t3code:sidebar:*` 命名）；再以 `Atom.family` 依父 key 衍生出布林值，只有確定有子列的父列訂閱。測試以假的讀寫函式建立兩次 atom，證明「重新載入」後狀態仍在，並以回傳格式錯誤內容的讀取函式證明退回空清單。替代方案是在每列呼叫 `useLocalStorage`，但它每次 render 都會解析整份 JSON，任一父列切換都會讓所有訂閱的列重新 render。

mobile 在 `mobile-preferences` 新增可選欄位 `threadListCollapsedChildParentKeys`（介面、`sanitizePreferences` 的區域型別與過濾邏輯都要加，否則載入時會被丟掉），偏好設定載入完成前不插入子列項目，避免先展開再收合的版面跳動。

### 點子列沿用 side thread 的開啟規則

web：子列以 `useSideThreadTrigger` 取得中鍵、修飾鍵與右鍵選單處理；子 thread 與父 thread 不在同一個環境時傳入 `{ panel: false }`，右鍵選單就不提供「Open in side panel」。開啟時呼叫 `sideChatPane.ts` 的 `openSideThread`，`panelRef` 為父 thread，`navigate` 導航到子 thread。這個 change 只新增一條規則，寫成純函式：`openSideThread` 回傳 `"panel"`、且點擊當下的 `shownTarget` 不是父 thread 時，再導航到父 thread。跨環境子 thread 的面板不可用，`openSideThread` 自然改走主畫面。導航透過 `SidebarThreadRow` 已有的 `onThreadActivate`（即 `navigateToThread`），它在窄版畫面會關閉 sidebar，並先清掉多選再把錨點設為子 thread key；之後 shift 點擊時，`rangeSelectTo` 找不到這個錨點，會把目標加進選取並把錨點改成目標，效果接近重新開始選取，行為可接受。

mobile：`HomeRouteScreen` 與 `WorkspaceThreadSidebar` 各新增一個「以路由參數開 thread」的 callback 傳給列表（`HomeRouteScreen` 的版本沿用 `selectThreadRoute`，保留清除搜尋的行為），子列以它導航。子 thread 與父 thread 在同一個環境、且 inspector 可用（判斷與 `useOpenThreadInspector` 相同：`resolveMobileSideThreadPresentation({ inspectorAvailable: Platform.OS === "ios" && fileInspector.supported })` 的結果不是 `"full-screen"`，實務上是支援 inspector 的 iPad 版面）時，以父 thread 的 `Thread` 路由參數加上 `inspector: { type: "thread", environmentId, threadId }` 導航；其他情況（含 Android、iPhone 與跨環境子 thread）以子 thread 的 `Thread` 路由參數導航。不直接使用 `useOpenThreadInspector`：它在最近的 Thread 路由不是父 thread 時回傳 false，而從列表點擊時通常如此。iPad 上目前 detail 已是父 thread 時，以帶 `inspector` 的參數導航是否只開 inspector、不重建畫面，於整合驗證確認。

### 父列反白規則維持不變

打開子 thread 時，`Sidebar.tsx` 仍以 `resolveListedAncestorThreadRef` 反白父列，父列也保有既有的 `aria-current="page"`。子列另外以作用中的視覺樣式標出目前顯示的子 thread，但不設 `aria-current`，避免畫面上出現兩個目前頁面。「目前顯示的 thread」與 sidebar 相同，取自 `useShownThreadRouteTarget().shownTarget`，由有子列時才掛載的群組元件訂閱一次，算出每個子列的布林值後傳給以 `memo` 包裝的子列；換頁時只有群組（切換列）重新 render，子列只在自己的布林值改變時重新 render。替代方案是改成只標子列，但 `routeRowThreadKey` 也決定收合的 Working 區與專案資料夾要保留顯示哪一列，改它會牽動上游的多處邏輯。

### mobile 以扁平列表項目插入子列

mobile 新增兩種列表項目：`v2-child-toggle`（切換列，含父 key、數量與展開狀態）與 `v2-child-thread`（子列，只含父 key 與子 thread ref，不含狀態）。新的插入函式放在 fork 自有檔案，`useThreadListV2` 在 `buildThreadListV2ListItems` 之後套用；它插在每個父列項目之後（不論父列項目在 pinned、active、Working、snoozed 或 settled 哪一區），並依 `buildThreadListV2ListItems` 相同的規則重新計算受影響項目的 `showTrailingDivider`。搜尋中與偏好設定載入完成前不插入。`ThreadListV2ListItem` union、`isThreadListV2ListItem`、`threadListV2ListItemsAreEqual` 認得新類型（以 key、ref 與展開狀態比對），`HomeScreen` 與 `ThreadNavigationSidebar` 的 render 分支在同一個任務內各加兩個 case，讓型別檢查在每個任務完成時都通過。子列項目沒有 swipe 動作、長按選單或上下移動，子列的即時狀態在元件內以 mobile 的 `useThreadShell(子 thread ref)` 讀取。

mobile 的分組以 atom 計算：`apps/mobile/src/state/threads.ts` 改為匯出整組 steady thread shell atoms（`steadyNavigationThreadShellsAtom` 維持原值），新的 atom 讀其中的 `environmentThreadsAtom` 與 `delegatedUnderParentAtom` 呼叫 `groupSidebarChildThreads`，並在每個父 key 的 ref 陣列與前一次相同時沿用前一次的 Map。Home 以與列表相同的 `useAtomValueWhileVisible` 閘門讀這個 atom 再傳給 `useThreadListV2`，iPad sidebar 以 `useAtomValue` 讀，讓 items 只在子清單成員改變、且畫面可見時重算。

### 每個父列只訂閱自己的子清單

web 新增狀態檔 `apps/web/src/state/sidebarChildThreads.ts`：一個 atom 讀各啟用環境的 `environmentThreadsAtom` 與 `delegatedUnderParentAtom`，呼叫 `groupSidebarChildThreads` 算出整張表；再以 `Atom.family` 依父 key 取出單一父列的陣列，元素與前一次相同時回傳前一次的陣列。原始 shell 每次更新都會重算整張表，成本是 thread 數量的線性時間，與上游的 `childThreadInputsAtomFamily` 相同等級（估計值，未實測）；輸出陣列沿用前一次，所以父列不會因此重新 render。子列的即時狀態以 `useThreadShell(子 thread ref)` 讀取，與 `SortableThreadRow` 讀即時 shell 的方式相同。實作時發現現行程式在任何 shell 更新時都會讓 sidebar 列重新 render（上游既有的 render 情境在本機也失敗），這是既有問題，不在本 change 範圍，所以只驗證本功能沒有額外造成重繪。原本以 render 情境驗證這一點，該情境已隨上游刪除 renders 測試專案而移除，目前的驗證方式見「render 回歸驗證不恢復上游已刪除的 renders 專案」。

### render 回歸驗證不恢復上游已刪除的 renders 專案

上游 #43058（2026-11-27 合併進 fork）刪除了 `apps/web/vite.config.ts` 的 `renders` 測試專案與 `apps/web/test/renderCounter.ts`，改由 `scripts/metrics/web/client-metrics.ts` 對正式 build 量測 render。本 change 的兩個 render 情境（子 thread 狀態更新時父列不多重繪、切換 thread 時子列不重繪）因此移除，取代上一節以 render 情境驗證的做法。替代方案是在 fork 保留 renderCounter 與 renders 專案，但每次同步上游都會在 `vite.config.ts` 衝突，而且那套設施上游已不維護，所以不採用（使用者決定）。client-metrics 目前無法等價取代：seed 沒有 `delegate_task` 子 thread、沒有對應的 interaction case，且它比較前後兩份結果檔的相對差異，不做絕對斷言。在 task 2.5 完成前，這兩個 render 行為視為未驗證；現有證據只有純函式 `retainPreviousChildRefs` 的單元測試。

### 新測試放在 fork 自有的檔案

`docs/internals/15_testing.md` 要求先擴充既有測試檔。使用者已同意本 change 偏離這條慣例：新案例放 fork 自有的新檔，只在既有測試因行為改變而必須調整時才修改上游測試檔，以減少同步上游時的衝突。

## Implementation Contract

**行為：**

- web 與 desktop：每個有子列的 sidebar 父列（不論在 pinned、active、working、snoozed、settled，或依專案分組的資料夾裡）底下顯示切換列；展開時依保留規則列出子列。子列只顯示子 thread 的狀態與標題：狀態沿用 sidebar 一般列的 `resolveSidebarThreadStatus` 判斷與圖示，標題經 `formatSubagentDisplayTitle`；不顯示時間、未讀標記或 provider 圖示。sidebar 搜尋結果列（`SidebarSearchResultRow`）不顯示子清單。
- 父列所在區段的變化會連同子列一起移動；拖曳父列時子列跟著移動；在子列或切換列上按下不會開始拖曳父列；拖到子清單上的檔案附加到父 thread。
- 子列的點擊、中鍵、修飾鍵點擊、Enter、Space 與右鍵選單依「點子列沿用 side thread 的開啟規則」開啟。
- 收合後，該父列在這台裝置上維持收合，重新整理頁面或重開 app 後仍然收合；再次展開後回到預設展開。
- mobile：Home 列表與 iPad sidebar 依相同規則插入切換列與子列項目；點切換列展開或收合，點子列依 mobile 的開啟規則開啟。
- 新增的介面文字（英文原文即 gt key 的來源，括號內為 zh-TW 譯文）：切換列 `{count, plural, one {{count} delegated task} other {{count} delegated tasks}}`（`{count} 個子任務`）；切換列無障礙標籤 `Show delegated tasks`（`顯示子任務`）與 `Hide delegated tasks`（`隱藏子任務`）。子列無障礙標籤沿用 `resolveSidebarRowAccessibility` 的組法（標題加狀態標籤）。

**介面與資料形狀（皆在 `packages/client-runtime/src/state/sidebarChildThreads.ts`）：**

- `DELEGATED_CHILD_RETENTION_LIMIT = 20` 與 `retainDelegatedChildren(input: { ancestorSettled: boolean; children: ReadonlyArray<{ key: string; live: boolean; updatedAtMs: number }> }): ReadonlySet<string>`，`key` 為子 thread 的 `scopedThreadKey`。
- `groupSidebarChildThreads(input: { environments: ReadonlyArray<{ environmentId: EnvironmentId; threads: ReadonlyArray<OrchestrationV2ThreadShell> }>; delegatedUnderParent: ReadonlySet<string> }): ReadonlyMap<string, ReadonlyArray<ScopedThreadRef>>`。回傳的 key 是父 thread 的 `scopedThreadKey`；`delegatedUnderParent` 的元素沿用 `threadKey` 格式。
- `setSidebarChildrenCollapsed(keys: ReadonlyArray<string>, parentKey: string, collapsed: boolean): ReadonlyArray<string>`，元素為父 thread 的 `scopedThreadKey`。
- mobile 偏好設定新增可選欄位 `threadListCollapsedChildParentKeys?: ReadonlyArray<string>`；缺少時視為空陣列。

**失敗模式：**

- 找不到列表祖先的子 thread 不顯示，不拋錯。
- 收合狀態讀取失敗或格式錯誤時視為空清單（全部展開），不阻擋 render。
- client 手上沒有的做完子 thread 不顯示，不報錯，也不向 server 補讀。

**驗收標準：**

- client-runtime、web logic、web state、mobile 的單元測試與 web 瀏覽器測試依 tasks 列出的檔案與案例全數通過；每個任務完成時對應 app 的 `vp run typecheck` 無錯誤。render 次數的回歸驗證依 task 2.5 補強，完成前不列為已通過。
- `vp run check:changed` 通過；以 `test-t3-app` 與 `test-t3-mobile` 各做一次整合操作並檢查版面。

**範圍：**

- 範圍內：上述 web、desktop、mobile 列表行為、保留規則、收合狀態保存、zh-TW 翻譯、`docs/user/thread-sidebar.md` 更新，以及因行為改變而必須調整的既有測試與測試基礎設施（例如 `apps/web/test/fakeEnvironment.ts`）。
- 範圍外：Goals / Non-Goals 列出的所有 Non-Goals。`apps/web/src/components/Sidebar.tsx` 預計不需修改；實作時若發現必須修改，先回報再動。

## Risks / Trade-offs

- [server 未保留做完的子 thread] → 重新整理後做完的子 thread 不顯示，要等後續 server change；打開父 thread 時會因 thread family 讀取暫時出現。記錄在使用者文件。
- [子列放在 `<li>` 內，含 `content-visibility:auto` 的列尚未 render 時以固定高度估算] → 從畫面外 reveal 到某一列時，若其上方有尚未 render、且已展開子列的父列，捲動位置可能差幾列；瀏覽器 render 過後會記住實際高度。整合驗證時檢查，若明顯再另開 change 處理。
- [自訂 sorting strategy 遇到高度不一的列] → 以瀏覽器拖曳測試確認含子列的父列仍能放到目標位置。
- [打開子 thread 時父列與子列同時有作用中樣式] → 刻意接受；只有父列帶 `aria-current`，保留上游的區段與資料夾邏輯。
- [render 次數沒有自動化驗證] → 上游刪除 renders 測試專案後，父列與子列是否多出重繪只剩純函式單元測試間接保護；task 2.5 補上 atom 層級的單元測試並評估 client-metrics case，完成前視為未驗證。
- [上游同步衝突] → 上游檔案只動 `SidebarThreadRow.tsx` 兩個插入點、`packages/client-runtime/package.json` 一個 export、mobile 列表、路由 callback 與偏好設定的小幅新增；其餘放新檔。

## Migration Plan

純 client 變更，沒有資料遷移。回退時撤銷 commit 即可；`localStorage` 的收合清單與 mobile 偏好設定的可選欄位會被舊版忽略。

## Open Questions

- 免費的 `Replay (dev)` provider 能否重現 `delegate_task`？若不能，整合驗證改用最便宜的真實模型（例如 Haiku）讓父 thread 派出兩個子 thread。這只影響驗證方式，不影響設計。
