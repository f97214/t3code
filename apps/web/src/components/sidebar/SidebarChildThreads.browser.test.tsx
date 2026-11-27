import { createMemoryHistory } from "@tanstack/react-router";
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ThreadId } from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
// The thread route loads ChatView lazily; its first transform would eat the test's timeout.
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { appAtomRegistry } from "~/rpc/atomRegistry";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../../test/fakeEnvironment";
import { act, render } from "../../../test/render";

// The socket is the only fake layer; see test/appScenarios.renders.tsx.
vi.mock(
  "../../../../../packages/client-runtime/src/connection/driver.ts",
  async (importOriginal) => {
    const [actual, { fakeDriver }, Layer] = await Promise.all([
      importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
      import("../../../test/fakeEnvironment"),
      import("effect/Layer"),
    ]);
    return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
  },
);

vi.mock(import("~/rpc/requestLatencyState"), async (original) => ({
  ...(await original()),
  trackRpcRequestSent: () => {},
}));

// The collapsed state lives in a module-level atom and localStorage, both of which outlive each
// test's app, so every render starts from a fresh registry and empty storage.
function resetCollapsedState() {
  localStorage.removeItem("t3code:sidebar:collapsed-child-parents");
  appAtomRegistry.reset();
}

async function renderParentWithDelegatedChild(
  options: {
    readonly showChild?: boolean;
    readonly openInMain?: boolean;
    readonly withSibling?: boolean;
  } = {},
) {
  resetCollapsedState();
  await page.viewport(1400, 900);
  const parent = threadWithHistory("parent", 1);
  const child = { ...threadWithHistory("worker", 1), subagentOf: parent.id };
  const sibling = { ...threadWithHistory("sibling-worker", 1), subagentOf: parent.id };
  const environment = installFakeEnvironment(
    options.withSibling ? [parent, child, sibling] : [parent, child],
  );
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    ...(options.openInMain ? { sideThreadOpenTarget: "main" as const } : {}),
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const router = getRouter(
    createMemoryHistory({
      initialEntries: [`/${ENVIRONMENT_ID}/${options.showChild ? child.id : parent.id}`],
    }),
  );
  await router.load();
  const app = await render(<AppRoot router={router} />, {
    // AppRoot brings its own router.
    router: false,
  });
  return { parent, child, sibling, environment, app, router };
}

it("shows a toggle row and child rows under a parent with delegated children", async () => {
  const { parent, child, environment, app } = await renderParentWithDelegatedChild();
  using _environment = environment;
  await using _app = app;
  const toggle = page.getByRole("button", { name: "Hide delegated tasks" });
  await expect.element(toggle).toHaveAttribute("aria-expanded", "true");
  await expect.element(toggle).toHaveTextContent("1 delegated task");
  expect(toggle.element().getAttribute("data-sidebar-parent")).toBe(
    scopedThreadKey(scopeThreadRef(ENVIRONMENT_ID, parent.id)),
  );
  const childRow = page.getByRole("button", { name: new RegExp(child.title) });
  await expect.element(childRow).toBeVisible();
  expect(childRow.element().getAttribute("data-sidebar-parent")).toBe(
    toggle.element().getAttribute("data-sidebar-row"),
  );
});

it("hides child rows after the toggle row collapses the group", async () => {
  const { child, environment, app } = await renderParentWithDelegatedChild();
  using _environment = environment;
  await using _app = app;
  const toggle = page.getByRole("button", { name: "Hide delegated tasks" });
  const childRow = page.getByRole("button", { name: new RegExp(child.title) });
  await expect.element(childRow).toBeVisible();
  // The shift guard drops pointer presses on a row that appeared under 500ms ago; keys pass.
  toggle.element().focus();
  await userEvent.keyboard("{Enter}");
  await expect
    .element(page.getByRole("button", { name: "Show delegated tasks" }))
    .toHaveAttribute("aria-expanded", "false");
  await expect.element(childRow).not.toBeInTheDocument();
});

const ACTIVE_ROW_CLASS = "bg-sidebar-row-active";

const parentKeyOf = (parent: { readonly id: ThreadId }) =>
  scopedThreadKey(scopeThreadRef(ENVIRONMENT_ID, parent.id));

it("ArrowRight expands a collapsed toggle row and ArrowDown enters the first child", async () => {
  const { child, environment, app } = await renderParentWithDelegatedChild();
  using _environment = environment;
  await using _app = app;
  const childRow = page.getByRole("button", { name: new RegExp(child.title) });
  await expect.element(childRow).toBeVisible();
  page.getByRole("button", { name: "Hide delegated tasks" }).element().focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(childRow).not.toBeInTheDocument();
  const collapsed = page.getByRole("button", { name: "Show delegated tasks" });
  await expect.element(collapsed).toHaveAttribute("aria-expanded", "false");
  collapsed.element().focus();
  await userEvent.keyboard("{ArrowRight}");
  await expect
    .element(page.getByRole("button", { name: "Hide delegated tasks" }))
    .toHaveAttribute("aria-expanded", "true");
  await expect.element(childRow).toBeVisible();
  await userEvent.keyboard("{ArrowDown}");
  await expect.element(childRow).toHaveFocus();
});

it("ArrowLeft on an expanded toggle row collapses it", async () => {
  const { child, environment, app } = await renderParentWithDelegatedChild();
  using _environment = environment;
  await using _app = app;
  const childRow = page.getByRole("button", { name: new RegExp(child.title) });
  await expect.element(childRow).toBeVisible();
  page.getByRole("button", { name: "Hide delegated tasks" }).element().focus();
  await userEvent.keyboard("{ArrowLeft}");
  await expect
    .element(page.getByRole("button", { name: "Show delegated tasks" }))
    .toHaveAttribute("aria-expanded", "false");
  await expect.element(childRow).not.toBeInTheDocument();
});

