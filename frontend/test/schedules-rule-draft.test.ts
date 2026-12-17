import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { TimeRule } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { labelFor, occurrenceWords } from "../src/views/schedules/occurrence-words";
import { type DayBar, newRule, PREVIEW_DEBOUNCE_MS, ruleProblems, setAllDay, setEndDay, setRepeat, setTimes, setWeekdays, toggleDay, untilOptions } from "../src/views/schedules/rule-draft";

const TODAY = "2026-12-16"; // a Wednesday

const rule = (patch: Partial<TimeRule> = {}): TimeRule => ({ ...newRule(TODAY), ...patch });
const bar = (patch: Partial<DayBar>): DayBar => ({ from: 960, to: 1440, rule_id: "r1", state: "on", nominal: "2026-12-18", ...patch });

beforeEach(() => setLanguage("de"));
afterEach(() => setLanguage("en"));

describe("a new rule", () => {
  it("is weekly on the weekday of today from 8:00 to 20:00", () => {
    expect(newRule(TODAY)).toMatchObject({ repeat: "weekly", every: 1, weekdays: [2], start_date: TODAY, start: "08:00", end: "20:00", end_day: 0, skip: [], add: [], album_id: "" });
  });
  it("takes the first free id of r1 to r10", () => {
    expect(newRule(TODAY, [{ id: "r1" }, { id: "r3" }]).id).toBe("r2");
    expect(newRule(TODAY, [{ id: "r1" }, { id: "r2" }]).id).toBe("r3");
  });
  it("previews 300 ms after the last change", () => {
    expect(PREVIEW_DEBOUNCE_MS).toBe(300);
  });
});

describe("setRepeat", () => {
  it("keeps every when it fits the new unit and falls back to 1 when it does not", () => {
    expect(setRepeat(rule({ every: 20 }), "monthly").every).toBe(1);
    expect(setRepeat(rule({ every: 3 }), "monthly").every).toBe(3);
    expect(setRepeat(rule({ every: 3 }), "daily").every).toBe(3);
  });
  it("to weekly takes the weekday of the start date", () => {
    const r = setRepeat(setRepeat(rule(), "daily"), "weekly");
    expect(r.weekdays).toEqual([2]);
  });
  it("to monthly takes the day of the start date and the last day above 28", () => {
    expect(setRepeat(rule({ start_date: "2026-12-16" }), "monthly")).toMatchObject({ repeat: "monthly", month_day: 16, month_week: null, month_weekday: null, weekdays: [] });
    expect(setRepeat(rule({ start_date: "2026-12-30" }), "monthly").month_day).toBe(-1);
  });
  it("to daily empties the weekdays and keeps the times and end_day", () => {
    expect(setRepeat(rule({ start: "16:00", end: "18:00", end_day: 1 }), "daily")).toMatchObject({ weekdays: [], start: "16:00", end: "18:00", end_day: 1 });
  });
});

describe("setWeekdays", () => {
  it("may leave the list empty so days can be unticked in any order", () => {
    expect(setWeekdays(rule({ weekdays: [4] }), []).rule.weekdays).toEqual([]);
  });
  it("moves the Bis day with a single weekday and says so", () => {
    const friday = rule({ weekdays: [4], start: "16:00", end: "18:00", end_day: 2 });
    const change = setWeekdays(friday, [5]);
    expect(change.rule.end_day).toBe(2);
    expect(change.say).toBe("Bis ist jetzt Montag.");
  });
  it("says nothing when more than one weekday are chosen", () => {
    expect(setWeekdays(rule({ weekdays: [4], end_day: 2 }), [4, 5]).say).toBe("");
  });
});

describe("setTimes", () => {
  it("follows the times with end_day until a day was picked and says so", () => {
    const a = setTimes(rule({ start: "08:00", end: "20:00" }), "22:00", "06:00", false);
    expect(a.rule.end_day).toBe(1);
    expect(a.say).toBe("Endet am nächsten Tag.");
    const b = setTimes(a.rule, "05:00", "06:00", false);
    expect(b.rule.end_day).toBe(0);
    expect(b.say).toBe("Endet am selben Tag.");
  });
  it("keeps saying the next day while the second edit leaves it there", () => {
    // Von and Bis are typed one after the other: after Bis the sentence under it must still read "Endet am nächsten Tag."
    const von = setTimes(rule({ start: "08:00", end: "20:00" }), "22:00", "20:00", false);
    expect(von.say).toBe("Endet am nächsten Tag.");
    const bis = setTimes(von.rule, "22:00", "06:00", false);
    expect(bis.rule.end_day).toBe(1);
    expect(bis.say).toBe("Endet am nächsten Tag.");
  });
  it("never moves a picked day", () => {
    const picked = setTimes(rule({ end_day: 3 }), "22:00", "06:00", true);
    expect(picked.rule.end_day).toBe(3);
    expect(picked.say).toBe("");
  });
});

