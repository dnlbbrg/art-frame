import { beforeAll, describe, expect, it } from "vitest";
import { setLanguage, t } from "../src/i18n";

/** "meist 10 bis 52 s" under the timer of a delivery card: the range breaks after its first word at most, never between a number and its unit. */
describe("the usual range of a delivery", () => {
  beforeAll(() => setLanguage("de", "24"));

  it("holds the figures and the unit together in German, the only space that may break is after 'meist'", () => {
    expect(t("delivery.usually", { min: 10, max: 52 })).toBe("meist 10\u00a0bis\u00a052\u00a0s");
  });

  it("holds the figures and the unit together in English", () => {
    setLanguage("en", "24");
    expect(t("delivery.usually", { min: 10, max: 52 })).toBe("usually 10\u00a0to\u00a052\u00a0s");
    setLanguage("de", "24");
  });

  it("has no plain space left between the figures, 'bis' and the unit, whatever the upper figure", () => {
    for (const max of [14, 52, 120]) expect(t("delivery.usually", { min: 10, max }).replace(/^\S+ /, "")).not.toMatch(/ /);
  });
});
