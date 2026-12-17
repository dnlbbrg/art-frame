import { afterEach, describe, expect, it, vi } from "vitest";
import { formatClock, formatNumber, t } from "../src/i18n";
import { dateFormat, listFormat, numberFormat, pluralRules } from "../src/i18n/intl";

describe("shared Intl formatters", () => {
  afterEach(() => vi.restoreAllMocks());

  it("gives the same formatter for the same locale and options, another for another", () => {
    expect(dateFormat("de", { weekday: "long" })).toBe(dateFormat("de", { weekday: "long" }));
    expect(dateFormat("de", { weekday: "long" })).not.toBe(dateFormat("en", { weekday: "long" }));
    expect(dateFormat("de", { weekday: "long" })).not.toBe(dateFormat("de", { weekday: "short" }));
    expect(numberFormat("de")).toBe(numberFormat("de"));
    expect(pluralRules("en")).toBe(pluralRules("en"));
    expect(listFormat("de", { type: "conjunction" })).toBe(listFormat("de", { type: "conjunction" }));
  });

  it("formats like a fresh formatter would", () => {
    const at = Date.UTC(2024, 5, 3, 12);
    expect(dateFormat("de", { weekday: "long", timeZone: "UTC" }).format(at)).toBe(new Intl.DateTimeFormat("de", { weekday: "long", timeZone: "UTC" }).format(at));
    expect(listFormat("en", { type: "conjunction" }).format(["a", "b", "c"])).toBe("a, b, and c");
  });

  it("clock, number and plural text build no formatter per call", () => {
    const dates = vi.spyOn(Intl, "DateTimeFormat");
    const numbers = vi.spyOn(Intl, "NumberFormat");
    const plurals = vi.spyOn(Intl, "PluralRules");
    for (let n = 0; n < 50; n++) {
      formatClock(Date.UTC(2024, 5, 3, n % 24));
      formatNumber(1840 + n);
      t("ago.minutes", { n });
    }
    // one for the clock, one that says whether the locale writes AM and PM
    expect(dates.mock.calls.length).toBeLessThanOrEqual(2);
    expect(numbers.mock.calls.length).toBeLessThanOrEqual(1);
    expect(plurals.mock.calls.length).toBeLessThanOrEqual(1);
  });
});
