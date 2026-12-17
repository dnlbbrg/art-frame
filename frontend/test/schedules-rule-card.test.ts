// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Album } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { q, qa, settle, text } from "./support/schedules-components";
import { flatCss } from "./support/css-text";
import { ruleCardStyles } from "../src/views/schedules/rule-card-styles";
import { rule, ruleCard, TODAY } from "./support/rule-card-rig";

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.innerHTML = "";
});

type Field = HTMLElement & { value: string; unit: string; max: number; min: number };
type Menu = HTMLElement & { items: { id: string; label: string; checked: boolean }[] };
const albums = [
  { id: "album-a", name: "Natur", cover_image_id: null, image_ids: [], created_at: "" },
  { id: "album-b", name: "Kim", cover_image_id: null, image_ids: [], created_at: "" },
] as Album[];
/** The errors the card shows under its fields (the collapsed meta repeats the first, so it is not counted here). */
const alerts = (el: Element): string[] => qa(el, '[role="alert"]').map((a) => a.textContent!.trim());
const labels = (menu: Menu): string[] => menu.items.map((i) => i.label);

describe("rule card", () => {
  it("collapsed head wraps the whole sentence", async () => {
    const { el } = await ruleCard(rule({ every: 2, start: "16:00", end: "18:00" }), { expanded: false });
    const head = q<HTMLElement>(el, ".head")!;
    expect(head.hasAttribute("wrap")).toBe(true);
    expect(text(el)).toContain("Jede 2. Woche von Freitag 16:00 bis Sonntag 18:00, ab 27. November 2026");
    expect(q(el, "af-month")).toBeNull();
    expect(q(el, "af-field")).toBeNull();
  });

  it("the head row stays a block so the opened body sits under it and not beside it", async () => {
    const css = (ruleCardStyles as unknown as { flat(depth: number): { cssText: string }[] })
      .flat(4)
      .map((s) => flatCss(s.cssText))
      .join("\n");
    const head = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => m[1]!.split(",").some((sel) => sel.trim() === ".head")).map((m) => m[2]);
    expect(head.join(" ")).not.toContain("display: flex");
    const { el } = await ruleCard(rule());
    expect(q(el, "af-list-item.head")!.querySelector('[slot="detail"]')).not.toBeNull();
  });

  it("the opened body adds no inline padding to the one the row's detail slot gives, so a phone's month grid keeps 44 px days", async () => {
    const css = (ruleCardStyles as unknown as { flat(depth: number): { cssText: string }[] })
      .flat(4)
      .map((s) => flatCss(s.cssText))
      .join("\n");
    const body = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => m[1]!.split(",").some((sel) => sel.trim() === ".body")).map((m) => m[2]);
    expect(body.join(" ")).toMatch(/padding: var\(--af-space-3\) 0 var\(--af-space-4\)/);
    expect(body.join(" ")).not.toContain("--af-row-inset");
    // the slot's own inset is what the grid relies on
    const { el } = await ruleCard(rule());
    expect(q(el, "af-list-item.head")!.querySelector('[slot="detail"].body')).not.toBeNull();
  });

  it("Bis is written once, over the day menu and the time field; the time field keeps the word for a screen reader only", async () => {
    const { el } = await ruleCard(rule({ every: 2, start: "16:00", end: "18:00" }));
    const time = q<HTMLElement>(el, ".until-row af-field")!;
    expect(qa(el, ".label").filter((l) => l.textContent?.trim() === "Bis")).toHaveLength(1);
    expect(time.shadowRoot!.querySelector("input")!.getAttribute("aria-label")).toBe("Bis");
    expect(time.shadowRoot!.querySelector("label, .label")?.textContent?.trim() ?? "").toBe("");
  });

  it("Zeitplan entfernen is as wide as its words, so a tap beside it removes nothing", () => {
    const css = flatCss(
      (ruleCardStyles as unknown as { flat(depth: number): { cssText: string }[] })
        .flat(4)
        .map((s) => s.cssText)
        .join("\n"),
    );
    expect(css).toMatch(/\.body \{[^}]*flex-direction: column/);
    expect(css).toMatch(/\.remove \{[^}]*align-self: start/);
  });

  it("a word and the action beside it stand on one baseline, both in the interface type", async () => {
    const css = flatCss(
      (ruleCardStyles as unknown as { flat(depth: number): { cssText: string }[] })
        .flat(4)
        .map((s) => s.cssText)
        .join("\n"),
    );
    expect(css).toMatch(/\.field-row \{[^}]*align-items: baseline/);
    expect(css).toMatch(/\.field-row \.value \{[^}]*font: var\(--af-type-ui\)/);
  });

  it("unit menu changes the stepper range and the unit word", async () => {
    const { el, edits } = await ruleCard(rule({ every: 2 }));
    const field = (): Field => q<Field>(el, 'af-field[variant="value"]')!;
    expect([field().max, field().unit, field().value]).toEqual([52, "Wochen", "2"]);
    expect(labels(q<Menu>(el, "af-menu.unit")!)).toEqual(["Tage", "Wochen", "Monate"]);
    q(el, "af-menu.unit")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: "monthly" } }));
    await settle(el);
    expect(edits.at(-1)!.rule.repeat).toBe("monthly");
    expect([field().max, field().unit]).toEqual([12, "Monate"]);
    q(el, "af-menu.unit")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: "daily" } }));
    await settle(el);
    expect([field().max, field().unit]).toEqual([365, "Tage"]);
    field().dispatchEvent(new CustomEvent("af-input", { detail: "1" }));
    await settle(el);
    expect(field().unit).toBe("Tag");
  });

  it("weekly shows weekdays and monthly shows the two month rows", async () => {
    const weekly = await ruleCard(rule());
    expect(q(weekly.el, "af-weekdays")).not.toBeNull();
    expect(q(weekly.el, '[data-key="by-day"]')).toBeNull();
    document.body.innerHTML = "";
    const monthly = await ruleCard(rule({ repeat: "monthly", weekdays: [], month_day: 15 }));
    expect(q(monthly.el, "af-weekdays")).toBeNull();
    expect(qa(monthly.el, '[data-key="by-day"], [data-key="by-week"]')).toHaveLength(2);
    expect(text(monthly.el)).toContain("Am 15.");
    document.body.innerHTML = "";
    const daily = await ruleCard(rule({ repeat: "daily", weekdays: [] }));
    expect(q(daily.el, "af-weekdays")).toBeNull();
    expect(q(daily.el, '[data-key="by-day"]')).toBeNull();
  });

  it("ganztägig hides the times and keeps a whole day", async () => {
    const { el, edits } = await ruleCard(rule({ start: "16:00", end: "18:00", end_day: 2 }));
    expect(qa(el, 'af-field[type="time"]')).toHaveLength(2);
    q(el, '[data-key="all-day"]')!.dispatchEvent(new CustomEvent("af-toggle", { detail: { checked: true } }));
    await settle(el);
    expect(edits.at(-1)!.rule).toMatchObject({ start: "00:00", end: "00:00", end_day: 3 });
    expect(qa(el, 'af-field[type="time"]')).toHaveLength(0);
    expect(q<HTMLElement & { checked: boolean }>(el, '[data-key="all-day"]')!.checked).toBe(true);
  });

  it("bis menu lists seven weekday names and the week option only while bis is not after von", async () => {
    const after = await ruleCard(rule({ start: "16:00", end: "18:00", end_day: 0 }));
    expect(labels(q<Menu>(after.el, "af-menu.until")!)).toEqual(["Freitag", "Samstag", "Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag"]);
    document.body.innerHTML = "";
    const before = await ruleCard(rule({ start: "18:00", end: "16:00", end_day: 1 }));
    const names = labels(q<Menu>(before.el, "af-menu.until")!);
    expect(names).toHaveLength(8);
    expect(names.at(-1)).toBe("Freitag in einer Woche");
  });

  it("ganztägig menu lists the last whole day up to seven days", async () => {
    const one = await ruleCard(rule({ start: "00:00", end: "00:00", end_day: 1 }));
    expect(labels(q<Menu>(one.el, "af-menu.until")!)).toEqual(["Freitag", "Samstag", "Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag"]);
    document.body.innerHTML = "";
    const many = await ruleCard(rule({ weekdays: [3, 4], start: "00:00", end: "00:00", end_day: 1 }));
    expect(labels(q<Menu>(many.el, "af-menu.until")!)).toEqual([
      "Nur dieser Tag",
      "Bis zum nächsten Tag",
      "Bis 2 Tage später",
      "Bis 3 Tage später",
      "Bis 4 Tage später",
      "Bis 5 Tage später",
      "Bis 6 Tage später",
    ]);
  });

  it("bis wraps under von on a narrow card", async () => {
    const { el } = await ruleCard(rule());
    const row = q<HTMLElement>(el, ".row2")!;
    expect([...row.children].map((c) => c.tagName.toLowerCase())).toEqual(["af-menu", "af-field"]);
    const styles = flatCss(readFileSync("src/views/schedules/editor-form-styles.ts", "utf8"));
    expect(styles).toMatch(/\.row2 \{[^}]*display: flex;[^}]*flex-wrap: wrap;/);
  });

  it("more than seven days shows the error", async () => {
    const { el } = await ruleCard(rule({ repeat: "daily", weekdays: [], start: "08:00", end: "20:00", end_day: 7 }));
    expect(alerts(el)).toEqual(["Ein Zeitplan dauert höchstens 7 Tage am Stück."]);
  });

  it("end date before start date shows the error", async () => {
    const { el } = await ruleCard(rule({ start_date: "2026-12-14", end_date: "2026-12-01" }));
    const field = q<HTMLElement>(el, 'af-field[type="date"][label="Endet am"]')!;
    expect(field.hasAttribute("error")).toBe(true);
    // the error is the field's own helper line, so the input it belongs to is described by it
    expect(q(field, '[role="alert"]')!.textContent).toBe("Das Enddatum liegt vor dem Startdatum.");
  });

  it("start date more than a year ahead shows the error", async () => {
    const { el } = await ruleCard(rule({ start_date: "2028-01-07" }));
    const field = q<HTMLElement>(el, 'af-field[label="Ab"]')!;
    expect(field.hasAttribute("error")).toBe(true);
    expect(q(field, '[role="alert"]')!.textContent).toBe("Ein Datum liegt mehr als ein Jahr in der Zukunft. Wähle ein früheres.");
  });

  it("ab names the counted week and the first time", async () => {
    const { el } = await ruleCard(rule({ every: 2, start_date: "2026-12-11" }));
    expect(text(el)).toContain("Gezählt wird ab der Woche vom 7. Dezember.");
    expect(text(el)).toContain("Erster Termin: Morgen 16:00 bis Sonntag, 13. Dezember, 18:00.");
    document.body.innerHTML = "";
    const every = await ruleCard(rule({ every: 1 }));
    expect(text(every.el)).not.toContain("Gezählt wird ab");
  });

  it("a clipped first time says nothing runs before", async () => {
    const { el } = await ruleCard(rule({ start_date: "2026-12-12" }));
    expect(text(el)).toContain("Erster Termin: Samstag, 12. Dezember, 0:00 bis Sonntag, 13. Dezember, 18:00. Vor dem Startdatum läuft nichts.");
  });

  it("collapsed meta shows next running ended or the first error", async () => {
    const next = await ruleCard(rule(), { expanded: false });
    expect(text(next.el)).toContain("Als Nächstes: Morgen 16:00 bis Sonntag, 13. Dezember, 18:00");
    document.body.innerHTML = "";
    const running = await ruleCard(rule({ weekdays: [3], start: "12:00", end: "23:00", end_day: 0 }), { expanded: false });
    expect(text(running.el)).toContain("Läuft gerade bis 23:00");
    document.body.innerHTML = "";
    const ended = await ruleCard(rule({ repeat: "daily", weekdays: [], start_date: "2026-10-01", end_date: "2026-10-31", end_day: 0 }), { expanded: false });
    expect(text(ended.el)).toContain("Abgelaufen");
    document.body.innerHTML = "";
    const bad = await ruleCard(rule({ weekdays: [] }), { expanded: false });
    expect(q(bad.el, ".meta-err")!.textContent).toBe("Wähle mindestens einen Tag.");
  });

  it("album row is always visible and changes through ändern", async () => {
    const { el, edits } = await ruleCard(rule(), { albums, choices: albums });
    expect(text(el)).toContain("Album in dieser Zeit");
    expect(text(el)).toContain("Wie die Diashow");
    expect(labels(q<Menu>(el, "af-menu.album")!)).toEqual(["Wie die Diashow", "Natur", "Kim"]);
    q(el, "af-menu.album")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: "album-b" } }));
    await settle(el);
    expect(edits.at(-1)!.rule.album_id).toBe("album-b");
    expect(text(el)).toContain("Kim");
    expect(text(el)).toContain("Album: Kim");
  });

  it("the card loads the strings of the deleted album it names itself", () => {
    // another module registers them as well, which hides a missing import from every behaviour test
    expect(readFileSync("src/views/schedules/rule-card.ts", "utf8")).toContain('import "../frames/shows-strings"');
  });

  it("album row is hidden for the frame source", async () => {
    const { el } = await ruleCard(rule(), { choices: null });
    expect(q(el, "af-menu.album")).toBeNull();
    expect(text(el)).not.toContain("Album in dieser Zeit");
  });

  it("a rule album that no longer exists reads Gelöschtes Album in error ink and can still be saved over", async () => {
    const { el } = await ruleCard(rule({ album_id: "album-gone" }), { albums, choices: albums });
    expect(q(el, ".value.meta-err")!.textContent).toBe("Gelöschtes Album");
    expect(labels(q<Menu>(el, "af-menu.album")!)).not.toContain("Gelöschtes Album");
    // the backend drops such an album at load, so the card never blocks on it: no problem key is raised
    expect(q(el, ".head")!.textContent).toContain("Album: Gelöschtes Album");
    expect(qa(el, '[role="alert"]')).toHaveLength(0);
    expect(TODAY).toBe("2026-12-10");
  });

  it("zeitplan entfernen asks the section to remove the card", async () => {
    const { el, removed } = await ruleCard(rule());
    q<HTMLElement>(el, "af-button.remove")!.click();
    expect(removed).toEqual([1]);
  });
});
