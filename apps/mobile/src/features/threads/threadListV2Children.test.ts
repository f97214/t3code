import { EnvironmentId, ThreadId, type ScopedThreadRef } from "@t3tools/contracts";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadShellFixture } from "../../test-fixtures";
import {
  buildThreadListV2ListItems,
  threadListV2ListItemsAreEqual,
  type ThreadListV2Item,
  type ThreadListV2ListItem,
} from "./threadListV2";
import { insertThreadListV2ChildItems } from "./threadListV2Children";

const environmentId = EnvironmentId.make("environment-1");

const makeThread = (id: string): EnvironmentThreadShell =>
  makeThreadShellFixture({ environmentId, id: ThreadId.make(id), title: id });

const ref = (id: string): ScopedThreadRef => ({ environmentId, threadId: ThreadId.make(id) });

const row = (thread: EnvironmentThreadShell): ThreadListV2Item => ({
  thread,
  variant: "card",
  snoozed: false,
  pinned: false,
  wokeAt: null,
  isLast: false,
});

const baseItems = () =>
  buildThreadListV2ListItems({
    items: [row(makeThread("parent")), row(makeThread("next"))],
    pendingTasks: [],
  });

const groups = new Map([["environment-1:parent", [ref("c1"), ref("c2")]]]);

const insert = (
  overrides: Partial<Parameters<typeof insertThreadListV2ChildItems>[0]> = {},
): ReadonlyArray<ThreadListV2ListItem> =>
  insertThreadListV2ChildItems({
    items: baseItems(),
    childGroups: groups,
    collapsedParentKeys: [],
    loaded: true,
    searching: false,
    ...overrides,
  });

const dividers = (items: ReadonlyArray<ThreadListV2ListItem>) =>
  items.map((item) => [item.key, "showTrailingDivider" in item && item.showTrailingDivider]);

describe("insertThreadListV2ChildItems", () => {
  it("inserts a toggle item and child items after their parent", () => {
    const items = insert();
    expect(items.map((item) => item.key)).toEqual([
      "v2-thread:environment-1:parent",
      "v2-child-toggle:environment-1:parent",
      "v2-child-thread:environment-1:parent:environment-1:c1",
      "v2-child-thread:environment-1:parent:environment-1:c2",
      "v2-thread:environment-1:next",
    ]);
    expect(items[1]).toMatchObject({
      type: "v2-child-toggle",
      parentKey: "environment-1:parent",
      count: 2,
      expanded: true,
    });
    expect(items[2]).toMatchObject({
      type: "v2-child-thread",
      parentKey: "environment-1:parent",
      parentRef: ref("parent"),
      ref: ref("c1"),
    });
  });

  it("inserts only the toggle item when the parent is collapsed", () => {
    const items = insert({ collapsedParentKeys: ["environment-1:parent"] });
    expect(items.map((item) => item.key)).toEqual([
      "v2-thread:environment-1:parent",
      "v2-child-toggle:environment-1:parent",
      "v2-thread:environment-1:next",
    ]);
    expect(items[1]).toMatchObject({ type: "v2-child-toggle", count: 2, expanded: false });
  });

  it("inserts no child items while searching or before preferences load", () => {
    const original = baseItems();
    const keys = ["v2-thread:environment-1:parent", "v2-thread:environment-1:next"];
    const searching = insert({ items: original, searching: true });
    const unloaded = insert({ items: original, loaded: false });
    expect(searching.map((item) => item.key)).toEqual(keys);
    expect(unloaded.map((item) => item.key)).toEqual(keys);
  });

  it("keeps a divider between a parent's last child and the next parent", () => {
    expect(dividers(baseItems())).toEqual([
      ["v2-thread:environment-1:parent", true],
      ["v2-thread:environment-1:next", false],
    ]);
    expect(dividers(insert())).toEqual([
      ["v2-thread:environment-1:parent", false],
      ["v2-child-toggle:environment-1:parent", false],
      ["v2-child-thread:environment-1:parent:environment-1:c1", false],
      ["v2-child-thread:environment-1:parent:environment-1:c2", true],
      ["v2-thread:environment-1:next", false],
    ]);
    expect(dividers(insert({ collapsedParentKeys: ["environment-1:parent"] }))).toEqual([
      ["v2-thread:environment-1:parent", false],
      ["v2-child-toggle:environment-1:parent", true],
      ["v2-thread:environment-1:next", false],
    ]);
  });

  it("compares child items by key, ref and expansion", () => {
    const [, toggle, child] = [...insert()] as [
      ThreadListV2ListItem,
      Extract<ThreadListV2ListItem, { type: "v2-child-toggle" }>,
      Extract<ThreadListV2ListItem, { type: "v2-child-thread" }>,
    ];
    expect(threadListV2ListItemsAreEqual(toggle, { ...toggle })).toBe(true);
    expect(threadListV2ListItemsAreEqual(toggle, { ...toggle, expanded: false })).toBe(false);
    expect(threadListV2ListItemsAreEqual(toggle, { ...toggle, count: 3 })).toBe(false);
    expect(threadListV2ListItemsAreEqual(toggle, { ...toggle, showTrailingDivider: true })).toBe(
      false,
    );
    expect(threadListV2ListItemsAreEqual(child, { ...child, ref: { ...ref("c1") } })).toBe(true);
    expect(threadListV2ListItemsAreEqual(child, { ...child, ref: ref("c9") })).toBe(false);
    expect(threadListV2ListItemsAreEqual(child, { ...child, key: `${child.key}x` })).toBe(false);
    expect(threadListV2ListItemsAreEqual(child, toggle)).toBe(false);
  });
});
