import { describe, expect, it } from "vite-plus/test";

import { shouldNavigateToParentAfterOpen } from "./SidebarChildThreadList.logic";

describe("shouldNavigateToParentAfterOpen", () => {
  it.each([
    { target: "panel", shownKey: "env:other", parentKey: "env:parent", expected: true },
    { target: "panel", shownKey: "env:parent", parentKey: "env:parent", expected: false },
    { target: "panel", shownKey: null, parentKey: "env:parent", expected: true },
    { target: "main", shownKey: "env:other", parentKey: "env:parent", expected: false },
    { target: "main", shownKey: "env:parent", parentKey: "env:parent", expected: false },
  ] as const)(
    "navigates to the parent after a panel open only when another thread is shown ($target, $shownKey)",
    ({ target, shownKey, parentKey, expected }) => {
      expect(shouldNavigateToParentAfterOpen({ target, shownKey, parentKey })).toBe(expected);
    },
  );
});
