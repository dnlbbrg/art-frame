import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { BatteryRuntime } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { axisX, basis, caption, chargeNote, headline, isSoon, short, sortKey, span, summary, untilText, vendorDays, whenFloor, type BatteryRow } from "../src/views/frames/battery";
import { spanText } from "../src/views/schedules/sleep-logic";

const NB = " ";
/** The model's texts keep number and unit on one line; the goldens read them with plain spaces. */
const plain = (s: string): string => s.replaceAll(NB, " ");

// Wednesday 2026-12-09 12:00, local time: every date below follows from it.
const NOW = new Date(2026, 11, 9, 12, 0).getTime();
const iso = (dayOffset: number, hour = 12): string => new Date(2026, 11, 9 + dayOffset, hour).toISOString();

const base: BatteryRuntime = {
  status: "estimate",
  reason: null,
  level: 92,
  days: null,
  low: null,
  high: null,
  capped: false,
  step: 1,
  window_days: 5.62,
  drop_points: 7,
  charged_at: null,
  charge_from: null,
  charge_to: null,
  rising_since: null,
  rising_from: null,
  last_seen: null,
  method: "theil_sen",
  missing_days: 0,
  missing_points: 0,
  bound_from: null,
};
const rt = (patch: Partial<BatteryRuntime>): BatteryRuntime => ({ ...base, ...patch });

beforeAll(() => setLanguage("de"));
afterEach(() => setLanguage("de"));

describe("battery copy: span", () => {
  const vectors = (
    JSON.parse(readFileSync(fileURLToPath(new URL("../../tests/fixtures/battery_copy_vectors.json", import.meta.url)), "utf-8")) as {
      cases: { low: number; high: number | null; lang: "de" | "en"; text: string }[];
    }
  ).cases;

  it("span rounds outward and mixes units, equal to the Python port on every vector", () => {
    expect(vectors.length).toBeGreaterThan(100);
    for (const c of vectors) expect(span(c.low, c.high, c.lang), JSON.stringify(c)).toBe(c.text);
    expect(plain(span(64.7, 86.2, "de"))).toBe("2 bis 3 Monate");
    expect(plain(span(12, 21, "de"))).toBe("12 Tage bis 3 Wochen");
  });

  it("the sleep gain wording never shows a smaller low end for a longer runtime (1 to 1500 days)", () => {
    const size: Record<string, number> = { Tag: 1, Tage: 1, Woche: 7, Wochen: 7, Monat: 30, Monate: 30 };
    let last = 0;
    for (let days = 1; days <= 1500; days++) {
      const [, n, unit] = /(\d+) (\S+)/.exec(spanText(days, null))!;
      const low = Number(n) * size[unit!]!;
      expect(low, `${days} days read "${spanText(days, null)}"`).toBeGreaterThanOrEqual(last);
      expect(low).toBeLessThanOrEqual(days);
      last = low;
    }
  });
});

