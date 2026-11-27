import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { formatSubagentDisplayTitle } from "@t3tools/client-runtime/state/subagent-display";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { ChevronRightIcon } from "lucide-react";
import { useGT } from "gt-react";
import { memo } from "react";

import type { SideThreadOpenIntent } from "@t3tools/client-runtime/side-thread";

import { useShownThreadRouteTarget } from "~/hooks/useShownThreadRouteTarget";
import { useSideThreadTrigger } from "~/hooks/useSideThreadTrigger";
import { openSideThread } from "~/lib/sideChatPane";
import { cn } from "~/lib/utils";
import { textDirection } from "~/textDirection";
import { useThreadShell } from "../../state/entities";
import {
  useSidebarChildGroupCollapsed,
  useSidebarChildThreads,
} from "../../state/sidebarChildThreads";
import { resolveSidebarRowAccessibility, resolveSidebarThreadStatus } from "../Sidebar.logic";
import { shouldNavigateToParentAfterOpen } from "./SidebarChildThreadList.logic";

const STATUS_DOT_CLASS_NAMES = {
  approval: "bg-amber-500 dark:bg-amber-300/90",
  input: "bg-indigo-500 dark:bg-indigo-300/90",
  request: "bg-guest-foreground",
  working: "bg-info-foreground",
  limited: "bg-warning-foreground",
  failed: "bg-error-foreground",
} as const;

const ROW_CLASS_NAME =
  "flex h-8 w-full cursor-pointer items-center gap-2 rounded-md bg-transparent pe-2.5 text-left text-sm text-sidebar-muted-foreground/75 outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

const SidebarChildThreadRow = memo(function SidebarChildThreadRow(props: {
  environmentId: ScopedThreadRef["environmentId"];
  threadId: ScopedThreadRef["threadId"];
  parentEnvironmentId: ScopedThreadRef["environmentId"];
  parentThreadId: ScopedThreadRef["threadId"];
  isParentShown: boolean;
  isActive: boolean;
  rowId: string;
  parentRowId: string;
  onThreadActivate: (threadRef: ScopedThreadRef) => void;
}) {
  const gt = useGT();
  const trigger = useSideThreadTrigger();
  const threadRef: ScopedThreadRef = {
    environmentId: props.environmentId,
    threadId: props.threadId,
  };
  const parentRef: ScopedThreadRef = {
    environmentId: props.parentEnvironmentId,
    threadId: props.parentThreadId,
  };
  const thread = useThreadShell(threadRef);
  if (thread === null) return null;
  const status = resolveSidebarThreadStatus(thread);
  const statusLabel =
    status === "preparing"
      ? gt("Setting up")
      : status === "working"
        ? gt("Working", { $context: "thread status" })
        : status === "waiting"
          ? gt("Waiting", { $context: "thread status" })
          : status === "approval"
            ? gt("Approval", { $context: "thread status: needs approval" })
            : status === "input"
              ? gt("Input", { $context: "thread status: needs user input" })
              : status === "request"
                ? gt("Request", { $context: "thread status: guest request" })
                : status === "limited"
                  ? gt("Limited", { $context: "thread status: usage limited" })
                  : status === "failed"
                    ? gt("Failed", { $context: "thread status" })
                    : null;
  const dotClassName =
    status === "preparing" || status === "working"
      ? STATUS_DOT_CLASS_NAMES.working
      : status === "waiting" || status === "ready"
        ? null
        : STATUS_DOT_CLASS_NAMES[status];
  const title = formatSubagentDisplayTitle(thread.title);
  const accessibility = resolveSidebarRowAccessibility({
    title,
    statusLabel,
    projectDisplayName: null,
    isActive: false,
  });
  const open = (intent: SideThreadOpenIntent) => {
    const target = openSideThread({
      threadRef,
      panelRef: parentRef,
      intent,
      navigate: props.onThreadActivate,
    });
    if (
      shouldNavigateToParentAfterOpen({
        target,
        parentKey: scopedThreadKey(parentRef),
        shownKey: props.isParentShown ? scopedThreadKey(parentRef) : null,
      })
    ) {
      props.onThreadActivate(parentRef);
    }
  };
  return (
    <li className="list-none">
      <button
        type="button"
        data-sidebar-row={props.rowId}
        data-sidebar-parent={props.parentRowId}
        aria-label={accessibility.label}
        className={cn(
          ROW_CLASS_NAME,
          "ps-9",
          props.isActive &&
            "bg-sidebar-row-active text-sidebar-foreground light:ring-1 light:ring-inset light:ring-sidebar-border/70",
        )}
        {...trigger(open, {
          panel: props.environmentId === props.parentEnvironmentId,
        })}
      >
        <span
          aria-hidden
          className={cn("size-1.5 shrink-0 rounded-full", dotClassName ?? "bg-transparent")}
        />
        <span className="min-w-0 flex-1 truncate" dir={textDirection(title)}>
          {title}
        </span>
      </button>
    </li>
  );
});

function SidebarChildThreadGroup(props: {
  parentKey: string;
  parentRef: ScopedThreadRef;
  childRefs: readonly ScopedThreadRef[];
  onThreadActivate: (threadRef: ScopedThreadRef) => void;
}) {
  const gt = useGT();
  const { shownTarget } = useShownThreadRouteTarget();
  const shownKey = shownTarget?.kind === "server" ? scopedThreadKey(shownTarget.threadRef) : null;
  const [collapsed, setCollapsed] = useSidebarChildGroupCollapsed(props.parentKey);
  const toggleRowId = `${props.parentKey}::children`;
  return (
    // Drag listeners sit on the parent's <li>; a press here must not start dragging the parent.
    <div onPointerDown={(event) => event.stopPropagation()}>
      <button
        type="button"
        data-sidebar-row={toggleRowId}
        data-sidebar-parent={props.parentKey}
        aria-expanded={!collapsed}
        aria-label={collapsed ? gt("Show delegated tasks") : gt("Hide delegated tasks")}
        className={cn(ROW_CLASS_NAME, "ps-7 text-xs")}
        onClick={() => setCollapsed(!collapsed)}
      >
        <ChevronRightIcon
          aria-hidden
          className={cn("size-3 shrink-0", !collapsed && "rotate-90")}
        />
        <span className="min-w-0 flex-1 truncate">
          {gt("{count, plural, one {{count} delegated task} other {{count} delegated tasks}}", {
            count: props.childRefs.length,
          })}
        </span>
      </button>
      {collapsed ? null : (
        <ul className="m-0 p-0">
          {props.childRefs.map((childRef) => {
            const childKey = scopedThreadKey(childRef);
            return (
              <SidebarChildThreadRow
                key={childKey}
                environmentId={childRef.environmentId}
                threadId={childRef.threadId}
                parentEnvironmentId={props.parentRef.environmentId}
                parentThreadId={props.parentRef.threadId}
                isParentShown={shownKey === props.parentKey}
                isActive={shownKey === childKey}
                rowId={`${props.parentKey}::child::${childKey}`}
                parentRowId={toggleRowId}
                onThreadActivate={props.onThreadActivate}
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** The delegated tasks of a thread row: a toggle row that opens or closes the list of children. */
export function SidebarChildThreadList(props: {
  parentKey: string;
  parentRef: ScopedThreadRef;
  onThreadActivate: (threadRef: ScopedThreadRef) => void;
}) {
  const children = useSidebarChildThreads(props.parentKey);
  if (children.length === 0) return null;
  return (
    <SidebarChildThreadGroup
      parentKey={props.parentKey}
      parentRef={props.parentRef}
      childRefs={children}
      onThreadActivate={props.onThreadActivate}
    />
  );
}
