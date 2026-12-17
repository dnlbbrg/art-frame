import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Rotation, TimeRule } from "../src/api/contract";
import { setLanguage, t } from "../src/i18n";
import { presetRow, showsSentence } from "../src/views/frames/shows-logic";
import { everyWords, intervalLabel, intervalWords } from "../src/views/schedules/describe";
import { intervalWording } from "../src/views/schedules/logic";
import "../src/views/schedules/strings";
import { rulePhrase } from "../src/views/schedules/rules-logic";
import { everyPhrase, rowLine, slideshowSentence, type SentenceContext } from "../src/views/schedules/slideshow-sentence";

const TODAY = "2026-12-16";

const rule = (patch: Partial<TimeRule>): TimeRule => ({
  id: "r1",
  repeat: "weekly",
  every: 1,
  weekdays: [],
  month_day: null,
  month_week: null,
  month_weekday: null,
  start_date: "2026-12-16",
  end_date: null,
  start: "08:00",
  end: "20:00",
  end_day: 0,
  skip: [],
  add: [],
  album_id: "",
  ...patch,
});

/** Two rules of one slideshow: Kim every second weekend, and every Wednesday afternoon. */
const KIM = rule({ id: "kim", every: 2, weekdays: [4], start_date: "2026-12-19", start: "16:00", end: "18:00", end_day: 2 });
const WED = rule({ id: "wed", weekdays: [2], start: "14:00", end: "18:00" });

const long = (r: TimeRule, today = TODAY): string => rulePhrase(r, today, "long");
const short = (r: TimeRule, today = TODAY): string => rulePhrase(r, today, "short");

beforeEach(() => setLanguage("de"));
afterEach(() => setLanguage("en"));

describe("the sentence of a time rule, long form (the rule card head)", () => {
  it.each([
    ["example 1, Kim every second weekend", KIM, "Jede 2. Woche von Freitag 16:00 bis Sonntag 18:00, ab 19. Dezember 2026"],
    ["example 1, every Wednesday afternoon", WED, "Jeden Mittwoch von 14:00 bis 18:00"],
    [
      "example 2, albums take turns (first)",
      rule({ repeat: "daily", every: 6, start_date: "2027-01-01", start: "00:00", end: "00:00", end_day: 3 }),
      "Alle 6 Tage ganztägig für 3 Tage, ab 1. Januar 2027",
    ],
    [
      "example 2, albums take turns (second)",
      rule({ repeat: "daily", every: 6, start_date: "2027-01-04", start: "00:00", end: "00:00", end_day: 3 }),
      "Alle 6 Tage ganztägig für 3 Tage, ab 4. Januar 2027",
    ],
    ["example 3, every weekday 7 to 9", rule({ weekdays: [0, 1, 2, 3, 4], start: "07:00", end: "09:00" }), "Werktags von 7:00 bis 9:00"],
    [
      "example 4, the first Sunday of the month",
      rule({ repeat: "monthly", month_week: 1, month_weekday: 6, start_date: "2027-01-01", start: "00:00", end: "00:00", end_day: 1 }),
      "Jeden ersten Sonntag im Monat ganztägig, ab 1. Januar 2027",
    ],
    [
      "example 5, a holiday stay",
      rule({ repeat: "daily", start_date: "2027-07-19", end_date: "2027-08-01", start: "00:00", end: "00:00", end_day: 1 }),
      "Jeden Tag ganztägig, vom 19. Juli bis zum 1. August 2027",
    ],
    ["example 6, nights", rule({ repeat: "daily", start: "22:00", end: "06:00", end_day: 1 }), "Täglich von 22:00 bis 6:00"],
  ])("%s", (_name, r, sentence) => expect(long(r)).toBe(sentence));

  it("keeps a skipped and an added date of the January swap after the date clause", () => {
    expect(long({ ...KIM, skip: ["2027-01-15"], add: ["2027-01-22"] })).toBe(
      "Jede 2. Woche von Freitag 16:00 bis Sonntag 18:00, ab 19. Dezember 2026, außer am 15. Januar 2027, zusätzlich am 22. Januar 2027",
    );
  });

  it("counts several exceptions instead of listing them, and writes the year only when it is not today's", () => {
    expect(long({ ...WED, skip: ["2026-12-23", "2026-12-30"], add: ["2026-12-24"] })).toBe("Jeden Mittwoch von 14:00 bis 18:00, außer an 2 Tagen, zusätzlich am 24. Dezember");
  });

  it("names only exceptions that have an effect and whose date is today or later", () => {
    const withExceptions = { ...WED, skip: ["2026-12-09", "2026-12-23"], add: ["2027-01-22"] };
    expect(long(withExceptions)).toBe("Jeden Mittwoch von 14:00 bis 18:00, außer am 23. Dezember, zusätzlich am 22. Januar 2027");
    expect(rulePhrase(withExceptions, TODAY, "long", { inert_skip: ["2026-12-23"], inert_add: ["2027-01-22"] })).toBe("Jeden Mittwoch von 14:00 bis 18:00");
  });

  it("shows the counting date of a rule that repeats every n weeks also after it has passed, and 'bis zum' for an end date", () => {
    expect(long(KIM, "2026-12-20")).toBe("Jede 2. Woche von Freitag 16:00 bis Sonntag 18:00, ab 19. Dezember 2026");
    expect(long({ ...WED, end_date: "2027-03-31" })).toBe("Jeden Mittwoch von 14:00 bis 18:00, bis zum 31. März 2027");
  });

  it("writes the year of a date range on both dates when they differ", () => {
    expect(long(rule({ repeat: "daily", start_date: "2026-12-28", end_date: "2027-01-05", start: "00:00", end: "00:00", end_day: 1 }))).toBe(
      "Jeden Tag ganztägig, vom 28. Dezember 2026 bis zum 5. Januar 2027",
    );
  });
});

