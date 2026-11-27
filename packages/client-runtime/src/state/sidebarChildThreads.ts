import {
  isLiveSubagentShell,
  isProviderNativeSubagentThread,
  type EnvironmentId,
  type OrchestrationV2ThreadShell,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";

import { scopedThreadKey } from "../environment/scoped.ts";
import { threadKey } from "./entities.ts";
import { isShownUnderParent } from "./threadShell.ts";

export const DELEGATED_CHILD_RETENTION_LIMIT = 20;

export interface DelegatedChildCandidate {
  readonly key: string;
  readonly live: boolean;
  readonly updatedAtMs: number;
}

export function retainDelegatedChildren(input: {
  readonly ancestorSettled: boolean;
  readonly children: ReadonlyArray<DelegatedChildCandidate>;
}): ReadonlySet<string> {
  const retained = new Set<string>();
  const idle: DelegatedChildCandidate[] = [];
  for (const child of input.children) {
    if (child.live) {
      retained.add(child.key);
    } else {
      idle.push(child);
    }
  }
  if (input.ancestorSettled) {
    return retained;
  }
  idle.sort((left, right) => {
    if (left.updatedAtMs !== right.updatedAtMs) {
      return right.updatedAtMs - left.updatedAtMs;
    }
    return left.key < right.key ? 1 : left.key > right.key ? -1 : 0;
  });
  for (const child of idle.slice(0, DELEGATED_CHILD_RETENTION_LIMIT)) {
    retained.add(child.key);
  }
  return retained;
}

const COLLAPSED_PARENT_LIMIT = 200;

export function setSidebarChildrenCollapsed(
  keys: ReadonlyArray<string>,
  parentKey: string,
  collapsed: boolean,
): ReadonlyArray<string> {
  const others = keys.filter((key) => key !== parentKey);
  return collapsed ? [parentKey, ...others].slice(0, COLLAPSED_PARENT_LIMIT) : others;
}

interface IndexedThread {
  readonly ref: ScopedThreadRef;
  readonly shell: OrchestrationV2ThreadShell;
}

export function groupSidebarChildThreads(input: {
  readonly environments: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly threads: ReadonlyArray<OrchestrationV2ThreadShell>;
  }>;
  readonly delegatedUnderParent: ReadonlySet<string>;
}): ReadonlyMap<string, ReadonlyArray<ScopedThreadRef>> {
  const { delegatedUnderParent } = input;
  const index = new Map<string, IndexedThread>();
  for (const { environmentId, threads } of input.environments) {
    for (const shell of threads) {
      if (shell.archivedAt !== null) continue;
      const ref = { environmentId, threadId: shell.id };
      index.set(threadKey(ref), { ref, shell });
    }
  }

  const isListed = ({ ref, shell }: IndexedThread) =>
    !isShownUnderParent(ref, shell.lineage, delegatedUnderParent);

  const isDelegatedChild = ({ ref, shell }: IndexedThread) => {
    if (shell.lineage.sideChat === true || shell.lineage.workflowStep === true) return false;
    return (
      (shell.lineage.relationshipToParent === "subagent" &&
        shell.lineage.parentThreadId !== null &&
        !isProviderNativeSubagentThread(shell)) ||
      delegatedUnderParent.has(threadKey(ref))
    );
  };

  const parentOf = ({ ref, shell }: IndexedThread): ScopedThreadRef | null => {
    if (delegatedUnderParent.has(threadKey(ref)) && shell.delegatedFrom != null) {
      return {
        environmentId: shell.delegatedFrom.environmentId,
        threadId: shell.delegatedFrom.threadId,
      };
    }
    return shell.lineage.parentThreadId === null
      ? null
      : { environmentId: ref.environmentId, threadId: shell.lineage.parentThreadId };
  };

  const findListedAncestor = (child: IndexedThread): IndexedThread | null => {
    const visited = new Set([threadKey(child.ref)]);
    let current = child;
    for (;;) {
      const parentRef = parentOf(current);
      if (parentRef === null) return null;
      const parentKey = threadKey(parentRef);
      if (visited.has(parentKey)) return null;
      const parent = index.get(parentKey);
      if (parent === undefined) return null;
      if (isListed(parent)) return parent;
      visited.add(parentKey);
      current = parent;
    }
  };

  const byAncestor = new Map<
    string,
    { readonly ancestor: IndexedThread; readonly children: IndexedThread[] }
  >();
  for (const child of index.values()) {
    if (!isDelegatedChild(child)) continue;
    const ancestor = findListedAncestor(child);
    if (ancestor === null) continue;
    const key = scopedThreadKey(ancestor.ref);
    const group = byAncestor.get(key);
    if (group === undefined) byAncestor.set(key, { ancestor, children: [child] });
    else group.children.push(child);
  }

  const grouped = new Map<string, ReadonlyArray<ScopedThreadRef>>();
  for (const [parentKey, { ancestor, children }] of byAncestor) {
    const retained = retainDelegatedChildren({
      ancestorSettled: ancestor.shell.settledOverride === "settled",
      children: children.map(({ ref, shell }) => ({
        key: scopedThreadKey(ref),
        live: isLiveSubagentShell(shell),
        updatedAtMs: DateTime.toEpochMillis(shell.updatedAt),
      })),
    });
    const kept = children
      .filter(({ ref }) => retained.has(scopedThreadKey(ref)))
      .sort((left, right) => {
        const leftMs = DateTime.toEpochMillis(left.shell.createdAt);
        const rightMs = DateTime.toEpochMillis(right.shell.createdAt);
        if (leftMs !== rightMs) return leftMs - rightMs;
        return left.shell.id < right.shell.id ? -1 : left.shell.id > right.shell.id ? 1 : 0;
      });
    if (kept.length > 0)
      grouped.set(
        parentKey,
        kept.map(({ ref }) => ref),
      );
  }
  return grouped;
}
