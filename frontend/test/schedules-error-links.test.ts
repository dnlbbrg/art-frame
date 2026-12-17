// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { editor } from "./support/editor-direct";
import { rule, ruleCard } from "./support/rule-card-rig";
import { chooseOften, oftenOf } from "./support/schedules-editor-mount";
import { q } from "./support/schedules-components";

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.innerHTML = "";
});

/** What an `aria-describedby` of an element reads: the elements its ids name in the same shadow root. An id of another root names nothing. */
const describedBy = (el: Element): string[] =>
  (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter(Boolean)
    .map((id) => (el.getRootNode() as ShadowRoot).getElementById(id)?.textContent?.trim() ?? `missing ${id}`);

describe("errors are linked to what they are about", () => {
  it("the weekdays error sits inside the weekday component and describes its group", async () => {
    const { el } = await ruleCard(rule({ weekdays: [] }));
    const days = q<HTMLElement>(el, "af-weekdays")!;
    expect(days.getAttribute("error")).toBe("Wähle mindestens einen Tag.");
    expect(describedBy(q(days, '[role="group"]')!)).toEqual(["Wähle mindestens einen Tag."]);
    expect(q(days, "#error")!.getAttribute("role")).toBe("alert");
  });

  it("a day field with an error is described by the line under it", async () => {
    const { el } = await ruleCard(rule({ start_date: "2028-01-07" }));
    const field = q<HTMLElement>(el, 'af-field[label="Ab"]')!;
    expect(describedBy(q(field, "input")!)).toEqual(["Ein Datum liegt mehr als ein Jahr in der Zukunft. Wähle ein früheres."]);
  });

  it("the Bis row with its menu and time is a group described by the length error", async () => {
    const { el } = await ruleCard(rule({ start: "16:00", end: "16:00", end_day: 0 }));
    const group = q<HTMLElement>(el, '.row2[role="group"]')!;
    expect(group.getAttribute("aria-labelledby")).toBe("until-label");
    expect(describedBy(group)).toEqual(["Von und Bis sind gleich. Wähle eine andere Endzeit."]);
  });

  it("an error about the whole rule describes the card's group", async () => {
    // a Monday rule that has only a Saturday and a Sunday to run in never starts
    const { el } = await ruleCard(rule({ weekdays: [0], start_date: "2026-12-12", end_date: "2026-12-13", end_day: 0 }));
    const group = q<HTMLElement>(el, 'div[role="group"][aria-label]')!;
    expect(describedBy(group)).toHaveLength(1);
    expect(describedBy(group)[0]).not.toContain("missing");
  });

  it("a card with no error describes nothing", async () => {
    const { el } = await ruleCard(rule());
    expect(q(el, "[aria-describedby]")).toBeNull();
  });

  it("the Wie oft error describes the group of the custom field", async () => {
    const { el } = await editor();
    await chooseOften(el, { value: "8", unit: "days" });
    const group = q<HTMLElement>(oftenOf(el), '.row2[role="group"]')!;
    expect(describedBy(group)).toEqual(["Mehr als 7 Tage geht nicht. Für seltener lege unter „Wann?“ einen Zeitplan an."]);
    await chooseOften(el, { value: "2", unit: "days" });
    expect(q(oftenOf(el), '.row2[role="group"]')!.hasAttribute("aria-describedby")).toBe(false);
  });
});
