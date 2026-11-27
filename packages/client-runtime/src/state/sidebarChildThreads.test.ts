import type {
  EnvironmentId,
  OrchestrationV2ThreadShell,
  ScopedThreadRef,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import {
  DELEGATED_CHILD_RETENTION_LIMIT,
  groupSidebarChildThreads,
  retainDelegatedChildren,
  setSidebarChildrenCollapsed,
} from "./sidebarChildThreads.ts";

const pad = (index: number) => String(index).padStart(2, "0");
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, offset) => from + offset);

const liveChildren = (count: number) =>
  range(1, count).map((index) => ({
    key: `env:live-${pad(index)}`,
    live: true,
    updatedAtMs: 1_000 + index,
  }));

const idleChildren = (count: number) =>
  range(1, count).map((index) => ({
    key: `env:idle-${pad(index)}`,
    live: false,
    updatedAtMs: 2_000 + index,
  }));

describe("retainDelegatedChildren", () => {
  it("uses a limit of 20 idle children", () => {
    expect(DELEGATED_CHILD_RETENTION_LIMIT).toBe(20);
  });

  it.each([
    {
      name: "unsettled ancestor keeps all 3 idle",
      ancestorSettled: false,
      live: 0,
      idle: 3,
      expected: ["env:idle-01", "env:idle-02", "env:idle-03"],
    },
    {
      name: "unsettled ancestor keeps 2 live and the 20 newest of 23 idle",
      ancestorSettled: false,
      live: 2,
      idle: 23,
      expected: [
        "env:live-01",
        "env:live-02",
        ...range(4, 23).map((index) => `env:idle-${pad(index)}`),
      ],
    },
    {
      name: "settled ancestor keeps only the live child",
      ancestorSettled: true,
      live: 1,
      idle: 5,
      expected: ["env:live-01"],
    },
    {
      name: "settled ancestor with only idle children keeps none",
      ancestorSettled: true,
      live: 0,
      idle: 4,
      expected: [],
    },
  ])("retains children per the retention table: $name", (row) => {
    const children = [...idleChildren(row.idle), ...liveChildren(row.live)];

    const retained = retainDelegatedChildren({
      ancestorSettled: row.ancestorSettled,
      children,
    });

    expect([...retained].toSorted()).toEqual([...row.expected].toSorted());
  });

  it("breaks update-time ties by scoped thread key", () => {
    const children = range(1, 21)
      .map((index) => ({
        key: `env:thread-${pad(index)}`,
        live: false,
        updatedAtMs: 5_000,
      }))
      .toReversed();

    const retained = retainDelegatedChildren({ ancestorSettled: false, children });

    expect([...retained].toSorted()).toEqual(
      range(2, 21)
        .map((index) => `env:thread-${pad(index)}`)
        .toSorted(),
    );
    expect(retained.has("env:thread-01")).toBe(false);
  });
});

const ENV_A = "env-a" as EnvironmentId;
const ENV_B = "env-b" as EnvironmentId;
const BASE_MS = Date.parse("2026-01-01T10:00:00.000Z");
const at = (minutes: number) => DateTime.makeUnsafe(BASE_MS + minutes * 60_000);

interface ShellSpec {
  readonly id: string;
  readonly parent?: string;
  readonly relationship?: "subagent" | null;
  readonly sideChat?: boolean;
  readonly workflowStep?: boolean;
  readonly creationSource?: string;
  readonly archived?: boolean;
  readonly live?: boolean;
  readonly settled?: boolean;
  readonly delegatedFrom?: { environmentId: EnvironmentId; threadId: string };
  readonly createdMinute?: number;
  readonly updatedMinute?: number;
}

const shell = (spec: ShellSpec) =>
  ({
    id: spec.id,
    archivedAt: spec.archived === true ? at(0) : null,
    creationSource: spec.creationSource ?? "web",
    createdAt: at(spec.createdMinute ?? 0),
    updatedAt: at(spec.updatedMinute ?? 0),
    settledOverride: spec.settled === true ? "settled" : null,
    status: "idle",
    activityRunStatus: spec.live === true ? "running" : null,
    pendingRuntimeRequest: null,
    pendingBackgroundTasks: [],
    delegatedFrom: spec.delegatedFrom,
    lineage: {
      parentThreadId: spec.parent ?? null,
      relationshipToParent: spec.relationship ?? null,
      sideChat: spec.sideChat,
      workflowStep: spec.workflowStep,
    },
  }) as unknown as OrchestrationV2ThreadShell;

const subagent = (id: string, parent: string, extra: Partial<ShellSpec> = {}) =>
  shell({ id, parent, relationship: "subagent", creationSource: "mcp", ...extra });

const parentKeyOf = (
  grouped: ReadonlyMap<string, ReadonlyArray<ScopedThreadRef>>,
  environmentId: EnvironmentId,
  threadId: string,
) => {
  const parents = [...grouped].filter(([, children]) =>
    children.some((child) => child.environmentId === environmentId && child.threadId === threadId),
  );
  expect(parents.length).toBeLessThanOrEqual(1);
  return parents[0]?.[0] ?? null;
};