it("ArrowLeft on a child row returns focus to its toggle row", async () => {
  const { child, environment, app } = await renderParentWithDelegatedChild();
  using _environment = environment;
  await using _app = app;
  const childRow = page.getByRole("button", { name: new RegExp(child.title) });
  await expect.element(childRow).toBeVisible();
  childRow.element().focus();
  await userEvent.keyboard("{ArrowLeft}");
  await expect.element(page.getByRole("button", { name: "Hide delegated tasks" })).toHaveFocus();
});

it("Enter on a focused child row opens it", async () => {
  const { parent, child, environment, app, router } = await renderParentWithDelegatedChild({
    openInMain: true,
  });
  using _environment = environment;
  await using _app = app;
  const childRow = page.getByRole("button", { name: new RegExp(child.title) });
  await expect.element(childRow).toBeVisible();
  expect(router.state.location.pathname).toBe(`/${ENVIRONMENT_ID}/${parent.id}`);
  childRow.element().focus();
  await userEvent.keyboard("{Enter}");
  await vi.waitFor(() => {
    expect(router.state.location.pathname).toBe(`/${ENVIRONMENT_ID}/${child.id}`);
  });
});

const pointer = (type: string, x: number, y: number) =>
  new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    isPrimary: true,
    button: 0,
    buttons: type === "pointerup" ? 0 : 1,
    clientX: x,
    clientY: y,
  });
// The dragged thread row itself lifts with a shadow; thread rows have no drag overlay.
const dragPreview = () => document.querySelector("[data-sidebar-row].shadow-lg");

async function press(element: Element) {
  const bounds = element.getBoundingClientRect();
  await act(() => {
    element.dispatchEvent(pointer("pointerdown", bounds.x + 40, bounds.y + 10));
    document.dispatchEvent(pointer("pointermove", bounds.x + 70, bounds.y + 10));
  });
}
const clickReachesDocument = () => {
  let reached = false;
  const probe = () => {
    reached = true;
  };
  document.addEventListener("click", probe);
  document.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  document.removeEventListener("click", probe);
  return reached;
};
// dnd-kit blocks document clicks for about 50ms after a drag ends. Ending the case before that
// clears made the next case's first click vanish.
const release = async () => {
  await act(() => document.dispatchEvent(pointer("pointerup", -100, 100)));
  await vi.waitFor(() => expect(clickReachesDocument()).toBe(true));
};

it("pressing a child row does not start a parent drag", async () => {
  const { parent, child, environment, app } = await renderParentWithDelegatedChild();
  using _environment = environment;
  await using _app = app;
  const childRow = page.getByRole("button", { name: new RegExp(child.title) });
  await expect.element(childRow).toBeVisible();
  const parentRow = document.querySelector(`[data-sidebar-row="${parentKeyOf(parent)}"]`);
  // Pressing the parent row does start a drag, so the harness can tell the two apart.
  await press(parentRow!);
  await vi.waitFor(() => expect(dragPreview()).not.toBeNull());
  await release();
  await vi.waitFor(() => expect(dragPreview()).toBeNull());
  await press(childRow.element());
  expect(dragPreview()).toBeNull();
  await release();
  await press(page.getByRole("button", { name: "Hide delegated tasks" }).element());
  expect(dragPreview()).toBeNull();
  await release();
});

it("dragging an expanded parent keeps its child rows attached", async () => {
  const { parent, child, environment, app } = await renderParentWithDelegatedChild();
  using _environment = environment;
  await using _app = app;
  const childRow = page.getByRole("button", { name: new RegExp(child.title) });
  await expect.element(childRow).toBeVisible();
  const parentRow = document.querySelector(`[data-sidebar-row="${parentKeyOf(parent)}"]`);
  const item = document.querySelector(`[data-thread-item="${parentKeyOf(parent)}"]`);
  const toggle = page.getByRole("button", { name: "Hide delegated tasks" });
  expect(item?.contains(childRow.element())).toBe(true);
  await press(parentRow!);
  await vi.waitFor(() => expect(dragPreview()).not.toBeNull());
  expect(item?.contains(childRow.element())).toBe(true);
  expect(item?.contains(toggle.element())).toBe(true);
  await release();
  await vi.waitFor(() => expect(dragPreview()).toBeNull());
});

it("only the parent row is aria-current when a child is shown", async () => {
  const { parent, child, sibling, environment, app } = await renderParentWithDelegatedChild({
    showChild: true,
    withSibling: true,
  });
  using _environment = environment;
  await using _app = app;
  await expect.element(page.getByRole("button", { name: new RegExp(sibling.title) })).toBeVisible();
  const item = page.elementLocator(
    document.querySelector(`[data-thread-item="${parentKeyOf(parent)}"]`)!,
  );
  const childRow = item.getByRole("button", { name: new RegExp(child.title) });
  const siblingRow = item.getByRole("button", { name: new RegExp(sibling.title) });
  const current = Array.from(item.element().querySelectorAll('[aria-current="page"]'));
  expect(current.map((row) => row.getAttribute("data-sidebar-row"))).toEqual([parentKeyOf(parent)]);
  expect(childRow.element().classList.contains(ACTIVE_ROW_CLASS)).toBe(true);
  expect(siblingRow.element().classList.contains(ACTIVE_ROW_CLASS)).toBe(false);
});
