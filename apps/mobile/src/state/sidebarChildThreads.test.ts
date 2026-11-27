import { describe, expect, it } from "@effect/vitest";
import { EnvironmentId, ThreadId, type ScopedThreadRef } from "@t3tools/contracts";
import { vi } from "vite-plus/test";

vi.mock("./threads", () => ({ steadyThreadShellAtoms: {} }));
vi.mock("../connection/catalog", () => ({ environmentCatalog: {} }));

import { reuseSidebarChildGroups } from "./sidebarChildThreads";

const ref = (environmentId: string, threadId: string): ScopedThreadRef => ({
  environmentId: EnvironmentId.make(environmentId),
  threadId: ThreadId.make(threadId),
});

describe("reuseSidebarChildGroups", () => {
  it("keeps the previous grouping when only child statuses change", () => {
    const previous = new Map([["env-a:parent", [ref("env-a", "c1"), ref("env-a", "c2")]]]);
    const next = new Map([["env-a:parent", [ref("env-a", "c1"), ref("env-a", "c2")]]]);
    expect(reuseSidebarChildGroups(previous, next)).toBe(previous);
  });

  it("returns the new grouping when a child is added or removed", () => {
    const previous = new Map([["env-a:parent", [ref("env-a", "c1")]]]);
    const added = new Map([["env-a:parent", [ref("env-a", "c1"), ref("env-a", "c2")]]]);
    expect(reuseSidebarChildGroups(previous, added)).toBe(added);
    const emptied = new Map<string, ReadonlyArray<ScopedThreadRef>>();
    expect(reuseSidebarChildGroups(previous, emptied)).toBe(emptied);
    const otherParent = new Map([["env-a:other", [ref("env-a", "c1")]]]);
    expect(reuseSidebarChildGroups(previous, otherParent)).toBe(otherParent);
  });

  it("treats a different environment as a different child", () => {
    const previous = new Map([["env-a:parent", [ref("env-a", "c1")]]]);
    const next = new Map([["env-a:parent", [ref("env-b", "c1")]]]);
    expect(reuseSidebarChildGroups(previous, next)).toBe(next);
  });
});