describe("the repeat and time parts of the table", () => {
  it.each([
    ["Jeden Mittwoch von 14:00 bis 18:00", WED],
    ["Jede Woche von Freitag 16:00 bis Sonntag 18:00", rule({ weekdays: [4], start: "16:00", end: "18:00", end_day: 2 })],
    ["Jede 2. Woche am Montag und Donnerstag von 7:00 bis 9:00, ab 16. Dezember 2026", rule({ every: 2, weekdays: [0, 3], start: "07:00", end: "09:00" })],
    ["Jede 2. Woche jeden Tag ganztägig, ab 16. Dezember 2026", rule({ every: 2, weekdays: [0, 1, 2, 3, 4, 5, 6], start: "00:00", end: "00:00", end_day: 1 })],
    ["Jeden Freitag von 22:00 bis 6:00", rule({ weekdays: [4], start: "22:00", end: "06:00", end_day: 1 })],
    ["Jeden Montag und Donnerstag ab 16:00 für 2 Tage und 2 Stunden", rule({ weekdays: [0, 3], start: "16:00", end: "18:00", end_day: 2 })],
    ["Jede Woche von Montag bis Sonntag ganztägig", rule({ weekdays: [0], start: "00:00", end: "00:00", end_day: 7 })],
    ["Jeden Monat am 15. von 18:00 bis 22:00", rule({ repeat: "monthly", month_day: 15, start: "18:00", end: "22:00" })],
    ["Alle 3 Tage ganztägig für 3 Tage, ab 16. Dezember 2026", rule({ repeat: "daily", every: 3, start: "00:00", end: "00:00", end_day: 3 })],
  ])("%s", (sentence, r) => expect(long(r)).toBe(sentence));

  it.each([
    ["every day when a weekly rule counts all seven days", rule({ weekdays: [0, 1, 2, 3, 4, 5, 6], start: "00:00", end: "00:00", end_day: 1 }), "Jeden Tag ganztägig"],
    ["the weekend", rule({ weekdays: [5, 6], start: "10:00", end: "18:00" }), "Am Wochenende von 10:00 bis 18:00"],
    ["three weekdays with a comma and an und", rule({ weekdays: [0, 2, 4], start: "07:00", end: "09:00" }), "Jeden Montag, Mittwoch und Freitag von 7:00 bis 9:00"],
    ["every n weeks on the weekend", rule({ every: 3, weekdays: [5, 6], start: "10:00", end: "18:00" }), "Jede 3. Woche am Wochenende von 10:00 bis 18:00, ab 16. Dezember 2026"],
    ["every n weeks on weekdays", rule({ every: 2, weekdays: [0, 1, 2, 3, 4], start: "07:00", end: "09:00" }), "Jede 2. Woche werktags von 7:00 bis 9:00, ab 16. Dezember 2026"],
    ["a span of seven days names the weekday that follows", rule({ weekdays: [4], start: "16:00", end: "12:00", end_day: 7 }), "Jede Woche von Freitag 16:00 bis zum Freitag darauf 12:00"],
    ["a night that ends the next morning is no span", rule({ weekdays: [4], start: "22:00", end: "06:00", end_day: 1 }), "Jeden Freitag von 22:00 bis 6:00"],
    ["a window into the next day on several weekdays", rule({ weekdays: [0, 3], start: "16:00", end: "18:00", end_day: 1 }), "Jeden Montag und Donnerstag von 16:00 bis 18:00 am nächsten Tag"],
    ["a single weekday into the next afternoon is a span", rule({ weekdays: [4], start: "16:00", end: "18:00", end_day: 1 }), "Jede Woche von Freitag 16:00 bis Samstag 18:00"],
    ["whole days on one weekday name the last whole day", rule({ weekdays: [4], start: "00:00", end: "00:00", end_day: 3 }), "Jede Woche von Freitag bis Sonntag ganztägig"],
    [
      "the duration lists days, hours and minutes with a comma and an und",
      rule({ weekdays: [0, 3], start: "16:00", end: "00:30", end_day: 2 }),
      "Jeden Montag und Donnerstag ab 16:00 für 1 Tag, 8 Stunden und 30 Minuten",
    ],
    ["the duration of whole days only", rule({ repeat: "daily", start: "16:00", end: "16:00", end_day: 3 }), "Täglich ab 16:00 für 3 Tage"],
    ["every n days", rule({ repeat: "daily", every: 3, start: "07:00", end: "09:00" }), "Alle 3 Tage von 7:00 bis 9:00, ab 16. Dezember 2026"],
    ["monthly on the last day", rule({ repeat: "monthly", month_day: -1, start: "00:00", end: "00:00", end_day: 1 }), "Jeden Monat am letzten Tag ganztägig"],
    ["every n months on a day", rule({ repeat: "monthly", every: 2, month_day: 5, start: "18:00", end: "22:00" }), "Alle 2 Monate am 5. von 18:00 bis 22:00, ab 16. Dezember 2026"],
    [
      "every n months on a weekday",
      rule({ repeat: "monthly", every: 3, month_week: 2, month_weekday: 5, start: "10:00", end: "12:00" }),
      "Alle 3 Monate am zweiten Samstag von 10:00 bis 12:00, ab 16. Dezember 2026",
    ],
    ["the last weekday of a month", rule({ repeat: "monthly", month_week: -1, month_weekday: 4, start: "10:00", end: "12:00" }), "Jeden letzten Freitag im Monat von 10:00 bis 12:00"],
  ])("%s", (_name, r, sentence) => expect(long(r)).toBe(sentence));

  it("puts no comma into a rule phrase of the short form, only a list may carry its own", () => {
    for (const r of [KIM, WED, { ...WED, skip: ["2026-12-23"], end_date: "2027-02-01" }, rule({ weekdays: [0, 3], start: "16:00", end: "18:00", end_day: 2 })]) expect(short(r)).not.toContain(",");
    expect(short(rule({ weekdays: [0, 2, 4], start: "07:00", end: "09:00" }))).toBe("jeden Montag, Mittwoch und Freitag von 7:00 bis 9:00");
    for (const r of [KIM, WED, rule({ weekdays: [0, 2, 4], start: "07:00", end: "09:00", skip: ["2027-01-05"] })]) expect(long(r) + short(r)).not.toMatch(/, und|und,/);
  });
});