describe("setAllDay", () => {
  it("turns a Friday 16:00 to Sunday 18:00 window into three whole days", () => {
    const on = setAllDay(rule({ weekdays: [4], start: "16:00", end: "18:00", end_day: 2 }), true);
    expect(on).toMatchObject({ start: "00:00", end: "00:00", end_day: 3 });
  });
  it("turns three whole days back into Friday 8:00 to Sunday 20:00", () => {
    const off = setAllDay(rule({ weekdays: [4], start: "00:00", end: "00:00", end_day: 3 }), false);
    expect(off).toMatchObject({ start: "08:00", end: "20:00", end_day: 2 });
  });
  it("counts at least one day and at most seven", () => {
    expect(setAllDay(rule({ start: "08:00", end: "20:00", end_day: 0 }), true).end_day).toBe(1);
    expect(setAllDay(rule({ start: "08:00", end: "20:00", end_day: 7 }), true).end_day).toBe(7);
  });
});

describe("setEndDay and untilOptions", () => {
  it("setEndDay sets the day", () => {
    expect(setEndDay(rule(), 4).end_day).toBe(4);
  });
  it("names the weekdays from the single weekday on", () => {
    const labels = untilOptions(rule({ weekdays: [4], start: "16:00", end: "18:00" })).map((o) => o.label);
    expect(labels.slice(0, 3)).toEqual(["Freitag", "Samstag", "Sonntag"]);
    expect(labels).toHaveLength(7);
  });
  it("offers a week later only while Bis is not after Von", () => {
    const options = untilOptions(rule({ weekdays: [4], start: "18:00", end: "16:00" }));
    expect(options.at(-1)).toEqual({ id: 7, label: "Freitag in einer Woche" });
  });
  it("uses the relative words with several weekdays", () => {
    const labels = untilOptions(rule({ weekdays: [4, 5], start: "16:00", end: "18:00" })).map((o) => o.label);
    expect(labels.slice(0, 3)).toEqual(["Gleicher Tag", "Nächster Tag", "2 Tage später"]);
  });
  it("names the last whole day when all day", () => {
    const one = untilOptions(rule({ weekdays: [4], start: "00:00", end: "00:00", end_day: 1 })).map((o) => o.label);
    expect(one).toHaveLength(7);
    expect(one[0]).toBe("Freitag");
    const many = untilOptions(rule({ weekdays: [4, 5], start: "00:00", end: "00:00", end_day: 1 })).map((o) => o.label);
    expect(many.slice(0, 3)).toEqual(["Nur dieser Tag", "Bis zum nächsten Tag", "Bis 2 Tage später"]);
  });
});

describe("toggleDay", () => {
  it("tap on the sunday of a weekend skips the friday", () => {
    const weekend = rule({ weekdays: [4], start: "16:00", end: "18:00", end_day: 2 });
    const sunday = toggleDay(weekend, "2026-12-20", [bar({ nominal: "2026-12-18", from: 0, to: 1080 })], TODAY);
    expect(sunday.rule.skip).toEqual(["2026-12-18"]);
    expect(sunday.say).toBe("Freitag, 18. Dezember ausgelassen.");
  });
  it("a tap on a skipped occurrence brings it back", () => {
    const r = rule({ skip: ["2026-12-18"] });
    const change = toggleDay(r, "2026-12-18", [bar({ state: "skipped" })], TODAY);
    expect(change.rule.skip).toEqual([]);
    expect(change.say).toBe("Freitag, 18. Dezember wieder dabei.");
  });
  it("a tap on an extra occurrence removes it", () => {
    const r = rule({ add: ["2026-12-18"] });
    const change = toggleDay(r, "2026-12-18", [bar({ state: "added" })], TODAY);
    expect(change.rule.add).toEqual([]);
    expect(change.say).toBe("Zusätzlicher Termin am Freitag, 18. Dezember entfernt.");
  });
  it("a tap on a free day starts an extra occurrence and clears the same date from skip", () => {
    const change = toggleDay(rule({ skip: ["2026-12-19"] }), "2026-12-19", [], TODAY);
    expect(change.rule.add).toEqual(["2026-12-19"]);
    expect(change.rule.skip).toEqual([]);
    expect(change.say).toBe("Zusätzlicher Termin am Samstag, 19. Dezember.");
  });
  it("prefers the occurrence that starts on the tapped day", () => {
    const two = [bar({ nominal: "2026-12-17", from: 0, to: 600 }), bar({ nominal: "2026-12-18", from: 960, to: 1440 })];
    expect(toggleDay(rule(), "2026-12-18", two, TODAY).rule.skip).toEqual(["2026-12-18"]);
  });
  it("does nothing on a day before today", () => {
    const r = rule();
    expect(toggleDay(r, "2026-12-15", [], TODAY)).toEqual({ rule: r, say: "" });
  });
});

