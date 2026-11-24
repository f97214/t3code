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

interface StorageState {
  readonly databaseAvailable: boolean;
  readonly row: string | null;
  readonly secureItems: Record<string, string>;
}

function makeStore(state: StorageState) {
  const databaseWrites: string[] = [];
  const secureWrites: string[] = [];
  const unavailable = new MobileDatabase.MobileDatabaseError({
    operation: "load-preferences",
    cause: "database unavailable",
  });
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
    loadPreferencesJson: state.databaseAvailable
      ? Effect.succeed(
          state.row === null ? Option.none() : Option.some({ payload: state.row, updatedAt: 1 }),
        )
      : Effect.fail(unavailable),
    savePreferencesJson: (payload) =>
      state.databaseAvailable
        ? Effect.sync(() => {
            databaseWrites.push(payload);
          })
        : Effect.fail(unavailable),
  });
  const secureStorage = MobileSecureStorage.MobileSecureStorage.of({
    getItem: (key) => Effect.succeed(state.secureItems[key] ?? null),
    setItem: (key) =>
      Effect.sync(() => {
        secureWrites.push(key);
      }),
    removeItem: () => Effect.void,
  });
  const layer = MobilePreferences.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(MobileDatabase.MobileDatabase, database),
        Layer.succeed(MobileSecureStorage.MobileSecureStorage, secureStorage),
      ),
    ),
  );
  return { layer, databaseWrites, secureWrites } as const;
}

const initializeLanguage = (state: StorageState) => {
  const store = makeStore(state);
  return MobilePreferences.MobilePreferencesStore.pipe(
    Effect.flatMap((preferences) => preferences.initializeIfEmpty({ language: "system" })),
    Effect.provide(store.layer),
    Effect.map((preferences) => ({ preferences, ...store })),
  );
};

describe("MobilePreferencesStore.initializeIfEmpty", () => {
  it.effect("writes the defaults when the database is readable and storage is empty", () =>
    Effect.gen(function* () {
      const result = yield* initializeLanguage({
        databaseAvailable: true,
        row: null,
        secureItems: {},
      });
      expect(result.preferences).toEqual({ language: "system" });
      expect(result.databaseWrites).toHaveLength(1);
    }),
  );

  it.effect("writes nothing when the database cannot be read", () =>
    Effect.gen(function* () {
      const result = yield* initializeLanguage({
        databaseAvailable: false,
        row: null,
        secureItems: {},
      });
      expect(result.preferences).toEqual({});
      expect(result.databaseWrites).toEqual([]);
      expect(result.secureWrites).toEqual([]);
    }),
  );

  it.effect("writes nothing when the stored row cannot be parsed", () =>
    Effect.gen(function* () {
      const result = yield* initializeLanguage({
        databaseAvailable: true,
        row: "{not json",
        secureItems: {},
      });
      expect(result.preferences).toEqual({});
      expect(result.databaseWrites).toEqual([]);
    }),
  );

  it.effect("keeps existing preferences without a language untouched", () =>
    Effect.gen(function* () {
      const result = yield* initializeLanguage({
        databaseAvailable: true,
        row: JSON.stringify({ baseFontSize: 16 }),
        secureItems: {},
      });
      expect(result.preferences).toEqual({ baseFontSize: 16 });
      expect(result.databaseWrites).toEqual([]);
    }),
  );
});