describe("the sentence of a time rule, short form (inside the slideshow sentence and the list row)", () => {
  it("starts in lower case and names 'ab' only for a start date still ahead", () => {
    expect(short(KIM)).toBe("jede 2. Woche von Freitag 16:00 bis Sonntag 18:00 ab 19. Dezember 2026");
    expect(short(KIM, "2026-12-20")).toBe("jede 2. Woche von Freitag 16:00 bis Sonntag 18:00");
    expect(short(WED)).toBe("jeden Mittwoch von 14:00 bis 18:00");
  });

  it("says 'mit Ausnahmen' only for an exception that has an effect", () => {
    const swapped = { ...KIM, skip: ["2027-01-15"], add: ["2027-01-22"] };
    expect(short(swapped, "2026-12-20")).toBe("jede 2. Woche von Freitag 16:00 bis Sonntag 18:00 mit Ausnahmen");
    expect(rulePhrase(swapped, "2026-12-20", "short", { inert_skip: ["2027-01-15"], inert_add: ["2027-01-22"] })).toBe("jede 2. Woche von Freitag 16:00 bis Sonntag 18:00");
    expect(short({ ...WED, skip: ["2026-12-09"] })).toBe("jeden Mittwoch von 14:00 bis 18:00");
  });

  it("puts the end date before 'mit Ausnahmen' and writes 'vom bis zum' with a start still ahead", () => {
    const stay = rule({ repeat: "daily", start_date: "2027-07-19", end_date: "2027-08-01", start: "00:00", end: "00:00", end_day: 1 });
    expect(short(stay)).toBe("jeden Tag ganztägig vom 19. Juli bis zum 1. August 2027");
    expect(short({ ...WED, end_date: "2027-03-31", skip: ["2026-12-23"] })).toBe("jeden Mittwoch von 14:00 bis 18:00 bis zum 31. März 2027 mit Ausnahmen");
  });
});

