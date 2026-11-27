import { useAtomValue, useAtomSet } from "@effect/atom-react";
import { enabledEnvironmentIds } from "@t3tools/client-runtime/state/connections";
import {
  groupSidebarChildThreads,
  setSidebarChildrenCollapsed,
} from "@t3tools/client-runtime/state/sidebar-child-threads";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";
import * as Schema from "effect/Schema";

import { environmentCatalog } from "../connection/catalog";
import { readLocalStorageValue, writeLocalStorageValue } from "../hooks/useLocalStorage";
import { environmentThreadShells } from "./threads";

const EMPTY_CHILD_REFS: ReadonlyArray<ScopedThreadRef> = Object.freeze([]);

const COLLAPSED_PARENTS_STORAGE_KEY = "t3code:sidebar:collapsed-child-parents";
const CollapsedParentsSchema = Schema.Array(Schema.String);

export function retainPreviousChildRefs(
  previous: ReadonlyArray<ScopedThreadRef>,
  next: ReadonlyArray<ScopedThreadRef>,
): ReadonlyArray<ScopedThreadRef> {
  return previous.length === next.length &&
    previous.every(
      (ref, index) =>
        ref.environmentId === next[index]!.environmentId && ref.threadId === next[index]!.threadId,
    )
    ? previous
    : next;
}

const childThreadGroupsAtom = Atom.make((get) => {
  const catalog = get(environmentCatalog.catalogValueAtom);
  const environments = [...enabledEnvironmentIds(catalog)].map((environmentId) => ({
    environmentId,
    threads: get(environmentThreadShells.environmentThreadsAtom(environmentId)),
  }));
  return groupSidebarChildThreads({
    environments,
    delegatedUnderParent: get(environmentThreadShells.delegatedUnderParentAtom),
  });
}).pipe(Atom.withLabel("web-sidebar-child-thread-groups"));

const childThreadsAtomFamily = Atom.family((parentKey: string) => {
  let previous: ReadonlyArray<ScopedThreadRef> = EMPTY_CHILD_REFS;
  return Atom.make((get) => {
    const next = get(childThreadGroupsAtom).get(parentKey) ?? EMPTY_CHILD_REFS;
    previous = retainPreviousChildRefs(previous, next);
    return previous;
  }).pipe(Atom.withLabel(`web-sidebar-child-threads:${parentKey}`));
});

interface CollapsedParentsStorage {
  readonly read: () => unknown;
  readonly write: (keys: ReadonlyArray<string>) => void;
}

interface CollapsedParentUpdate {
  readonly parentKey: string;
  readonly collapsed: boolean;
}

function readCollapsedParents(storage: CollapsedParentsStorage): ReadonlyArray<string> {
  try {
    const stored = storage.read();
    return Array.isArray(stored) && stored.every((key) => typeof key === "string")
      ? (stored as ReadonlyArray<string>)
      : [];
  } catch {
    return [];
  }
}

/** Missing or malformed stored state reads as an empty list, so every parent starts expanded. */
export function createSidebarCollapsedParentsAtom(storage: CollapsedParentsStorage) {
  const keysAtom = Atom.make(readCollapsedParents(storage));
  return Atom.writable(
    (get) => get(keysAtom),
    (ctx, update: CollapsedParentUpdate) => {
      const next = setSidebarChildrenCollapsed(
        ctx.get(keysAtom),
        update.parentKey,
        update.collapsed,
      );
      storage.write(next);
      ctx.set(keysAtom, next);
    },
  );
}

const collapsedParentsAtom = createSidebarCollapsedParentsAtom({
  read: () => readLocalStorageValue(COLLAPSED_PARENTS_STORAGE_KEY, [], CollapsedParentsSchema),
  write: (keys) =>
    writeLocalStorageValue(COLLAPSED_PARENTS_STORAGE_KEY, keys, [], CollapsedParentsSchema),
}).pipe(Atom.keepAlive, Atom.withLabel("web-sidebar-collapsed-child-parents"));

const childrenCollapsedAtomFamily = Atom.family((parentKey: string) =>
  Atom.make((get) => get(collapsedParentsAtom).includes(parentKey)).pipe(
    Atom.withLabel(`web-sidebar-children-collapsed:${parentKey}`),
  ),
);

export function useSidebarChildThreads(parentKey: string): ReadonlyArray<ScopedThreadRef> {
  return useAtomValue(childThreadsAtomFamily(parentKey));
}

export function useSidebarChildGroupCollapsed(
  parentKey: string,
): readonly [boolean, (collapsed: boolean) => void] {
  const collapsed = useAtomValue(childrenCollapsedAtomFamily(parentKey));
  const update = useAtomSet(collapsedParentsAtom);
  return [collapsed, (next) => update({ parentKey, collapsed: next })];
}
