import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { resolveChildThreadRoute } from "./childThreadRoute";

const parent = {
  environmentId: EnvironmentId.make("environment-1"),
  threadId: ThreadId.make("parent"),
};
const child = {
  environmentId: EnvironmentId.make("environment-1"),
  threadId: ThreadId.make("child"),
};

describe("resolveChildThreadRoute", () => {
  it("opens beside the parent when the inspector is available and the child shares its environment", () => {
    expect(resolveChildThreadRoute({ parent, child, inspectorAvailable: true })).toEqual({
      environmentId: "environment-1",
      threadId: "parent",
      inspector: { type: "thread", environmentId: "environment-1", threadId: "child" },
    });
  });

  it("opens the child full screen without the inspector", () => {
    expect(resolveChildThreadRoute({ parent, child, inspectorAvailable: false })).toEqual({
      environmentId: "environment-1",
      threadId: "child",
    });
  });

  it("opens a child from another environment full screen", () => {
    const remoteChild = {
      environmentId: EnvironmentId.make("environment-2"),
      threadId: ThreadId.make("remote-child"),
    };
    expect(
      resolveChildThreadRoute({ parent, child: remoteChild, inspectorAvailable: true }),
    ).toEqual({ environmentId: "environment-2", threadId: "remote-child" });
  });
});