describe("groupSidebarChildThreads", () => {
  const delegatedFromP = { environmentId: ENV_A, threadId: "P" };
  const world = {
    environments: [
      {
        environmentId: ENV_A,
        threads: [
          shell({ id: "P" }),
          shell({ id: "S", settled: true }),
          subagent("C1", "P"),
          subagent("C2", "P", { creationSource: "provider", live: true }),
          subagent("C3", "P", { archived: true }),
          shell({ id: "S1", parent: "P", sideChat: true }),
          shell({
            id: "W1",
            parent: "P",
            workflowStep: true,
            creationSource: "server",
            live: true,
          }),
          subagent("G1", "C1"),
          subagent("D1", "S"),
          subagent("D2", "S", { live: true }),
          subagent("O1", "missing", { live: true }),
        ],
      },
      {
        environmentId: ENV_B,
        threads: [
          shell({ id: "R1", creationSource: "mcp", delegatedFrom: delegatedFromP }),
          shell({ id: "R2", creationSource: "mcp", delegatedFrom: delegatedFromP }),
        ],
      },
    ],
    delegatedUnderParent: new Set([`${ENV_B}\u0000R1`]),
  };

  it.each([
    { thread: "C1", environmentId: ENV_A, groupedUnder: "env-a:P" },
    { thread: "C2", environmentId: ENV_A, groupedUnder: null },
    { thread: "C3", environmentId: ENV_A, groupedUnder: null },
    { thread: "S1", environmentId: ENV_A, groupedUnder: null },
    { thread: "W1", environmentId: ENV_A, groupedUnder: null },
    { thread: "G1", environmentId: ENV_A, groupedUnder: "env-a:P" },
    { thread: "R1", environmentId: ENV_B, groupedUnder: "env-a:P" },
    { thread: "R2", environmentId: ENV_B, groupedUnder: null },
    { thread: "D1", environmentId: ENV_A, groupedUnder: null },
    { thread: "D2", environmentId: ENV_A, groupedUnder: "env-a:S" },
    { thread: "O1", environmentId: ENV_A, groupedUnder: null },
  ])("groups threads per the grouping outcomes table: $thread", (row) => {
    const grouped = groupSidebarChildThreads(world);

    expect(parentKeyOf(grouped, row.environmentId, row.thread)).toBe(row.groupedUnder);
  });

  it("omits parents that have no grouped children", () => {
    const grouped = groupSidebarChildThreads(world);

    expect([...grouped.keys()].toSorted()).toEqual(["env-a:P", "env-a:S"]);
  });

  it("orders grouped children by createdAt then id", () => {
    const grouped = groupSidebarChildThreads({
      environments: [
        {
          environmentId: ENV_A,
          threads: [
            shell({ id: "P" }),
            subagent("t3", "P", { createdMinute: 2 }),
            subagent("t2", "P", { createdMinute: 1 }),
            subagent("t1", "P", { createdMinute: 2 }),
          ],
        },
      ],
      delegatedUnderParent: new Set(),
    });

    expect(grouped.get("env-a:P")?.map((child) => child.threadId)).toEqual(["t2", "t1", "t3"]);
  });

  it("leaves children of a cyclic parent chain ungrouped", () => {
    const grouped = groupSidebarChildThreads({
      environments: [
        {
          environmentId: ENV_A,
          threads: [shell({ id: "P" }), subagent("X", "Y"), subagent("Y", "X")],
        },
      ],
      delegatedUnderParent: new Set(),
    });

    expect(grouped.size).toBe(0);
  });

  it("keeps 20 idle children of an unsettled parent", () => {
    const ids = Array.from(
      { length: 23 },
      (_, offset) => `k${String(offset + 1).padStart(2, "0")}`,
    );
    const grouped = groupSidebarChildThreads({
      environments: [
        {
          environmentId: ENV_A,
          threads: [
            shell({ id: "P" }),
            ...ids.map((id, offset) => subagent(id, "P", { updatedMinute: offset + 1 })),
          ],
        },
      ],
      delegatedUnderParent: new Set(),
    });

    expect(grouped.get("env-a:P")?.map((child) => child.threadId)).toEqual([
      "k04",
      "k05",
      "k06",
      "k07",
      "k08",
      "k09",
      "k10",
      "k11",
      "k12",
      "k13",
      "k14",
      "k15",
      "k16",
      "k17",
      "k18",
      "k19",
      "k20",
      "k21",
      "k22",
      "k23",
    ]);
  });
});

describe("setSidebarChildrenCollapsed", () => {
  const stored = Array.from({ length: 200 }, (_, offset) => `k${offset + 1}`);

  it.each([
    { before: [], key: "a", collapsed: true, after: ["a"] },
    { before: ["a", "b"], key: "b", collapsed: true, after: ["b", "a"] },
    { before: ["a", "b"], key: "a", collapsed: false, after: ["b"] },
    { before: ["a"], key: "b", collapsed: false, after: ["a"] },
    { before: stored, key: "n", collapsed: true, after: ["n", ...stored.slice(0, 199)] },
  ])("updates the collapsed-key list per the table: $key $collapsed", (row) => {
    expect(setSidebarChildrenCollapsed(row.before, row.key, row.collapsed)).toEqual(row.after);
  });
});
