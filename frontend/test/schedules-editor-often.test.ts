// @vitest-environment happy-dom
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage, t } from "../src/i18n";
import { costRefusal } from "../src/views/schedules/editor-cost";
import { editor, perInterval } from "./support/editor-direct";
import { chooseOften, oftenOf, oftenRow } from "./support/schedules-editor-mount";
import { q, settle } from "./support/schedules-components";
import { rulesEditor } from "./support/schedules-editor-rules";
import type { Rotation } from "../src/api/contract";

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.innerHTML = "";
});

const minutes = (el: LitElement): number => (el as unknown as { draft: Rotation }).draft.interval_minutes;
const field = (el: LitElement): HTMLElement & { value: string; unit: string } => q(oftenOf(el), "af-field.interval")!;

describe("schedule editor, Wie oft?", () => {
  it("offers the presets and a custom row, the stored preset selected", async () => {
    const { el } = await editor();
    const rows = [...oftenOf(el).shadowRoot!.querySelectorAll("[data-key]")].map((r) => r.getAttribute("data-key"));
    expect(rows).toEqual(["15", "30", "60", "180", "360", "720", "1440", "custom"]);
    expect(oftenRow(el, 180).hasAttribute("selected")).toBe(true);
  });

  it("a stored value that is no preset opens Andere in its largest whole unit", async () => {
    const data = (await editor()).data;
    const rotation = { ...data.bootstrap.rotations[0]!, interval_minutes: 2880 } as Rotation;
    document.body.innerHTML = "";
    const { el } = await editor({ rotation });
    expect(oftenRow(el, "custom").hasAttribute("selected")).toBe(true);
    expect([field(el).value, field(el).unit]).toEqual(["2", "Tage"]);
  });

  it("past seven days and below fifteen minutes show the error and block saving", async () => {
    const { el } = await editor();
    await chooseOften(el, { value: "8", unit: "days" });
    expect(q(oftenOf(el), ".helper.err")!.textContent).toContain("Mehr als 7 Tage geht nicht");
    expect(q(el, "af-button[variant='primary']")!.getAttribute("disabled-reason")).toContain("7 Tage");
    await chooseOften(el, { value: "10", unit: "min" });
    expect(q(oftenOf(el), ".helper.err")!.textContent).toContain("Mindestens 15 Minuten");
  });

  it("changing the unit keeps the real length and rounds up with a visible note", async () => {
    const { el } = await editor();
    await chooseOften(el, { value: "90", unit: "min" });
    q(oftenOf(el), "af-menu")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: "hours" } }));
    await settle(el);
    expect(minutes(el)).toBe(120);
    expect(q(oftenOf(el), ".helper:not(.err)")!.textContent).toContain("Aufgerundet auf");
  });

  it("rows under the floor of the target are disabled and say for how many frames it is too often", async () => {
    const { el, data } = await editor();
    // eight frames on one wall: 7,5 minutes each, so nothing under an hour fits
    const wall = data.bootstrap.places[0]!;
    const placements = Array.from({ length: 8 }, (_, i) => ({ ...wall.placements[0]!, device_id: `AA00000000${i}` }));
    (el as unknown as { places: unknown }).places = [{ ...wall, placements }];
    (el as unknown as { patch(c: object): void }).patch({ target_type: "place", target_id: wall.id });
    await settle(el);
    await settle(oftenOf(el));
    const row = (m: number): HTMLElement => oftenRow(el, m);
    expect([15, 30, 60].map((m) => row(m).hasAttribute("disabled"))).toEqual([true, true, false]);
    expect(row(15).querySelector('[slot="meta"]')!.textContent).toBe("Zu oft für 8 Rahmen");
    expect(row(60).querySelector('[slot="meta"]')!.textContent).not.toContain("Zu oft");
    // an interval below the floor names its reason in the words of the question, not as "Intervall"
    (el as unknown as { patch(c: object): void }).patch({ interval_minutes: 40 });
    await settle(el);
    expect(q(el, "af-button[variant='primary']")!.getAttribute("disabled-reason")).toBe("Die Bilder wechseln zu oft.");
  });

  it("rules show bis zu with the busiest day and no rules show etwa", async () => {
    const busiest = async () => ({ projected: 0, share: 5000, per_interval: perInterval(["a"], [15, 30, 60, 180, 360, 720, 1440]).map((c) => ({ ...c, changes_per_day: { a: 4.2, b: 8.4 } })) });
    const plain = await editor({ deps: { preview: busiest } });
    expect(q(oftenOf(plain.el), '[data-key="180"] [slot="meta"]')!.textContent).toBe("Etwa 8 Bilder am Tag");
    plain.el.remove();
    const rules = await rulesEditor("Flur", { deps: { preview: busiest } });
    expect(q(oftenOf(rules.el), '[data-key="180"] [slot="meta"]')!.textContent).toBe("Bis zu 8 Bilder am Tag");
  });

  it("a stored one minute opens Andere with the error and blocks saving", async () => {
    const data = (await editor()).data;
    document.body.innerHTML = "";
    const { el } = await editor({ rotation: { ...data.bootstrap.rotations[0]!, interval_minutes: 1 } });
    expect(oftenRow(el, "custom").hasAttribute("selected")).toBe(true);
    expect([field(el).value, field(el).unit]).toEqual(["1", "Min."]);
    expect(q(oftenOf(el), ".helper.err")!.textContent).toBe("Mindestens 15 Minuten.");
    expect(q(el, "af-button[variant='primary']")!.getAttribute("disabled-reason")).toBe("Mindestens 15 Minuten.");
  });

  it("an interval out of range is said once, under its field, while the footer keeps the reason as the Save tooltip only", async () => {
    const data = (await editor()).data;
    document.body.innerHTML = "";
    const { el } = await editor({ rotation: { ...data.bootstrap.rotations[0]!, interval_minutes: 1 } });
    const reason = "Mindestens 15 Minuten.";
    expect(q(oftenOf(el), ".helper.err")!.textContent).toBe(reason);
    expect(q(el, ".budget .line.err")).toBeNull();
    expect(q(el, "af-button[variant='primary']")!.getAttribute("disabled-reason")).toBe(reason);
    expect(q(el, ".footer")!.textContent).not.toContain(reason);
  });

  it("costRefusal keeps a reason the form does not show itself and drops the one it shows under its field", () => {
    expect(costRefusal("Mindestens 15 Minuten.", true, 10)).toEqual({ refused: "Mindestens 15 Minuten.", said: true });
    expect(costRefusal("Wähle ein Album.", true, 60)).toEqual({ refused: "Wähle ein Album.", said: false });
    expect(costRefusal("Wähle ein Album.", false, 60)).toEqual({ refused: "", said: false });
    expect(costRefusal(t("sched.ed.block.budget"), true, 60).refused).toBe("");
  });

  it("Andere above a day names the days between two pictures, not a picture a day", async () => {
    const { el } = await editor();
    const meta = (): string => q(oftenOf(el), '[data-key="custom"] [slot="meta"]')!.textContent!.trim();
    await chooseOften(el, { value: "10", unit: "hours" });
    expect(meta()).toBe("Etwa 2 Bilder am Tag");
    await chooseOften(el, { value: "3", unit: "days" });
    expect(meta()).toBe("Etwa alle 3 Tage ein Bild");
    await chooseOften(el, { value: "36", unit: "hours" });
    expect(meta()).toBe("Etwa alle 1,5 Tage ein Bild");
    await chooseOften(el, { value: "7", unit: "days" });
    expect(meta()).toBe("Etwa alle 7 Tage ein Bild");
    setLanguage("en", "24");
    (oftenOf(el) as LitElement).requestUpdate();
    await settle(oftenOf(el));
    expect(meta()).toBe("About one picture every 7 days");
    setLanguage("de", "24");
  });

  it("Andere above a day with times says at most, not about", async () => {
    const { el } = await rulesEditor("Flur");
    await chooseOften(el, { value: "3", unit: "days" });
    expect(q(oftenOf(el), '[data-key="custom"] [slot="meta"]')!.textContent!.trim()).toBe("Höchstens alle 3 Tage ein Bild");
  });
});
