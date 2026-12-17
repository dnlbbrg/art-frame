// @vitest-environment happy-dom
/**
 * Readouts and motion of the Settings charts: the figures each readout names on fixture data and at the edges, the keyboard
 * and touch paths, the reduced-motion path, and that the grow-in plays once and never again on an unrelated render.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { LitElement } from "lit";
import { buildFixture } from "../src/data/fixtures";
import { formatNumber, setLanguage } from "../src/i18n";
import {
  dayFigures,
  frameText,
  hourFigures,
  hourText,
  indexAt,
  peakHour,
  shareText,
  stepIndex,
  storageText,
  weekAverage,
  weekText,
  type FrameUse,
  type StoragePart,
} from "../src/views/schedules/chart-readout";
import "../src/views/schedules/usage-charts";
import { NOW, NB, settle, q, qa, day, usage, curve, key, pointer } from "./support/settings-charts";

beforeAll(() => {
  setLanguage("de", "24");
});

afterEach(() => {
  document.body.innerHTML = "";
});

/* ------------------------------------------------------------------ the figures */

describe("readout figures", () => {
  it("writes a share as whole percent, and a part that rounds to nothing as under 1 %", () => {
    expect(shareText(1180, 5000)).toBe(`24${NB}%`);
    expect(shareText(2, 5000)).toBe(`unter 1${NB}%`);
    expect(shareText(0, 5000)).toBe(`0${NB}%`);
    expect(shareText(5300, 5000), "a spent day reads past 100").toBe(`106${NB}%`);
    expect(shareText(10, 0), "no share, no division by zero").toBe(`0${NB}%`);
  });

  it("names an hour: its calls, the running total and the share of the day used by then", () => {
    const hourly = day({ 7: 40, 9: 70, 10: 30 });
    expect(hourFigures(hourly, 9, 10)).toEqual({ hour: 9, calls: 70, running: 110, state: "past" });
    expect(hourText(hourly, 9, 10, 5000)).toBe(`09:00 bis 10:00: 70 Abrufe, bis dahin 110 von ${formatNumber(5000)} (2${NB}%)`);
    expect(hourText(hourly, 10, 10, 5000)).toBe(`10:00 bis 11:00, läuft gerade: 30 Abrufe, heute 140 von ${formatNumber(5000)} (3${NB}%)`);
    expect(hourText(hourly, 11, 10, 5000)).toBe("11:00 bis 12:00: kommt noch");
    expect(hourText(hourly, 23, 23, 5000), "the last hour ends at midnight").toMatch(/^23:00 bis 00:00/);
    expect(hourText(day({ 9: 1 }), 9, 9, 5000), "one call is singular").toBe(`09:00 bis 10:00, läuft gerade: 1 Abruf, heute 1 von ${formatNumber(5000)} (unter 1${NB}%)`);
  });

  it("at rest names the busiest hour so far, never one still to come", () => {
    const hourly = day({ 2: 60, 4: 118, 20: 400 });
    expect(peakHour(hourly, 12)).toEqual({ hour: 4, calls: 118 });
    expect(hourText(hourly, null, 12, 5000)).toBe("Spitze bisher: 04:00 mit 118");
    expect(peakHour(day({ 3: 50, 5: 50 }), 12), "a tie keeps the first").toEqual({ hour: 3, calls: 50 });
  });

  it("zero usage: no rest line, an hour reads as zero of the share", () => {
    expect(hourText(day({}), null, 14, 5000)).toBe("");
    expect(hourText(day({}), 3, 14, 5000)).toBe(`03:00 bis 04:00: 0 Abrufe, bis dahin 0 von ${formatNumber(5000)} (0${NB}%)`);
  });

  it("budget exhausted: the running total reads past the share", () => {
    expect(hourText(day({ 1: 900, 2: 2400, 3: 2000 }), 3, 3, 5000)).toBe(
      `03:00 bis 04:00, läuft gerade: ${formatNumber(2000)} Abrufe, heute ${formatNumber(5300)} von ${formatNumber(5000)} (106${NB}%)`,
    );
  });

  it("missing data before the first fetch: no figures, no line", () => {
    expect(hourFigures([], 3, 3)).toBeNull();
    expect(hourText([], 3, 3, 5000)).toBe("");
    expect(weekText([], null)).toBe("");
    expect(weekText([], 0)).toBe("");
    expect(frameText([], null, true)).toBe("");
    expect(storageText([], null, 0)).toBe("");
  });

  it("names a day of the week from the fixture: used of its share and the difference to the average", () => {
    const history = usage.history!;
    const avg = weekAverage(history);
    expect(avg).toBe(Math.round(history.reduce((a, h) => a + h.used, 0) / history.length));
    expect(weekText(history, null)).toBe(`Schnitt ${formatNumber(avg)} am Tag`);
    const i = history.findIndex((h) => h.used > avg);
    const f = dayFigures(history, i)!;
    expect(f.diff).toBe(history[i]!.used - avg);
    expect(weekText(history, i)).toMatch(new RegExp(`: ${formatNumber(history[i]!.used)} von ${formatNumber(5000)} \\(\\d+${NB}%\\), ${formatNumber(f.diff)} über dem Schnitt$`));
    const low = history.findIndex((h) => h.used < avg);
    expect(weekText(history, low)).toMatch(new RegExp(`, ${formatNumber(avg - history[low]!.used)} unter dem Schnitt$`));
  });

  it("pins the 7-day average and the header percent as the backend sends the numbers", () => {
    // 185 + 399 + 0 + 250 + 301 + 410 + 500 = 2 045 over 7 days = 292.14, shown as 292
    const week = [185, 399, 0, 250, 301, 410, 500].map((used, i) => ({ day: `2026-12-0${i + 1}`, used, share: 2000 }));
    expect(weekAverage(week)).toBe(292);
    expect(weekText(week, null)).toBe("Schnitt 292 am Tag");
    // the day's header: 677 of 2 000 is 33.85 percent, shown as 34 %
    expect(shareText(677, 2000)).toBe(`34${NB}%`);
    expect(shareText(1, 2000)).toBe(`unter 1${NB}%`);
  });

  it("the average is the mean of the finished days the backend sends, however many (a young install sends fewer than seven)", () => {
    // six finished days, as the lab shows them: 19 760 over 6 days is 3 293, not 2 823 over 7
    const six = [3120, 3480, 2890, 4210, 3650, 2410].map((used, i) => ({ day: `2026-12-0${i + 1}`, used, share: 5000 }));
    expect(weekAverage(six)).toBe(3293);
    expect(weekText(six, null)).toBe(`Schnitt ${formatNumber(3293)} am Tag`);
  });

  it("an even day, a single day and an empty week", () => {
    const even = [
      { day: "2026-12-08", used: 100, share: 5000 },
      { day: "2026-12-09", used: 100, share: 5000 },
    ];
    expect(weekText(even, 1)).toMatch(/, genau im Schnitt$/);
    const one = [{ day: "2026-12-09", used: 400, share: 5000 }];
    expect(weekText(one, 0), "one day has no average to differ from").toMatch(new RegExp(`: 400 von ${formatNumber(5000)} \\(8${NB}%\\)$`));
    const empty = Array.from({ length: 7 }, (_, i) => ({ day: `2026-12-0${i + 1}`, used: 0, share: 5000 }));
    expect(weekText(empty, null)).toBe("Schnitt 0 am Tag");
    expect(weekText(empty, 3)).toMatch(/, genau im Schnitt$/);
  });

  it("names a frame: its calls and its last answer; at rest the busiest frame", () => {
    const rows: FrameUse[] = [
      { key: "a", name: "Flur", calls: 300, last: new Date(2026, 11, 10, 14, 32).getTime() },
      { key: "b", name: "Sofa", calls: 100, last: null },
    ];
    expect(frameText(rows, null, true)).toBe(`Am meisten: Flur mit 300`);
    expect(frameText(rows, 0, true)).toBe(`Flur: 300 Abrufe heute, letzte Antwort 14:32`);
    expect(frameText(rows, 1, true), "no answer yet, no time").toBe(`Sofa: 100 Abrufe heute`);
    expect(frameText(rows, 1, false), "planned, not counted").toBe(`Sofa: etwa 100 Abrufe am Tag durch Diashows`);
  });

  it("a single frame has no busiest-frame line; many frames keep their own count", () => {
    const one: FrameUse[] = [{ key: "a", name: "Flur", calls: 1, last: null }];
    expect(frameText(one, null, true)).toBe("");
    expect(frameText(one, 0, true)).toBe(`Flur: 1 Abruf heute`);
    const many: FrameUse[] = Array.from({ length: 12 }, (_, i) => ({ key: `f${i}`, name: `Rahmen ${i + 1}`, calls: i === 7 ? 50 : 10, last: null }));
    expect(frameText(many, null, true)).toBe(`Am meisten: Rahmen 8 mit 50`);
    expect(frameText(many, 11, true)).toBe(`Rahmen 12: 10 Abrufe heute`);
    const idle: FrameUse[] = [
      { key: "a", name: "Flur", calls: 0, last: null },
      { key: "b", name: "Sofa", calls: 0, last: null },
    ];
    expect(frameText(idle, null, true), "nobody called: no busiest frame").toBe("");
  });

  it("names a storage part from the fixture: its share of the total, its count and the average size", () => {
    const st = buildFixture("default", NOW).bootstrap.system!.storage!;
    const parts: StoragePart[] = [
      { label: "Originale", bytes: st.originals, count: st.counts!.originals, unit: "pictures" },
      { label: "Vorbereitete Varianten", bytes: st.variants, count: st.counts!.variants, unit: "files" },
      { label: "Vorschaubilder", bytes: st.thumbs, count: 0, unit: "files" },
      { label: "Papierkorb", bytes: st.trash, count: 1, unit: "pictures" },
    ];
    expect(storageText(parts, null, st.total)).toBe("312 Bilder in der Bibliothek");
    expect(storageText(parts, 0, st.total)).toBe(`Originale: 66${NB}% des Speichers, 312 Bilder, im Schnitt 4,7${NB}MB`);
    expect(storageText(parts, 1, st.total)).toBe(`Vorbereitete Varianten: 25${NB}% des Speichers, 588 Dateien, im Schnitt 952${NB}KB`);
    expect(storageText(parts, 2, st.total)).toBe(`Vorschaubilder: 7${NB}% des Speichers, leer`);
    expect(storageText(parts, 3, st.total)).toBe(`Papierkorb: 3${NB}% des Speichers, 1 Bild mit 66,0${NB}MB`);
    const bare = parts.map(({ count: _c, ...p }) => p);
    expect(storageText(bare, null, st.total), "no counts from an older backend: no rest line").toBe("");
    expect(storageText(bare, 0, st.total)).toBe(`Originale: 66${NB}% des Speichers`);
  });

  it("maps a pointer to its slot and the keys to their step", () => {
    expect(indexAt(0, 240, 24)).toBe(0);
    expect(indexAt(239.9, 240, 24)).toBe(23);
    expect(indexAt(-5, 240, 24), "left of the plot").toBe(0);
    expect(indexAt(500, 240, 24), "right of the plot").toBe(23);
    expect(indexAt(10, 0, 24)).toBeNull();
    expect(stepIndex(null, "ArrowLeft", 24, 13), "the first key shows the start").toBe(13);
    expect(stepIndex(13, "ArrowLeft", 24)).toBe(12);
    expect(stepIndex(13, "ArrowRight", 24)).toBe(14);
    expect(stepIndex(23, "ArrowRight", 24), "stops at the end").toBe(23);
    expect(stepIndex(0, "ArrowUp", 4), "stops at the start").toBe(0);
    expect(stepIndex(2, "ArrowDown", 4)).toBe(3);
    expect(stepIndex(5, "Home", 24)).toBe(0);
    expect(stepIndex(5, "End", 24)).toBe(23);
    expect(stepIndex(5, "a", 24)).toBeNull();
    expect(stepIndex(null, "ArrowLeft", 0)).toBeNull();
  });
});

