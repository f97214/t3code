import type { ScopedThreadRef } from "@t3tools/contracts";
import { formatSubagentDisplayTitle } from "@t3tools/client-runtime/state/subagent-display";
import { useGT } from "gt-react-native";
import { memo } from "react";
import { Pressable, View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { SymbolView, type AppSymbolName } from "../../components/ui/AppSymbol";
import { cn } from "../../lib/cn";
import { useThreadShell } from "../../state/entities";
import { THREAD_LIST_V2_ROW_DIVIDERS } from "./thread-list-v2-row-appearance";
import { resolveThreadListV2RowStatus, type ThreadListV2Status } from "./threadListV2";

type Pane = "screen" | "sidebar";

const CHILD_STATUS_APPEARANCE: Record<
  ThreadListV2Status,
  { readonly icon: AppSymbolName; readonly tintClassName: string }
> = {
  approval: { icon: "exclamationmark.shield", tintClassName: "accent-warning-foreground" },
  input: { icon: "questionmark.bubble", tintClassName: "accent-adaptive-indigo-600-300" },
  request: { icon: "person.crop.circle", tintClassName: "accent-adaptive-fuchsia-600-300" },
  working: { icon: "circle.dashed", tintClassName: "accent-adaptive-sky-600-400" },
  waiting: { icon: "circle.dashed.inset.filled", tintClassName: "accent-foreground-muted" },
  failed: { icon: "exclamationmark.circle", tintClassName: "accent-danger-foreground" },
  limited: { icon: "exclamationmark.circle", tintClassName: "accent-warning-foreground" },
  ready: { icon: "checkmark.circle", tintClassName: "accent-adaptive-emerald-700-300" },
};

function ChildDivider(props: { readonly show: boolean; readonly pane: Pane }) {
  return THREAD_LIST_V2_ROW_DIVIDERS && props.show && props.pane !== "sidebar" ? (
    <View className="ml-5 h-px bg-border-subtle" />
  ) : null;
}

export const ThreadListV2ChildToggleRow = memo(function ThreadListV2ChildToggleRow(props: {
  readonly count: number;
  readonly expanded: boolean;
  readonly showTrailingDivider?: boolean;
  readonly pane?: Pane;
  readonly onToggle?: () => void;
}) {
  const gt = useGT();
  const pane = props.pane ?? "screen";
  const sidebarPane = pane === "sidebar";
  return (
    <View className={sidebarPane ? undefined : "bg-screen"}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          props.expanded ? gt("Hide delegated tasks") : gt("Show delegated tasks")
        }
        accessibilityState={{ expanded: props.expanded }}
        onPress={props.onToggle}
        className={cn("flex-row items-center gap-2 py-1.5", sidebarPane ? "px-3" : "px-5")}
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      >
        <SymbolView
          name="chevron.down"
          size={10}
          tintColorClassName={
            sidebarPane ? "accent-drawer-foreground-muted" : "accent-foreground-muted"
          }
          type="monochrome"
          style={{ transform: [{ rotate: props.expanded ? "0deg" : "-90deg" }] }}
        />
        <Text
          className={cn(
            "text-xs font-t3-medium",
            sidebarPane ? "text-drawer-foreground-muted" : "text-foreground-muted",
          )}
        >
          {gt("{count, plural, one {{count} delegated task} other {{count} delegated tasks}}", {
            count: props.count,
          })}
        </Text>
      </Pressable>
      <ChildDivider show={props.showTrailingDivider !== false} pane={pane} />
    </View>
  );
});

export const ThreadListV2ChildThreadRow = memo(function ThreadListV2ChildThreadRow(props: {
  readonly parentRef: ScopedThreadRef;
  readonly threadRef: ScopedThreadRef;
  readonly showTrailingDivider?: boolean;
  readonly pane?: Pane;
  readonly onSelect?: (parent: ScopedThreadRef, child: ScopedThreadRef) => void;
}) {
  const shell = useThreadShell(props.threadRef);
  const pane = props.pane ?? "screen";
  const sidebarPane = pane === "sidebar";
  if (shell === null) return null;
  const appearance = CHILD_STATUS_APPEARANCE[resolveThreadListV2RowStatus(shell)];
  const title = formatSubagentDisplayTitle(shell.title);
  return (
    <View className={sidebarPane ? undefined : "bg-screen"}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={() => props.onSelect?.(props.parentRef, props.threadRef)}
        className={cn(
          "flex-row items-center gap-2.5 py-2",
          sidebarPane ? "pl-7 pr-3" : "pl-9 pr-5",
        )}
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      >
        <SymbolView
          name={appearance.icon}
          size={14}
          tintColorClassName={appearance.tintClassName}
          type="monochrome"
        />
        <Text
          numberOfLines={1}
          className={cn(
            "flex-1 text-sm",
            sidebarPane ? "text-drawer-foreground" : "text-foreground",
          )}
        >
          {title}
        </Text>
      </Pressable>
      <ChildDivider show={props.showTrailingDivider !== false} pane={pane} />
    </View>
  );
});
