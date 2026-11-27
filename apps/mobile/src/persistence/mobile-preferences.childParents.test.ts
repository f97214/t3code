import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { vi } from "vite-plus/test";

vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));
vi.mock("expo-sqlite", () => ({ openDatabaseAsync: vi.fn() }));

import * as MobileDatabase from "./mobile-database";
import * as MobilePreferences from "./mobile-preferences";
import * as MobileSecureStorage from "./mobile-secure-storage";

function makeStatefulLayer(initialRow: string | null) {
  let row = initialRow;
  const unexpected = Effect.die("unexpected cache access");
  const database = MobileDatabase.MobileDatabase.of({
    loadCache: () => unexpected,
    listCache: () => unexpected,
    saveCache: () => unexpected,
    removeCache: () => unexpected,
    clearCacheKind: () => unexpected,
    clearEnvironmentCache: () => unexpected,
    clearAllCaches: unexpected,
    inspectCaches: unexpected,
    loadPreferencesJson: Effect.sync(() =>
      row === null ? Option.none() : Option.some({ payload: row, updatedAt: 1 }),
    ),
    savePreferencesJson: (payload) =>
      Effect.sync(() => {
        row = payload;
      }),
  });
  const secureStorage = MobileSecureStorage.MobileSecureStorage.of({
    getItem: () => Effect.succeed(null),
    setItem: () => Effect.void,
    removeItem: () => Effect.void,
  });
  return MobilePreferences.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(MobileDatabase.MobileDatabase, database),
        Layer.succeed(MobileSecureStorage.MobileSecureStorage, secureStorage),
      ),
    ),
  );
}

describe("threadListCollapsedChildParentKeys", () => {
  it.effect("round-trips collapsed child parent keys", () =>
    Effect.gen(function* () {
      const store = yield* MobilePreferences.MobilePreferencesStore;
      yield* store.savePatch({
        threadListCollapsedChildParentKeys: ["env-a:thread-1", "env-b:thread-2", 7 as never],
      });
      const loaded = yield* store.load;
      expect(loaded.threadListCollapsedChildParentKeys).toEqual([
        "env-a:thread-1",
        "env-b:thread-2",
      ]);
    }).pipe(Effect.provide(makeStatefulLayer(null))),
  );

  it.effect("keeps a stored collapsed child parent key list", () =>
    Effect.gen(function* () {
      const store = yield* MobilePreferences.MobilePreferencesStore;
      const loaded = yield* store.load;
      expect(loaded.threadListCollapsedChildParentKeys).toEqual([
        "env-a:thread-1",
        "env-b:thread-2",
      ]);
    }).pipe(
      Effect.provide(
        makeStatefulLayer(
          JSON.stringify({
            threadListCollapsedChildParentKeys: ["env-a:thread-1", "env-b:thread-2"],
          }),
        ),
      ),
    ),
  );

  it.effect("drops non-string entries from a stored collapsed child parent key list", () =>
    Effect.gen(function* () {
      const store = yield* MobilePreferences.MobilePreferencesStore;
      const loaded = yield* store.load;
      expect(loaded.threadListCollapsedChildParentKeys).toEqual(["env-a:thread-1"]);
    }).pipe(
      Effect.provide(
        makeStatefulLayer(
          JSON.stringify({ threadListCollapsedChildParentKeys: ["env-a:thread-1", 7, null, {}] }),
        ),
      ),
    ),
  );

  it.effect("ignores a stored collapsed child parent key value that is not a list", () =>
    Effect.gen(function* () {
      const store = yield* MobilePreferences.MobilePreferencesStore;
      const loaded = yield* store.load;
      expect(loaded.threadListCollapsedChildParentKeys).toBeUndefined();
      expect(loaded.baseFontSize).toBe(16);
    }).pipe(
      Effect.provide(
        makeStatefulLayer(
          JSON.stringify({
            baseFontSize: 16,
            threadListCollapsedChildParentKeys: "env-a:thread-1",
          }),
        ),
      ),
    ),
  );

  it.effect("leaves collapsed child parent keys unset when the stored preferences omit them", () =>
    Effect.gen(function* () {
      const store = yield* MobilePreferences.MobilePreferencesStore;
      const loaded = yield* store.load;
      expect(loaded.threadListCollapsedChildParentKeys).toBeUndefined();
    }).pipe(Effect.provide(makeStatefulLayer(JSON.stringify({ baseFontSize: 16 })))),
  );
});
