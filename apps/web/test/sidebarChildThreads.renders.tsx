// Render scenarios for the sidebar's delegated-task rows, against the in-process environment
// in fakeEnvironment.ts. See appScenarios.renders.tsx for the counting rules.
import { createMemoryHistory } from "@tanstack/react-router";
import { RunId } from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "~/index.css";

import { AppRoot } from "~/AppRoot";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  emitThreadShell,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "./fakeEnvironment";
import { commitsSoFar, startCounting, stopCounting } from "./renderCounter";
import { act, fakeTimers, render } from "./render";

vi.mock("../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("./fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

vi.mock(import("~/rpc/requestLatencyState"), async (original) => ({
  ...(await original()),
  trackRpcRequestSent: () => {},
}));

const PARENT = threadWithHistory("parent", 1);
const OTHER = threadWithHistory("other", 1);
const ANOTHER = threadWithHistory("another", 1);
const CHILD = { ...threadWithHistory("worker", 1), subagentOf: PARENT.id };

async function quiet() {
  let seen = -1;
  await vi.waitFor(
    () => {
      const now = commitsSoFar();
      const settled = now === seen;
      seen = now;
      expect(settled).toBe(true);
    },
    { interval: 100, timeout: 15_000 },
  );
}

it("child status update re-renders the parent row no more than an unrelated thread update", async () => {
  // Relative times re-render on wall-clock ticks; only Date is frozen.
  using _clock = fakeTimers({ toFake: ["Date"], now: new Date("2026-03-18T09:00:30.000Z") });
  using _environment = installFakeEnvironment([PARENT, CHILD, OTHER]);
  await page.viewport(1400, 900);
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${PARENT.id}`] }),
  );
  await router.load();
  const container = document.createElement("div");
  container.style.cssText = "height: 900px; width: 1400px;";
  await using _app = await render(<AppRoot router={router} />, { container, router: false });
  const childRow = page.getByRole("button", { name: new RegExp(`^${CHILD.title}(,|$)`) });
  await expect.element(childRow).toBeVisible();
  const measure = async (update: () => Promise<void>) => {
    await quiet();
    startCounting();
    await update();
    await quiet();
    return stopCounting();
  };
  const unrelated = await measure(() => emitThreadShell(OTHER.id, { title: "Other renamed" }));
  const child = await measure(async () => {
    await emitThreadShell(CHILD.id, { status: "running", activeRunId: RunId.make("worker-live") });
    await expect.element(childRow).toHaveAccessibleName(/Working/);
  });
  expect(child.components.SidebarThreadRow ?? 0).toBeLessThanOrEqual(
    unrelated.components.SidebarThreadRow ?? 0,
  );
});

it("switching between unrelated threads does not re-render child rows", async () => {
  using _clock = fakeTimers({ toFake: ["Date"], now: new Date("2026-03-18T09:00:30.000Z") });
  using _environment = installFakeEnvironment([PARENT, CHILD, OTHER, ANOTHER]);
  await page.viewport(1400, 900);
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${OTHER.id}`] }),
  );
  await router.load();
  const container = document.createElement("div");
  container.style.cssText = "height: 900px; width: 1400px;";
  await using _app = await render(<AppRoot router={router} />, { container, router: false });
  const childRow = page.getByRole("button", { name: new RegExp(`^${CHILD.title}(,|$)`) });
  await expect.element(childRow).toBeVisible();
  await quiet();
  startCounting();
  await act(() =>
    router.navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: ENVIRONMENT_ID, threadId: ANOTHER.id },
    }),
  );
  await quiet();
  const report = stopCounting();
  expect(report.components.SidebarChildThreadRow ?? 0).toBe(0);
});