/* ------------------------------------------------------------------ the day curve */

describe("day curve readout", () => {
  it("moves along the hours with the arrows, Home and End, and Escape hides it", async () => {
    const el = await curve(day({ 7: 40, 9: 70, 10: 30 }), 10);
    const plot = q<HTMLElement>(el, ".plot")!;
    expect(plot.getAttribute("role")).toBe("slider");
    expect(plot.tabIndex).toBe(0);
    expect(q(el, ".readout")!.getAttribute("aria-live")).toBe("polite");
    expect(q(el, ".readout")!.textContent).toBe("Spitze bisher: 09:00 mit 70");
    key(plot, "ArrowLeft");
    await settle(el);
    expect(q(el, ".readout")!.textContent, "the first key starts at the current hour").toMatch(/^10:00 bis 11:00, läuft gerade/);
    key(plot, "ArrowLeft");
    await settle(el);
    expect(q(el, ".readout")!.textContent).toBe(`09:00 bis 10:00: 70 Abrufe, bis dahin 110 von ${formatNumber(5000)} (2${NB}%)`);
    expect(plot.getAttribute("aria-valuenow")).toBe("9");
    expect(plot.getAttribute("aria-valuetext")).toBe(q(el, ".readout")!.textContent);
    expect(qa(el, ".col.on")).toHaveLength(1);
    expect(q(el, ".cols.reading"), "the other hours step back").not.toBeNull();
    expect(q(el, ".flag")!.textContent!.trim()).toBe("70");
    expect(q<HTMLElement>(el, ".cross")!.style.left).toBe(`${(9.5 / 24) * 100}%`);
    key(plot, "End");
    await settle(el);
    expect(q(el, ".readout")!.textContent).toBe("23:00 bis 00:00: kommt noch");
    expect(q(el, ".flag"), "an hour still to come has no figure").toBeNull();
    key(plot, "Home");
    await settle(el);
    expect(plot.getAttribute("aria-valuenow")).toBe("0");
    key(plot, "Escape");
    await settle(el);
    expect(q(el, ".cross")).toBeNull();
    expect(q(el, ".readout")!.textContent).toBe("Spitze bisher: 09:00 mit 70");
  });

  it("follows the mouse and lets go when it leaves", async () => {
    const el = await curve(day({ 9: 70, 10: 30 }), 10);
    const plot = q<HTMLElement>(el, ".plot")!;
    plot.getBoundingClientRect = () => ({ left: 100, width: 240, top: 0, height: 120, right: 340, bottom: 120, x: 100, y: 0, toJSON: () => ({}) }) as DOMRect;
    pointer(plot, "pointermove", "mouse", 100 + 9 * 10 + 5);
    await settle(el);
    expect(plot.getAttribute("aria-valuenow")).toBe("9");
    pointer(plot, "pointerleave", "mouse");
    await settle(el);
    expect(q(el, ".cross")).toBeNull();
  });

  it("a tap shows the hour until a tap elsewhere; a finger sliding along scrubs", async () => {
    const el = await curve(day({ 9: 70, 10: 30 }), 10);
    const plot = q<HTMLElement>(el, ".plot")!;
    plot.getBoundingClientRect = () => ({ left: 0, width: 240, top: 0, height: 120, right: 240, bottom: 120, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    pointer(plot, "pointermove", "touch", 95);
    await settle(el);
    expect(q(el, ".cross"), "a finger only moving over the page shows nothing").toBeNull();
    pointer(plot, "pointerdown", "touch", 95);
    await settle(el);
    expect(plot.getAttribute("aria-valuenow")).toBe("9");
    pointer(plot, "pointerleave", "touch");
    await settle(el);
    expect(q(el, ".cross"), "lifting the finger keeps the readout").not.toBeNull();
    pointer(plot, "pointermove", "touch", 105);
    await settle(el);
    expect(plot.getAttribute("aria-valuenow"), "sliding scrubs").toBe("10");
    const outside = document.createElement("div");
    document.body.append(outside);
    pointer(outside, "pointerdown", "touch");
    await settle(el);
    expect(q(el, ".cross"), "a tap elsewhere hides it").toBeNull();
  });

  it("a zero day is still readable by keyboard", async () => {
    const el = await curve(day({}), 14);
    expect(q(el, ".readout")!.textContent).toBe("");
    key(q(el, ".plot")!, "ArrowLeft");
    await settle(el);
    expect(q(el, ".readout")!.textContent).toMatch(/^14:00 bis 15:00, läuft gerade: 0 Abrufe/);
  });

  it("draws the now line at the minute", async () => {
    const el = await curve(day({ 9: 70 }), 9);
    el.minute = 30;
    await settle(el);
    expect(q<HTMLElement>(el, ".nowline")!.style.transform).toBe(`translateX(${(9.5 / 24) * 100}%)`);
    // the moved layer sits in a clip, or it widens the page past a 390 px screen
    expect(q(el, ".nowline")!.parentElement!.className).toBe("nowclip");
    const css = ((customElements.get("af-day-curve") as unknown as typeof LitElement).elementStyles ?? []).map((x) => (x as { cssText: string }).cssText).join("\n");
    expect(css).toMatch(/\.nowclip \{[^}]*overflow: hidden;/);
  });
});
