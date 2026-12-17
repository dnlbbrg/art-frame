import { describe, expect, it } from "vitest";
import type { SleepPlan } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import "../src/views/schedules/strings";
import { daysPhrase, mergeSpans, parseTime, planSentence, sleepWindowSpans, spanText, type Names } from "../src/views/schedules/sleep-logic";

setLanguage("de", "24");

const names: Names = { frame: (id) => id, place: (id) => id, rotation: (id) => id };
const plan = (days: number[], start: string, end: string): SleepPlan => ({
  id: "s1",
  name: null,
  origin_rotation_id: null,
  target_type: "home",
  target_id: null,
  windows: [{ days, start, end }],
  enabled: true,
});

describe("parseTime", () => {
  it.each([
    ["7", "07:00"],
    ["730", "07:30"],
    ["22.30", "22:30"],
  ])("reads %s as %s", (raw, out) => expect(parseTime(raw)).toBe(out));
  it.each(["", "abc", "25:00", "7:60", "24:00"])("rejects %s", (raw) => expect(parseTime(raw)).toBeNull());
});

describe("days phrase", () => {
  it("names the common sets", () => {
    expect(daysPhrase([0, 1, 2, 3, 4, 5, 6], true)).toBe("Jede Nacht");
    expect(daysPhrase([0, 1, 2, 3, 4], false)).toBe("Werktags");
    expect(daysPhrase([5, 6], false)).toBe("Am Wochenende");
  });
  it("spans a run of days and lists the rest", () => {
    expect(daysPhrase([0, 1, 2], false)).toContain("Montag");
    expect(daysPhrase([0, 2, 4], false)).toMatch(/^Montags/);
  });
});

describe("plan sentence", () => {
  it("writes one sentence per window", () => {
    expect(planSentence(plan([0, 1, 2, 3, 4, 5, 6], "22:00", "07:00"), names)).toBe("Jede Nacht von 22:00 bis 7:00 ruhen alle Rahmen.");
  });
  it("puts a whole day in the day word order", () => {
    expect(planSentence(plan([5, 6], "00:00", "00:00"), names)).toBe("Am Wochenende ruhen alle Rahmen den ganzen Tag.");
  });
});

describe("spans", () => {
  it("splits a night over midnight and takes a whole day as 24 hours", () => {
    expect(sleepWindowSpans({ days: [0], start: "22:00", end: "07:00" }, 0)).toEqual([{ start: 1320, end: 1440 }]);
    expect(sleepWindowSpans({ days: [0], start: "22:00", end: "07:00" }, 1)).toEqual([{ start: 0, end: 420 }]);
    expect(sleepWindowSpans({ days: [2], start: "00:00", end: "00:00" }, 2)).toEqual([{ start: 0, end: 1440 }]);
  });
  it("merges overlapping spans", () => {
    expect(
      mergeSpans([
        { start: 0, end: 60 },
        { start: 30, end: 120 },
        { start: 200, end: 210 },
      ]),
    ).toEqual([
      { start: 0, end: 120 },
      { start: 200, end: 210 },
    ]);
  });
  it("stays in the finer unit when the low end would be one coarse unit", () => {
    expect(spanText(58, null)).toContain("Wochen");
  });
});
