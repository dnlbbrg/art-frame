// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { deepActiveElement } from "../src/styles/focus";
import { q, settle, text } from "./support/schedules-components";
import { rule, ruleCard } from "./support/rule-card-rig";

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.innerHTML = "";
});

/** The grid of the card and the button of one day in it, the way a finger reaches it. */
const grid = (el: Element): HTMLElement => q<HTMLElement>(el, "af-month")!;
const day = (el: Element, date: string): HTMLElement => grid(el).shadowRoot!.querySelector<HTMLElement>(`[data-date="${date}"]`)!;
const tap = async (el: Element, date: string): Promise<void> => {
  day(el, date).click();
  await settle(el as never);
  await settle(el as never);
  await settle(grid(el) as never);
};
const said = (el: Element): string => q<HTMLElement>(el, ".month-wrap > .helper")!.textContent!.trim();

/** Fridays 16:00 to Sunday 18:00 from 27 November: the weekends of 11, 18 and 25 December are in the month. */
const weekend = (over = {}) => rule({ ...over });

describe("rule card, exceptions in the month view", () => {
  it("tap on an occurrence skips its nominal date", async () => {
    const { el, edits } = await ruleCard(weekend());
    await tap(el, "2026-12-18");
    expect(edits.at(-1)).toMatchObject({ rule: { skip: ["2026-12-18"], add: [] }, immediate: true });
  });

  it("tap on the sunday of a weekend skips the friday", async () => {
    const { el, edits } = await ruleCard(weekend());
    await tap(el, "2026-12-20");
    expect(edits.at(-1)!.rule.skip).toEqual(["2026-12-18"]);
  });

  it("tap on any day of an added occurrence removes it", async () => {
    const { el, edits } = await ruleCard(weekend({ add: ["2026-12-15"] }));
    expect(day(el, "2026-12-15").textContent).toContain("+");
    await tap(el, "2026-12-15");
    expect(edits.at(-1)!.rule.add).toEqual([]);
    // the extra day is gone from the grid at once, before the preview is asked again
    expect(day(el, "2026-12-15").textContent).not.toContain("+");
    expect(day(el, "2026-12-15").querySelectorAll(".track i")).toHaveLength(0);
  });

  it("tap on a day of a skipped occurrence restores it", async () => {
    const { el, edits } = await ruleCard(weekend({ skip: ["2026-12-18"] }));
    expect(day(el, "2026-12-19").classList.contains("struck")).toBe(true);
    await tap(el, "2026-12-19");
    expect(edits.at(-1)!.rule.skip).toEqual([]);
  });

  it("tap on a day whose own occurrence starts there acts on that one", async () => {
    // Fridays and Saturdays, each running two days: on Saturday the 19th the occurrence of Friday still goes on and Saturday's own starts
    const { el, edits } = await ruleCard(weekend({ weekdays: [4, 5] }));
    await tap(el, "2026-12-19");
    expect(edits.at(-1)!.rule.skip).toEqual(["2026-12-19"]);
  });

  it("tap on an empty day adds it", async () => {
    const { el, edits } = await ruleCard(weekend({ skip: ["2026-12-15"] }));
    await tap(el, "2026-12-15");
    expect(edits.at(-1)!.rule).toMatchObject({ add: ["2026-12-15"], skip: [] });
  });

  it("days before today do not change", async () => {
    const { el, edits } = await ruleCard(weekend());
    await tap(el, "2026-12-04");
    expect(edits).toEqual([]);
  });

  it("the day shows its new state before the preview answers and the preview is asked at once", async () => {
    const { el, edits } = await ruleCard(weekend());
    expect(day(el, "2026-12-18").classList.contains("struck")).toBe(false);
    await tap(el, "2026-12-18");
    expect(edits.at(-1)!.immediate).toBe(true);
    // the preview of the old draft is still in place: only the draft's list says the day is skipped
    expect(day(el, "2026-12-18").classList.contains("struck")).toBe(true);
    await tap(el, "2026-12-15");
    expect(day(el, "2026-12-15").textContent).toContain("+");
  });

  it("a second tap on an added day removes it before the preview has answered", async () => {
    const { el, edits } = await ruleCard(weekend());
    await tap(el, "2026-12-15");
    expect(edits.at(-1)!.rule.add).toEqual(["2026-12-15"]);
    // the preview still knows nothing of the day, yet the grid and its name already follow the draft
    expect(day(el, "2026-12-15").textContent).toContain("+");
    expect(day(el, "2026-12-15").getAttribute("aria-label")).toBe("Dienstag, 15. Dezember: zusätzlicher Termin, bis Donnerstag 18:00. Tippen entfernt ihn.");
    await tap(el, "2026-12-15");
    expect(edits.at(-1)!.rule.add).toEqual([]);
    expect(day(el, "2026-12-15").textContent).not.toContain("+");
    expect(day(el, "2026-12-15").getAttribute("aria-label")).toContain("kein Termin");
  });

  it("an added day can be taken back although the preview never answers", async () => {
    const { el, edits } = await ruleCard(weekend(), { noPreview: true });
    await tap(el, "2026-12-15");
    expect(day(el, "2026-12-15").textContent).toContain("+");
    expect(day(el, "2026-12-15").getAttribute("aria-label")).toContain("Tippen entfernt ihn");
    // the days after it show the rest of a window that lasts two days
    expect(day(el, "2026-12-16").getAttribute("aria-label")).toContain("zusätzlicher Termin");
    await tap(el, "2026-12-15");
    expect(edits.at(-1)!.rule.add).toEqual([]);
    expect(said(el)).toBe("Zusätzlicher Termin am Dienstag, 15. Dezember entfernt.");
    expect(day(el, "2026-12-16").getAttribute("aria-label")).not.toContain("zusätzlicher Termin");
  });

  it("the live region says what the tap did", async () => {
    const { el } = await ruleCard(weekend(), { followPreview: true });
    await tap(el, "2026-12-18");
    expect(said(el)).toBe("Freitag, 18. Dezember ausgelassen.");
    await tap(el, "2026-12-18");
    expect(said(el)).toBe("Freitag, 18. Dezember wieder dabei.");
    await tap(el, "2026-12-15");
    expect(said(el)).toBe("Zusätzlicher Termin am Dienstag, 15. Dezember.");
    await tap(el, "2026-12-15");
    expect(said(el)).toBe("Zusätzlicher Termin am Dienstag, 15. Dezember entfernt.");
  });

  it("one inert exception reads in the singular and many in the plural", async () => {
    // a Wednesday is no occurrence of a weekend rule, so skipping it has no effect
    const one = await ruleCard(weekend({ skip: ["2026-12-16"] }));
    expect(text(one.el)).toContain("Eine Ausnahme gilt gerade nicht, weil sie nicht zum Rhythmus passt.");
    expect(text(one.el)).not.toContain("1 Ausnahmen");
    document.body.innerHTML = "";
    const many = await ruleCard(weekend({ skip: ["2026-12-16", "2026-12-17"] }));
    expect(text(many.el)).toContain("2 Ausnahmen gelten gerade nicht, weil sie nicht zum Rhythmus passen.");
  });

  it("inert exceptions line removes them and keeps the cursor in the grid", async () => {
    const { el, edits } = await ruleCard(weekend({ skip: ["2026-12-16", "2026-12-18"], add: ["2026-12-15"] }));
    expect(text(el)).toContain("Eine Ausnahme gilt gerade nicht");
    const remove = [...el.shadowRoot!.querySelectorAll<HTMLElement>(".month-wrap af-button")].find((b) => b.textContent!.trim() === "Entfernen")!;
    remove.shadowRoot!.querySelector<HTMLElement>("button")!.click();
    await settle(el as never);
    expect(edits.at(-1)).toMatchObject({ rule: { skip: ["2026-12-18"], add: ["2026-12-15"] }, immediate: true });
    expect(q(el, "af-month")!.shadowRoot!.contains(deepActiveElement())).toBe(true);
    expect(deepActiveElement()!.dataset.date).toBeTruthy();
  });
});