describe("battery copy: sentences", () => {
  it("an estimate names the third of the month and both ends, in German and English", () => {
    const r = rt({ days: 73, low: 64.7, high: 86.2 });
    expect(plain(headline(r, 1, NOW))).toBe("Reicht etwa bis Mitte Februar 2027, 2 bis 3 Monate.");
    expect(plain(short(r, 1))).toBe("noch 2 bis 3 Monate");
    // the span never breaks across lines: only the comma and the words between the parts are plain spaces
    expect(headline(r, 1, NOW)).toContain(`2${NB}bis${NB}3${NB}Monate`);
    setLanguage("en");
    expect(plain(headline(r, 1, NOW))).toBe("Lasts until about mid February 2027, 2 to 3 months.");
    expect(plain(short(r, 1))).toBe("2 to 3 months left");
  });

  it("an estimate under two weeks names the weekday and the day", () => {
    const r = rt({ level: 18, days: 3.4, low: 3.2, high: 3.7, window_days: 8, drop_points: 27 });
    expect(plain(headline(r, 1, NOW))).toBe("Reicht noch 3 bis 4 Tage, etwa bis Samstag, 12. Dezember.");
    expect(isSoon(r)).toBe(true);
    setLanguage("en");
    expect(plain(headline(r, 1, NOW))).toBe("Lasts 3 to 4 days more, until about Saturday 12 December.");
  });

  it("at least date rounds down", () => {
    // 11 Feb 2027 reads "Anfang", which ends on the 10th: a bound on the 11th must not promise more
    const lower = rt({ status: "lower_bound", reason: "few_points", level: 87, low: 652.5, drop_points: 1, window_days: 15, method: null });
    expect(plain(headline(lower, 2, NOW))).toBe("Reicht mindestens bis Mitte September 2028.");
    expect(plain(short(lower, 2))).toBe("noch mindestens 21 Monate");
    expect(whenFloor(new Date(2027, 1, 11)).getDate()).toBe(10);
    expect(whenFloor(new Date(2027, 1, 9)).getTime()).toBe(new Date(2027, 0, 31).getTime());
    expect(whenFloor(new Date(2027, 1, 28)).getDate()).toBe(28);
    // between two and eight weeks the day itself, under two weeks the weekday too
    expect(plain(headline(rt({ status: "lower_bound", level: 18, low: 14.4 }), 1, NOW))).toBe("Reicht mindestens bis 23. Dezember.");
    expect(plain(headline(rt({ status: "lower_bound", level: 18, low: 5.2 }), 1, NOW))).toBe("Reicht mindestens bis Montag, 14. Dezember.");
  });

  it("capped reads as ceiling", () => {
    // the cautious end is the vendor ceiling for what is left (Gen 2, 80 %: 876 days)
    const ceiling = rt({ level: 80, days: 876, low: 876, high: 876, capped: true });
    expect(headline(ceiling, 2, NOW)).toBe(`Reicht bis zu 3${NB}Jahre, mehr nennt SwitchBot nicht.`);
    expect(short(ceiling, 2)).toBe(`bis zu 3${NB}Jahre`);
    // only the most likely day is cut: the cautious end still has a date
    const cut = rt({ level: 80, days: 876, low: 400, high: null, capped: true });
    expect(plain(headline(cut, 2, NOW))).toBe("Reicht mindestens bis Anfang Januar 2028. Mehr als 3 Jahre nennt SwitchBot nicht.");
    expect(plain(short(cut, 2))).toBe("noch mindestens 13 Monate");
    expect(vendorDays(1)).toBe(730);
    expect(vendorDays(null)).toBeNull();
  });

  it("collecting says what is missing and when a first bound comes", () => {
    const two = rt({ status: "collecting", level: 98, window_days: 1.51, drop_points: 2, missing_days: 1.49, missing_points: 2, method: null });
    expect(plain(headline(two, 1, NOW))).toBe("Noch zu wenig Daten für eine Prognose. Es fehlen noch 2 Tage und 2 Prozentpunkte Verbrauch.");
    expect(short(two, 1)).toBe("Prognose folgt");
    const bound = rt({ status: "collecting", level: 83, missing_days: 0, missing_points: 2, bound_from: iso(6) });
    expect(plain(headline(bound, 1, NOW))).toBe("Noch zu wenig Daten für eine Prognose. Es fehlen noch 2 Prozentpunkte Verbrauch. Eine erste Untergrenze gibt es frühestens am 15. Dezember.");
    setLanguage("en");
    expect(plain(headline(two, 1, NOW))).toBe("Not enough data for a forecast yet. Still missing 2 days and 2 percentage points of use.");
  });

  it("rising, flat, stale and unknown say why there is no number", () => {
    expect(plain(headline(rt({ status: "rising", level: 70, rising_from: 40, rising_since: iso(0, 8) }), 1, NOW))).toBe(
      "Akkustand steigt seit 8:00, von 40 % auf 70 %. Die Prognose beginnt neu, sobald er wieder sinkt.",
    );
    expect(plain(headline(rt({ status: "rising", level: 46, rising_from: null, rising_since: iso(0, 8) }), 1, NOW))).toBe(
      "Akkustand steigt seit 8:00 und liegt jetzt bei 46 %. Die Prognose beginnt neu, sobald er wieder sinkt.",
    );
    expect(plain(headline(rt({ status: "not_draining", window_days: 6.2 }), 1, NOW))).toBe("Seit 6 Tagen kein messbarer Verbrauch. Darum gibt es noch keine Prognose.");
    const stale = rt({ status: "stale", last_seen: iso(-4), low: 20 });
    expect(plain(headline(stale, 1, NOW))).toBe("Seit 4 Tagen kein neuer Akkuwert. Die Prognose ruht, bis der Rahmen sich wieder meldet. Nach dem letzten Wert reicht er mindestens bis 29. Dezember.");
    expect(plain(headline(rt({ status: "no_history" }), 1, NOW))).toBe("Noch keine Prognose. Sie beginnt, sobald Home Assistant die ersten Akkuwerte gespeichert hat.");
    expect(short(rt({ status: "no_history" }), 1)).toBe("Prognose folgt");
  });

  it("basis names what the number rests on and what it assumes", () => {
    expect(plain(basis(rt({ days: 73, low: 64.7, high: 86.2 }))!)).toBe("Schätzung aus 5 Tagen Verlauf, 7 Prozentpunkte Verbrauch. Gerechnet mit gleichmäßigem Verbrauch.");
    const charged = rt({ days: 94, low: 86.2, high: 129.2, charged_at: new Date(2026, 11, 5, 22, 24).toISOString(), charge_from: 36, charge_to: 100, window_days: 5.5, drop_points: 5 });
    expect(plain(basis(charged)!)).toBe("Schätzung aus 5 Tagen seit dem Laden am 5. Dezember, 5 Prozentpunkte Verbrauch. Gerechnet mit gleichmäßigem Verbrauch.");
    expect(plain(chargeNote(charged)!)).toBe("Am 5. Dezember stieg der Akkustand von 36 % auf 100 %.");
    const coarse = rt({ status: "lower_bound", reason: "few_points", step: 5, low: 141.5, window_days: 14.9, drop_points: 5 });
    expect(plain(basis(coarse)!)).toBe(
      "Schätzung aus 14 Tagen Verlauf, 5 Prozentpunkte Verbrauch. Gerechnet mit gleichmäßigem Verbrauch. Für eine Spanne braucht es 20 Prozentpunkte. Der Rahmen meldet den Akku in Schritten von 5 %.",
    );
    expect(basis(rt({ status: "collecting" }))).toBeNull();
    setLanguage("en");
    expect(plain(basis(rt({ days: 73, low: 64.7, high: 86.2 }))!)).toBe("Estimate from 5 days of history, 7 percentage points used. Assumes an even drain.");
  });

  it("the caption of a freshly charged frame leads with the charge", () => {
    const fresh = rt({ status: "collecting", level: 100, charged_at: new Date(2026, 11, 8, 9, 0).toISOString(), charge_from: 24, charge_to: 100, missing_days: 1.9, missing_points: 4 });
    expect(plain(caption(fresh, 1, NOW)).startsWith("Am 8. Dezember stieg der Akkustand von 24 % auf 100 %. Noch zu wenig Daten")).toBe(true);
  });
});

