import type { SideThreadOpenTarget } from "@t3tools/contracts";

export function shouldNavigateToParentAfterOpen(input: {
  readonly target: SideThreadOpenTarget;
  readonly shownKey: string | null;
  readonly parentKey: string;
}): boolean {
  return input.target === "panel" && input.shownKey !== input.parentKey;
}
