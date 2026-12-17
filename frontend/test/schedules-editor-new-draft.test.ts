// @vitest-environment happy-dom
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Rotation } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { editor } from "./support/editor-direct";
import { chooseOften, oftenOf, oftenRow } from "./support/schedules-editor-mount";
import { cards, draftOf, rulesEditor, slideshowNamed } from "./support/schedules-editor-rules";
import { q, settle } from "./support/schedules-components";

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.innerHTML = "";
});

type Editor = LitElement & { open: boolean; rotation: Rotation | null };

/** Closes the editor and opens it again for another slideshow (null: a new one), the way the page does. */
async function reopen(el: LitElement, rotation: Rotation | null): Promise<void> {
  const host = el as Editor;
  host.open = false;
  await settle(el);
  host.rotation = rotation;
  host.open = true;
  await settle(el);
  await settle(el);
}

const selected = (el: LitElement): string[] => [...oftenOf(el).shadowRoot!.querySelectorAll("[data-key][selected]")].map((r) => r.getAttribute("data-key")!);

describe("schedule editor, a new draft starts clean", () => {
  it("Andere opened and left again does not stay selected for the next draft with the same interval", async () => {
    const { el, data } = await editor();
    oftenRow(el, "custom").dispatchEvent(new CustomEvent("af-activate"));
    await settle(oftenOf(el));
    expect(selected(el)).toEqual(["custom"]);
    await reopen(el, { ...data.bootstrap.rotations[0]!, interval_minutes: 180 });
    expect(selected(el)).toEqual(["180"]);
    expect(q(oftenOf(el), "af-field.interval")).toBeNull();
  });

  it("a figure typed into Andere does not hide the row of a stored value that equals it later", async () => {
    const { el, data } = await editor();
    await chooseOften(el, { value: "90", unit: "min" });
    expect(selected(el)).toEqual(["custom"]);
    const stored = data.bootstrap.rotations[0]!;
    await reopen(el, { ...stored, interval_minutes: 180 });
    expect(selected(el)).toEqual(["180"]);
    await reopen(el, { ...stored, interval_minutes: 90 });
    expect(selected(el)).toEqual(["custom"]);
    const field = q<HTMLElement & { value: string; unit: string }>(oftenOf(el), "af-field.interval")!;
    expect([field.value, field.unit]).toEqual(["90", "Min."]);
  });

  it("a day chosen in Bis for one slideshow does not decide for the rule of the next one that has the same id", async () => {
    const flur = slideshowNamed("Flur");
    const rule = flur.rules[0]!;
    // the first slideshow runs 7:00 to 9:00 and ends a day later: the owner picked that day. The second has the same rule, ending the same day.
    const picked: Rotation = { ...flur, rules: [{ ...rule, end_day: 1 }] };
    const plain: Rotation = { ...flur, id: "rot-flur-2", rules: [{ ...rule, end_day: 0 }] };
    const { el } = await rulesEditor(null, { rotation: picked });
    await reopen(el, plain);
    const card = cards(el)[0]!;
    expect(card.expanded).toBe(true);
    q(card, 'af-field[type="time"][accessible-name="Bis"]')!.dispatchEvent(new CustomEvent("af-input", { detail: "06:00" }));
    await settle(el);
    // "Bis" before "Von" with no day picked moves the end to the next day by itself
    expect(draftOf(el).rules[0]!.end_day).toBe(1);
  });
});
