import { enabledEnvironmentIds } from "@t3tools/client-runtime/state/connections";
import { groupSidebarChildThreads } from "@t3tools/client-runtime/state/sidebar-child-threads";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";

import { environmentCatalog } from "../connection/catalog";
import { steadyThreadShellAtoms } from "./threads";

type SidebarChildGroups = ReadonlyMap<string, ReadonlyArray<ScopedThreadRef>>;

const sameRefs = (left: ReadonlyArray<ScopedThreadRef>, right: ReadonlyArray<ScopedThreadRef>) =>
  left.length === right.length &&
  left.every(
    (ref, index) =>
      ref.environmentId === right[index]!.environmentId && ref.threadId === right[index]!.threadId,
  );

export function reuseSidebarChildGroups(
  previous: SidebarChildGroups,
  next: SidebarChildGroups,
): SidebarChildGroups {
  if (previous.size !== next.size) return next;
  for (const [parentKey, refs] of next) {
    const previousRefs = previous.get(parentKey);
    if (previousRefs === undefined || !sameRefs(previousRefs, refs)) return next;
  }
  return previous;
}

let previousGroups: SidebarChildGroups = new Map();

/** Child lists keyed by parent scoped thread key; the Map is replaced only when membership changes. */
export const sidebarChildThreadGroupsAtom = Atom.make((get) => {
  const environments = [...enabledEnvironmentIds(get(environmentCatalog.catalogValueAtom))].map(
    (environmentId) => ({
      environmentId,
      threads: get(steadyThreadShellAtoms.environmentThreadsAtom(environmentId)),
    }),
  );
  const next = groupSidebarChildThreads({
    environments,
    delegatedUnderParent: get(steadyThreadShellAtoms.delegatedUnderParentAtom),
  });
  previousGroups = reuseSidebarChildGroups(previousGroups, next);
  return previousGroups;
}).pipe(Atom.withLabel("mobile-sidebar-child-thread-groups"));
