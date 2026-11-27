## Why

在 T3 Code 裡，agent 用 `delegate_task` 派出的子 thread 不會出現在 sidebar，只能進父 thread 的 **Agents** 面板查看。用一個 thread 盤點工作、再派出多條平行線處理時，使用者在 sidebar 看不到每條平行線的狀態，也無法直接切過去。Claude Code desktop 會把子 session 縮排掛在父 session 底下；這個 fork 要提供相同的兩層顯示。

## What Changes

- web 與 desktop 的 sidebar：在父 thread 列底下列出它用 `delegate_task` 派出的子 thread，包含從 linked environment 委派過來、且父 thread 有列在 sidebar 上的任務（這類任務目前在 sidebar 沒有自己的列，改為顯示在父 thread 底下）。
- 子 thread 依一條保留規則顯示：進行中的一律列出；父 thread 未 settle 時，另列出最近更新的至多 20 個已做完的子 thread；父 thread settle 後只列進行中的。
- 本 change 只改 client。server 目前會在同步 thread 清單時剔除閒置的 subagent，所以 client 重新整理後手上沒有做完的子 thread；在後續讓 server 保留它們的 change 落地前，做完的子 thread 只在 client 本來就收到時顯示（例如同一個 session 內看著它做完，或打開父 thread 時）。
- 子 thread 清單預設展開，可手動收合；收合狀態只記在這台裝置。收合時顯示子 thread 數量。
- 子列跟著父列待在同一區（pinned、active、working、snoozed、settled），不能單獨拖曳、釘選、settle 或 snooze。
- 點子列時依 **Settings → Chat → Open subagents and side chats in** 的設定開啟：設為側邊面板時切到父 thread 並在右側面板開子 thread；設為主畫面時直接開子 thread。按住修飾鍵或中鍵點擊開在另一處，右鍵選單提供可用的選項，行為與對話中的子任務卡片一致。
- 子 thread 再派出的子 thread 一律攤平，顯示在沿父鏈往上第一個有列在 sidebar 上的祖先 thread 底下，sidebar 最多兩層。
- provider 自己開的原生 subagent（例如 Claude 的 Explore agent）不進 sidebar，維持只在 **Agents** 面板顯示。
- mobile：Home 的 thread 列表與 iPad 的 sidebar 以相同規則在父 thread 底下列出子 thread，預設展開、可收合。點子列時，在有 inspector 的 iPad 版面切到父 thread 並在 inspector 開子 thread，其他版面全螢幕開子 thread。
- 新增的介面文字補上 zh-TW 翻譯，並更新使用者文件 `docs/user/thread-sidebar.md`。

## Capabilities

### New Capabilities

- `sidebar-delegated-children`: web、desktop 與 mobile 的 thread 列表把 `delegate_task` 派出的子 thread 顯示在父 thread 底下，包含哪些子 thread 會列出（含保留規則）、排序、展開與收合、所在區段，以及點擊後開在哪裡。

### Modified Capabilities

（無）

## Impact

- client 共用邏輯：新增 packages/client-runtime/src/state/sidebarChildThreads.ts 與其測試，並在 packages/client-runtime/package.json 新增 subpath export。
- web 與 desktop：新增 apps/web/src/state/sidebarChildThreads.ts、apps/web/src/components/sidebar/SidebarChildThreadList.tsx 及其 logic 與測試（原本的 render 情境檔已隨上游刪除 renders 測試專案而移除，見 design 與 task 2.5）；apps/web/src/components/sidebar/SidebarThreadRow.tsx 的兩種列版型各插入一處子 thread 清單。apps/web/src/components/Sidebar.tsx 預計不需修改。若 apps/web/test/fakeEnvironment.ts 還不能建立帶 subagent lineage 的 thread，需擴充它。
- mobile：apps/mobile/src/state/threads.ts（匯出既有 steady thread shell atoms）、apps/mobile/src/features/home/HomeRouteScreen.tsx 與 apps/mobile/src/features/layout/workspace/WorkspaceThreadSidebar.tsx（把「以路由參數開 thread」傳給列表，讓子列能帶 `inspector` 參數）、apps/mobile/src/features/threads/threadListV2.ts、apps/mobile/src/features/threads/useThreadListV2.ts、apps/mobile/src/features/threads/ThreadNavigationSidebar.tsx、apps/mobile/src/features/home/HomeScreen.tsx、apps/mobile/src/persistence/mobile-preferences.ts，以及新增的子列元件、分組 atom、收合狀態 hook 與測試檔。
- 翻譯：apps/web/src/i18n/translations 與 apps/mobile/src/i18n/translations 的 catalog。
- 文件：docs/user/thread-sidebar.md。
- 不修改 apps/server 與 packages/contracts，不增加 WebSocket 傳輸量：子 thread 的 shell 若在 client 手上，本來就已同步，只是 sidebar 過去把它們濾掉。
- 這是 fork 專屬功能，之後同步上游時，上述被修改的上游檔案可能產生衝突。
