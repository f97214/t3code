import type { ScopedThreadRef } from "@t3tools/contracts";

import { scopedThreadKey } from "../../lib/scopedEntities";
import type { ThreadListV2ListItem } from "./threadListV2";

/**
 * Follows each parent row with its delegated-task toggle and, when expanded, its child rows.
 * The group's last item takes the divider the parent had, so the group reads as one row.
 */
export function insertThreadListV2ChildItems(input: {
  readonly items: ReadonlyArray<ThreadListV2ListItem>;
  readonly childGroups: ReadonlyMap<string, ReadonlyArray<ScopedThreadRef>>;
  readonly collapsedParentKeys: ReadonlyArray<string>;
  readonly loaded: boolean;
  readonly searching: boolean;
}): ReadonlyArray<ThreadListV2ListItem> {
  if (!input.loaded || input.searching || input.childGroups.size === 0) return input.items;
  const result: ThreadListV2ListItem[] = [];
  for (const item of input.items) {
    if (item.type !== "v2-thread") {
      result.push(item);
      continue;
    }
    const thread = item.item.thread;
    const parentKey = scopedThreadKey(thread.environmentId, thread.id);
    const children = input.childGroups.get(parentKey);
    if (children === undefined || children.length === 0) {
      result.push(item);
      continue;
    }
    const expanded = !input.collapsedParentKeys.includes(parentKey);
    result.push({ ...item, showTrailingDivider: false });
    result.push({
      type: "v2-child-toggle",
      key: `v2-child-toggle:${parentKey}`,
      parentKey,
      count: children.length,
      expanded,
      showTrailingDivider: !expanded && item.showTrailingDivider,
    });
    if (!expanded) continue;
    children.forEach((ref, index) => {
      result.push({
        type: "v2-child-thread",
        key: `v2-child-thread:${parentKey}:${scopedThreadKey(ref.environmentId, ref.threadId)}`,
        parentKey,
        parentRef: { environmentId: thread.environmentId, threadId: thread.id },
        ref,
        showTrailingDivider: index === children.length - 1 && item.showTrailingDivider,
      });
    });
  }
  return result;
}
