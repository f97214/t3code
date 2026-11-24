import { describe, expect, it } from "vite-plus/test";

import { resolveLocale, resolveLocaleSelection } from "./locales.ts";

const SUPPORTED = ["en", "fr", "ja", "pt-BR", "zh", "zh-TW"];

describe("resolveLocaleSelection", () => {
  it.each([
    ["system", ["zh-TW"], SUPPORTED, "zh-TW", "zh-TW"],
    ["system", ["zh-Hant-TW"], SUPPORTED, "zh-TW", "zh-Hant-TW"],
    ["system", ["zh-HK"], SUPPORTED, "zh-TW", "zh-HK"],
    ["system", ["zh_TW"], SUPPORTED, "zh-TW", "zh-TW"],
    ["system", ["zh_HK"], SUPPORTED, "zh-TW", "zh-HK"],
    ["system", ["zh-MO", "en-US"], SUPPORTED, "zh-TW", "zh-MO"],
    ["system", ["zh-CN"], SUPPORTED, "zh", "zh-CN"],
    ["system", ["zh-Hans"], SUPPORTED, "zh", "zh-Hans"],
    ["system", ["zh"], SUPPORTED, "zh", "zh"],
    ["system", ["fr-CA"], SUPPORTED, "fr", "fr-CA"],
    ["zh-TW", ["en-US"], SUPPORTED, "zh-TW", "zh-TW"],
    // Traditional tags never fall to Simplified when zh-TW is unsupported.
    ["system", ["zh-TW", "ja"], ["en", "ja", "zh"], "ja", "ja"],
    ["system", ["zh-TW", "en-GB"], ["en", "zh"], "en", "en-GB"],
  ])(
    "saved %s with system %j gives %s and formats as %s",
    (saved, system, supported, catalog, formatting) => {
      expect(resolveLocaleSelection(saved, system, supported, "en")).toEqual({
        catalogLocale: catalog,
        formattingLocale: formatting,
      });
    },
  );

  it("resolveLocale returns the catalog locale", () => {
    expect(resolveLocale("system", ["zh-HK"], SUPPORTED, "en")).toBe("zh-TW");
  });
});