describe("english sentences of a time rule", () => {
  beforeEach(() => setLanguage("en"));

  it.each([
    ["every n weeks over a weekend", KIM, "Every 2 weeks from Friday 4:00 PM to Sunday 6:00 PM, from 19 December 2026"],
    ["a weekday", WED, "Every Wednesday from 2:00 PM to 6:00 PM"],
    ["weekdays", rule({ weekdays: [0, 1, 2, 3, 4], start: "07:00", end: "09:00" }), "On weekdays from 7:00 AM to 9:00 AM"],
    ["a duration of days and hours", rule({ weekdays: [0, 3], start: "16:00", end: "18:00", end_day: 2 }), "Every Monday and Thursday from 4:00 PM for 2 days and 2 hours"],
    [
      "every n months on the last weekday",
      rule({ repeat: "monthly", every: 2, month_week: -1, month_weekday: 4, start: "10:00", end: "12:00" }),
      "Every 2 months on the last Friday from 10:00 AM to 12:00 PM, from 16 December 2026",
    ],
    ["a holiday stay", rule({ repeat: "daily", start_date: "2027-07-19", end_date: "2027-08-01", start: "00:00", end: "00:00", end_day: 1 }), "Every day all day, from 19 July to 1 August 2027"],
    [
      "a skipped and an added date",
      { ...KIM, skip: ["2027-01-15"], add: ["2027-01-22"] },
      "Every 2 weeks from Friday 4:00 PM to Sunday 6:00 PM, from 19 December 2026, except on 15 January 2027, also on 22 January 2027",
    ],
    ["several exceptions counted", { ...WED, skip: ["2026-12-23", "2026-12-30"], add: ["2026-12-24", "2026-12-31"] }, "Every Wednesday from 2:00 PM to 6:00 PM, except on 2 days, also on 2 days"],
  ])("%s", (_name, r, sentence) => expect(long(r)).toBe(sentence));

  it("writes the short form in lower case with 'with exceptions'", () => {
    expect(short({ ...WED, skip: ["2026-12-23"] })).toBe("every Wednesday from 2:00 PM to 6:00 PM with exceptions");
  });
});

describe("how often, in a sentence", () => {
  it.each([
    [15, "alle 15 Minuten"],
    [30, "alle 30 Minuten"],
    [60, "stündlich"],
    [180, "alle 3 Stunden"],
    [360, "alle 6 Stunden"],
    [720, "alle 12 Stunden"],
    [1440, "einmal am Tag"],
    [4320, "alle 3 Tage"],
    [10080, "einmal pro Woche"],
    [90, "alle 90 Minuten"],
    [120, "alle 2 Stunden"],
    [1500, "alle 25 Stunden"],
  ])("%i minutes read as %s", (minutes, words) => expect(everyPhrase(minutes)).toBe(words));

  it("never reads a whole number of days above one day as once a day", () => {
    expect(everyPhrase(2880)).toBe("alle 2 Tage");
    expect(everyPhrase(2880)).not.toMatch(/einmal am Tag/);
    setLanguage("en");
    expect(everyPhrase(2880)).toBe("every 2 days");
    expect(everyPhrase(1440)).toBe("once a day");
  });
});

