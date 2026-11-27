import { useAtomValue } from "@effect/atom-react";
import { setSidebarChildrenCollapsed } from "@t3tools/client-runtime/state/sidebar-child-threads";
import { AsyncResult } from "effect/reactivity";

import { mobilePreferencesAtom, saveMobilePreferences } from "../../state/preferences";
import { useAtomCommand } from "../../state/use-atom-command";

const NO_COLLAPSED_PARENTS: ReadonlyArray<string> = [];

export function useThreadListChildGroupPreferences() {
  const preferencesResult = useAtomValue(mobilePreferencesAtom);
  const savePreferences = useAtomCommand(saveMobilePreferences);
  const loaded = AsyncResult.isSuccess(preferencesResult);
  const collapsedChildParentKeys = loaded
    ? (preferencesResult.value.threadListCollapsedChildParentKeys ?? NO_COLLAPSED_PARENTS)
    : NO_COLLAPSED_PARENTS;

  const setChildGroupCollapsed = (parentKey: string, collapsed: boolean) => {
    if (!loaded) return;
    void savePreferences({
      transform: (current) => ({
        threadListCollapsedChildParentKeys: setSidebarChildrenCollapsed(
          current.threadListCollapsedChildParentKeys ?? NO_COLLAPSED_PARENTS,
          parentKey,
          collapsed,
        ),
      }),
    });
  };

  return { loaded, collapsedChildParentKeys, setChildGroupCollapsed } as const;
}
