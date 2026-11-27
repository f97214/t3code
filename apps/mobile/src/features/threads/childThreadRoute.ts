import type { ScopedThreadRef } from "@t3tools/contracts";

import type { ThreadInspectorTarget } from "./thread-inspector-navigation";

export type ChildThreadRouteParams = {
  readonly environmentId: string;
  readonly threadId: string;
  readonly inspector?: ThreadInspectorTarget;
};

/** Opens beside the parent only when the child shares its environment and the inspector is available. */
export function resolveChildThreadRoute(input: {
  readonly parent: ScopedThreadRef;
  readonly child: ScopedThreadRef;
  readonly inspectorAvailable: boolean;
}): ChildThreadRouteParams {
  const { parent, child } = input;
  if (input.inspectorAvailable && parent.environmentId === child.environmentId) {
    return {
      environmentId: String(parent.environmentId),
      threadId: String(parent.threadId),
      inspector: {
        type: "thread",
        environmentId: String(child.environmentId),
        threadId: String(child.threadId),
      },
    };
  }
  return { environmentId: String(child.environmentId), threadId: String(child.threadId) };
}