describe("the slideshow sentence", () => {
  const names = { persons: { "person.kim": "Kim" }, entities: { "input_boolean.gaestemodus": { name: "Gästemodus", on_label: "an", off_label: "aus" } } };
  const ctx = (patch: Partial<SentenceContext> = {}): SentenceContext => ({ today: TODAY, source: "dem Album Kinderzimmer", albumsOf: () => "dem Album Kim", names, ...patch });
  const slideshow = (patch: Partial<Rotation>): Pick<Rotation, "interval_minutes" | "order" | "source" | "rules" | "outside" | "conditions"> => ({
    interval_minutes: 60,
    order: "shuffle",
    source: "albums",
    rules: [KIM, WED],
    outside: "hold",
    conditions: [],
    ...patch,
  });

  it("joins how often, the rules of example 1 and the start date that is still ahead", () => {
    expect(slideshowSentence(slideshow({}), ctx())).toBe(
      "Wechselt stündlich zu einem zufälligen Bild aus dem Album Kinderzimmer, jede 2. Woche von Freitag 16:00 bis Sonntag 18:00 ab 19. Dezember 2026 und jeden Mittwoch von 14:00 bis 18:00.",
    );
  });

  it("drops the start date once it has passed", () => {
    expect(slideshowSentence(slideshow({}), ctx({ today: "2026-12-20" }))).toBe(
      "Wechselt stündlich zu einem zufälligen Bild aus dem Album Kinderzimmer, jede 2. Woche von Freitag 16:00 bis Sonntag 18:00 und jeden Mittwoch von 14:00 bis 18:00.",
    );
  });

  it("names the January swap as 'mit Ausnahmen' and changes back when the dates are inert", () => {
    const swapped = slideshow({ rules: [{ ...KIM, skip: ["2027-01-15"], add: ["2027-01-22"] }, WED] });
    expect(slideshowSentence(swapped, ctx({ today: "2026-12-20" }))).toBe(
      "Wechselt stündlich zu einem zufälligen Bild aus dem Album Kinderzimmer, jede 2. Woche von Freitag 16:00 bis Sonntag 18:00 mit Ausnahmen und jeden Mittwoch von 14:00 bis 18:00.",
    );
    const inert = { kim: { inert_skip: ["2027-01-15"], inert_add: ["2027-01-22"] } };
    expect(slideshowSentence(swapped, ctx({ today: "2026-12-20", inert }))).not.toContain("mit Ausnahmen");
  });

  it("ends with the condition: a rule and 'solange jemand zu Hause ist'", () => {
    const office = slideshow({
      interval_minutes: 180,
      order: "sequential",
      rules: [rule({ weekdays: [0, 1, 2, 3, 4], start: "07:00", end: "09:00" })],
      conditions: [{ kind: "presence", entity_id: null, persons: [], state: "home" }],
    });
    expect(slideshowSentence(office, ctx({ source: "dem Album Büro" }))).toBe("Wechselt alle 3 Stunden zum nächsten Bild aus dem Album Büro, werktags von 7:00 bis 9:00, solange jemand zu Hause ist.");
  });

  it("needs no rule for a condition", () => {
    const guest = slideshow({ interval_minutes: 1440, rules: [], conditions: [{ kind: "entity", entity_id: "input_boolean.gaestemodus", persons: [], state: "off" }] });
    expect(slideshowSentence(guest, ctx({ source: "der ganzen Bibliothek" }))).toBe("Wechselt einmal am Tag zu einem zufälligen Bild aus der ganzen Bibliothek, solange Gästemodus aus ist.");
  });

  it("gives the rules with an own album a second sentence when the slideshow runs outside its times", () => {
    const kim = { ...KIM, album_id: "album-kim" };
    expect(slideshowSentence(slideshow({ rules: [kim], outside: "source" }), ctx({ today: "2026-12-20", source: "dem Album Familie" }))).toBe(
      "Wechselt stündlich zu einem zufälligen Bild aus dem Album Familie. Nach Zeitplan aus dem Album Kim: jede 2. Woche von Freitag 16:00 bis Sonntag 18:00.",
    );
  });

  it("names the rules without an album in the first sentence and counts three or more", () => {
    const kim = { ...KIM, album_id: "album-kim" };
    expect(slideshowSentence(slideshow({ rules: [kim, WED], outside: "source" }), ctx({ today: "2026-12-20", source: "dem Album Familie" }))).toBe(
      "Wechselt stündlich zu einem zufälligen Bild aus dem Album Familie, jeden Mittwoch von 14:00 bis 18:00. Nach Zeitplan aus dem Album Kim: jede 2. Woche von Freitag 16:00 bis Sonntag 18:00.",
    );
    const three = slideshow({ rules: [KIM, WED, rule({ weekdays: [0], start: "07:00", end: "08:00" })] });
    expect(slideshowSentence(three, ctx())).toBe("Wechselt stündlich zu einem zufälligen Bild aus dem Album Kinderzimmer, nach 3 Zeitplänen.");
    const own = three.rules.map((r) => ({ ...r, album_id: "album-kim" }));
    expect(slideshowSentence({ ...three, rules: own, outside: "source" }, ctx())).toBe(
      "Wechselt stündlich zu einem zufälligen Bild aus dem Album Kinderzimmer. Nach Zeitplan aus dem Album Kim: 3 Zeitpläne.",
    );
  });

  it("says a new picture every 3 days with no rule (example 2)", () => {
    expect(slideshowSentence(slideshow({ interval_minutes: 4320, rules: [] }), ctx({ source: "dem Album Familie" }))).toBe("Wechselt alle 3 Tage zu einem zufälligen Bild aus dem Album Familie.");
  });

  it("ends a holiday stay with its date range (example 5)", () => {
    const stay = rule({ repeat: "daily", start_date: "2027-07-19", end_date: "2027-08-01", start: "00:00", end: "00:00", end_day: 1 });
    expect(slideshowSentence(slideshow({ interval_minutes: 1440, rules: [stay] }), ctx({ source: "dem Album Familie" }))).toBe(
      "Wechselt einmal am Tag zu einem zufälligen Bild aus dem Album Familie, jeden Tag ganztägig vom 19. Juli bis zum 1. August 2027.",
    );
  });

  it("steps a frame's own pictures forward", () => {
    expect(slideshowSentence(slideshow({ source: "frame", rules: [WED] }), ctx())).toBe("Schaltet stündlich zum nächsten Bild auf dem Rahmen weiter, jeden Mittwoch von 14:00 bis 18:00.");
  });

  it("reads in English with 'every 2 days' for 48 hours", () => {
    setLanguage("en");
    const en = slideshowSentence(slideshow({ interval_minutes: 2880, rules: [WED] }), ctx({ source: "the album Family" }));
    expect(en).toBe("Changes every 2 days to a random picture from the album Family, every Wednesday from 2:00 PM to 6:00 PM.");
  });

  it("is the first line of a list row without the source and the final period", () => {
    expect(rowLine(slideshow({}), ctx({ today: "2026-12-20" }))).toBe("Wechselt stündlich, jede 2. Woche von Freitag 16:00 bis Sonntag 18:00 und jeden Mittwoch von 14:00 bis 18:00");
    expect(rowLine(slideshow({ rules: [], interval_minutes: 2880 }), ctx())).toBe("Wechselt alle 2 Tage");
  });
});