describe("battery overview: order, summary and axis", () => {
  const row = (name: string, runtime: BatteryRuntime, gen: number | null = 1): BatteryRow => ({ deviceId: name, name, gen, level: runtime.level, runtime });
  const soon = rt({ level: 19, days: 3.65, low: 3.56, high: 3.8 });
  const later = rt({ days: 68, low: 66.36, high: 71.28 });
  const bound = rt({ status: "lower_bound", reason: "few_points", level: 85, low: 637.5 });
  const unknown = rt({ status: "collecting", level: 100 });

  it("summary names the frame to charge first", () => {
    const text = plain(summary([row("Flur", later), row("Küche", soon)], NOW));
    expect(text.startsWith("Als Nächstes laden: Küche. Der Akku reicht noch 3 bis 4 Tage, etwa bis ")).toBe(true);
    expect(text).toContain(" Danach Flur, etwa bis ");
    // nothing under a week: the first frame still comes first, without a warning
    expect(plain(summary([row("Flur", later), row("Bad", bound)], NOW)).startsWith("In der nächsten Woche wird kein Akku leer. Als Erstes Flur, etwa bis ")).toBe(true);
    setLanguage("en");
    expect(plain(summary([row("Hall", soon)], NOW)).startsWith("Charge next: Hall. The battery lasts 3 to 4 days more, until about ")).toBe(true);
  });

  it("unknown frames are listed last and named", () => {
    const text = plain(summary([row("Neu", unknown), row("Flur", later), row("Bad", bound), row("Dach", unknown)], NOW));
    expect(text.endsWith("Für Neu und Dach gibt es noch keine Prognose.")).toBe(true);
    expect(text.indexOf("Flur")).toBeLessThan(text.indexOf("Bad"));
    expect(sortKey(unknown)).toBe(Infinity);
    expect(sortKey(null)).toBe(Infinity);
    expect(plain(summary([row("Neu", unknown)], NOW))).toBe("Noch für keinen Rahmen gibt es eine Prognose.");
  });

  it("a lower bound or a held bound under a week warns, sorts and leads the summary", () => {
    const wideRange = rt({ status: "lower_bound", reason: "wide_range", level: 9, low: 3 });
    const stale = rt({ status: "stale", level: 9, low: 0.25, last_seen: iso(-3) });
    for (const r of [wideRange, stale]) {
      expect(isSoon(r)).toBe(true);
      expect(sortKey(r)).toBe(r.low);
    }
    expect(isSoon(rt({ status: "stale", low: 20 }))).toBe(false);
    expect(isSoon(rt({ status: "stale", low: null }))).toBe(false);
    expect(plain(untilText(stale, 1, NOW)!)).toBe("mindestens bis Mittwoch, 9. Dezember");

    const text = plain(summary([row("Flur", later), row("Küche", wideRange)], NOW));
    expect(text.startsWith("Als Nächstes laden: Küche. Der Akku reicht noch mindestens 3 Tage, mindestens bis Samstag, 12. Dezember.")).toBe(true);
    const held = plain(summary([row("Flur", later), row("Bad", stale)], NOW));
    expect(held.startsWith("Als Nächstes laden: Bad. Der Akku reicht noch mindestens 1 Tag, mindestens bis Mittwoch, 9. Dezember.")).toBe(true);
    expect(held).not.toContain("keine Prognose");
    expect(held).not.toContain("kein Akku leer");
  });

  it("a bound reads as at least until and a cap as the cap", () => {
    expect(plain(untilText(bound, 2, NOW)!)).toBe("mindestens bis Ende August 2028");
    expect(untilText(rt({ level: 80, days: 876, low: 876, high: 876, capped: true }), 2, NOW)).toBe(`bis zu 3${NB}Jahre`);
    expect(untilText(unknown, 1, NOW)).toBeNull();
  });

  it("axis puts one week at the same width as the years after", () => {
    expect(axisX(0)).toBe(0);
    expect(axisX(1095)).toBe(1);
    expect(axisX(5000)).toBe(1);
    // the first week gets about as much room as the second and third year together
    const week = axisX(7) - axisX(0);
    const years = axisX(1095) - axisX(365);
    expect(week).toBeGreaterThan(years);
    expect(week / years).toBeLessThan(2.5);
    expect(axisX(30.44)).toBeGreaterThan(axisX(7));
  });
});
