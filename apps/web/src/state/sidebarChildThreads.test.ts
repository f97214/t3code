import { EnvironmentId, ThreadId, type ScopedThreadRef } from "@t3tools/contracts";
import { AtomRegistry } from "effect/reactivity";
import { describe, expect, it } from "vite-plus/test";

import { createSidebarCollapsedParentsAtom, retainPreviousChildRefs } from "./sidebarChildThreads";

const ref = (environmentId: string, threadId: string): ScopedThreadRef => ({
  environmentId: EnvironmentId.make(environmentId),
  threadId: ThreadId.make(threadId),
});

describe("retainPreviousChildRefs", () => {
  it("keeps the previous child array when the group is unchanged", () => {
    const previous = [ref("env-a", "child-1"), ref("env-b", "child-2")];
    const next = [ref("env-a", "child-1"), ref("env-b", "child-2")];

    expect(retainPreviousChildRefs(previous, next)).toBe(previous);
  });

  it("returns a new array when a child is added or removed", () => {
    const previous = [ref("env-a", "child-1"), ref("env-a", "child-2")];
    const added = [...previous, ref("env-a", "child-3")];
    const removed = [ref("env-a", "child-1")];

    expect(retainPreviousChildRefs(previous, added)).toBe(added);
    expect(retainPreviousChildRefs(previous, removed)).toBe(removed);
    expect(retainPreviousChildRefs(previous, [ref("env-b", "child-1"), previous[1]!])).toEqual([
      ref("env-b", "child-1"),
      ref("env-a", "child-2"),
    ]);
  });
});

function fakeStorage(initial: unknown) {
  let stored = initial;
  return {
    read: () => stored,
    write: (value: ReadonlyArray<string>) => {
      stored = value;
    },
  };
}

describe("createSidebarCollapsedParentsAtom", () => {
  it("restores collapsed parents when the atom is created again over the same storage", () => {
    const storage = fakeStorage([]);
    const first = createSidebarCollapsedParentsAtom(storage);
    const firstRegistry = AtomRegistry.make();
    firstRegistry.set(first, { parentKey: "env-a:parent-1", collapsed: true });
    firstRegistry.set(first, { parentKey: "env-a:parent-2", collapsed: true });

    const second = createSidebarCollapsedParentsAtom(storage);
    const secondRegistry = AtomRegistry.make();

    expect(secondRegistry.get(second)).toEqual(["env-a:parent-2", "env-a:parent-1"]);

    secondRegistry.set(second, { parentKey: "env-a:parent-3", collapsed: true });
    secondRegistry.set(second, { parentKey: "env-a:parent-2", collapsed: false });

    expect(secondRegistry.get(createSidebarCollapsedParentsAtom(storage))).toEqual([
      "env-a:parent-3",
      "env-a:parent-1",
    ]);
  });

  it("treats malformed stored state as an empty list", () => {
    const registry = AtomRegistry.make();

    expect(
      registry.get(createSidebarCollapsedParentsAtom(fakeStorage({ not: "an array" }))),
    ).toEqual([]);
    expect(registry.get(createSidebarCollapsedParentsAtom(fakeStorage([1, "ok"])))).toEqual([]);
    expect(
      registry.get(
        createSidebarCollapsedParentsAtom({
          read: () => {
            throw new Error("unreadable");
          },
          write: () => {},
        }),
      ),
    ).toEqual([]);
  });
});