describe("an interval of a whole number of days above one day", () => {
  const sentence = (minutes: number): string => showsSentence({ interval_minutes: minutes, order: "shuffle", source: "library", mode: "rotate", album_id: "", album_ids: [] }, []);

  it("is worded as its days on the frame page sentence, and only one day is 'einmal am Tag'", () => {
    expect(sentence(2880)).toBe("Wechselt alle 2 Tage zu einem zufälligen Bild aus der ganzen Bibliothek.");
    expect(sentence(10080)).toBe("Wechselt einmal pro Woche zu einem zufälligen Bild aus der ganzen Bibliothek.");
    expect(sentence(1440)).toBe("Wechselt einmal am Tag zu einem zufälligen Bild aus der ganzen Bibliothek.");
  });

  it("is worded as its days in the schedules editor, in its sentence start, its fix and its label", () => {
    expect(everyWords(2880)).toBe("Alle 2 Tage");
    expect(intervalWords(2880)).toBe("2\u00a0Tagen");
    expect(everyWords(1440)).toBe("Einmal am Tag");
    expect(intervalLabel(4320)).toBe("3 Tage");
    expect(intervalWording(2880)).toEqual({ unit: "days", value: 2 });
    expect(intervalWording(1500)).toEqual({ unit: "hours", value: 25 });
    expect(intervalWording(1440)).toEqual({ unit: "day", value: 1 });
    expect(t("sched.budget.applyDays", { n: 2 })).toBe("Alle 2 Tage wechseln");
  });

  it("labels the row of the frame page editor with its days", () => {
    expect(presetRow(2880, null, "AA0000000003", 80, 5).label).toBe("2 Tage");
    expect(presetRow(1440, null, "AA0000000003", 80, 5).label).toBe("1 Tag");
  });
});