describe("ruleProblems", () => {
  it("finds a weekly rule without a day, equal times, a date before the start and a start more than a year ahead", () => {
    expect(ruleProblems(rule({ weekdays: [] }), TODAY)).toContain("rule_no_days");
    expect(ruleProblems(rule({ start: "08:00", end: "08:00", end_day: 0 }), TODAY)).toContain("rule_empty");
    expect(ruleProblems(rule({ end_date: "2026-12-01" }), TODAY)).toContain("rule_dates");
    expect(ruleProblems(rule({ start_date: "2028-01-01" }), TODAY)).toContain("rule_far");
    expect(ruleProblems(rule({ start: "08:00", end: "09:00", end_day: 7 }), TODAY)).toContain("rule_too_long");
    expect(ruleProblems(rule(), TODAY)).toEqual([]);
  });
});

describe("occurrence words", () => {
  const o = { rule_id: "r1", start_date: "2026-12-16", start_time: "14:00", end_date: "2026-12-16", end_time: "18:00", all_day: false, now: false, added: false, clipped: false };
  it("writes today, tomorrow and written out days", () => {
    expect(occurrenceWords(o, TODAY)).toBe("Heute 14:00 bis 18:00");
    expect(occurrenceWords({ ...o, start_date: "2026-12-17", end_date: "2026-12-17" }, TODAY)).toBe("Morgen 14:00 bis 18:00");
    expect(occurrenceWords({ ...o, start_date: "2026-12-19", end_date: "2026-12-19" }, TODAY)).toBe("Samstag, 19. Dezember, 14:00 bis 18:00");
  });
  it("writes several days with the day of each end", () => {
    expect(occurrenceWords({ ...o, start_date: "2026-12-19", start_time: "00:00", end_date: "2026-12-20", end_time: "18:00" }, TODAY)).toBe(
      "Samstag, 19. Dezember, 0:00 bis Sonntag, 20. Dezember, 18:00",
    );
  });
  it("writes whole days and the year of another year", () => {
    expect(occurrenceWords({ ...o, start_date: "2026-12-18", start_time: "00:00", end_date: "2026-12-21", end_time: "00:00", all_day: true }, TODAY)).toBe(
      "Freitag, 18. Dezember bis Sonntag, 20. Dezember, ganztägig",
    );
    expect(occurrenceWords({ ...o, start_date: "2027-01-01", end_date: "2027-01-01" }, TODAY)).toBe("Freitag, 1. Januar 2027, 14:00 bis 18:00");
  });
  it("says Jetzt bis for the running one", () => {
    expect(occurrenceWords({ ...o, now: true }, TODAY)).toBe("Jetzt bis 18:00");
  });
});

describe("labelFor", () => {
  const weekend = rule({ weekdays: [4], start: "16:00", end: "18:00", end_day: 2 });
  it("says the state of the day and what a tap does", () => {
    expect(labelFor("2026-12-18", [bar({ from: 960, to: 1440 })], weekend)).toBe("Freitag, 18. Dezember: läuft bis Sonntag 18:00. Tippen lässt diesen Termin aus.");
    expect(labelFor("2026-12-20", [bar({ from: 0, to: 1080 })], weekend)).toBe("Sonntag, 20. Dezember: läuft seit Freitag 16:00. Tippen lässt diesen Termin aus.");
    expect(labelFor("2026-12-18", [bar({ state: "skipped" })], weekend)).toBe("Freitag, 18. Dezember: ausgelassen. Tippen nimmt ihn wieder auf.");
    expect(labelFor("2026-12-19", [], weekend)).toBe("Samstag, 19. Dezember: kein Termin. Tippen beginnt hier einen zusätzlichen Termin.");
  });
  it("names another rule's bar as another schedule", () => {
    expect(labelFor("2026-12-19", [bar({ rule_id: "r2", from: 840, to: 1080 })], weekend)).toBe(
      "Samstag, 19. Dezember: anderer Zeitplan, 14:00 bis 18:00. Tippen beginnt hier einen zusätzlichen Termin.",
    );
  });
});
