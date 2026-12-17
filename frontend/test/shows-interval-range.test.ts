// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { editor, patchRotation, rig, save, text } from "./support/shows-rig";

const MAX = "Mehr als 7 Tage geht nicht. Für seltener lege unter „Wann?“ einen Zeitplan an.";
const MIN = "Mindestens 15 Minuten.";

beforeAll(() => setLanguage("de"));
afterEach(() => document.body.replaceChildren());

type Field = HTMLElement & { min: number; max: number; value: string };
const field = (root: ShadowRoot): Field => root.querySelector<Field>("af-field.interval")!;
const type = (root: ShadowRoot, value: string): void => {
  field(root).dispatchEvent(new CustomEvent("af-input", { detail: value, bubbles: true, composed: true }));
};

describe("the interval stepper of the frame page", () => {
  it("frame page stepper stops at 168 hours and says why", async () => {
    const r = await rig("sourceOwnAlbums");
    patchRotation(r, "own-1", { interval_minutes: 20160 });
    const { el, root } = await editor(r);
    // 14 days is outside the range the slideshow may have: the hour stepper ends at 168 and the error is on screen
    expect(field(root).max).toBe(168);
    expect(field(root).min).toBe(1);
    // the stepper sits under its row: inside a row that is not expandable it would never show
    expect(field(root).closest("af-list-item")).toBeNull();
    expect(field(root).value).toBe("336");
    expect(text(root.querySelector(".helper.err"))).toBe(MAX);
    expect(root.querySelector(".helper.err")!.getAttribute("role")).toBe("alert");
    type(root, "168");
    await el.updateComplete;
    expect(root.querySelector(".helper.err")).toBeNull();
  });

  it("frame page stepper starts at 15 minutes", async () => {
    const r = await rig("sourceOwnAlbums");
    patchRotation(r, "own-1", { interval_minutes: 45 });
    const { el, root } = await editor(r);
    expect(field(root).min).toBe(15);
    expect(field(root).max).toBe(10080);
    type(root, "10");
    await el.updateComplete;
    expect(text(root.querySelector(".helper.err"))).toBe(MIN);
    type(root, "");
    await el.updateComplete;
    expect(text(root.querySelector(".helper.err"))).toBe(MIN);
    type(root, "15");
    await el.updateComplete;
    expect(root.querySelector(".helper.err")).toBeNull();
  });

  it("save names the interval reason", async () => {
    const r = await rig("sourceOwnAlbums");
    patchRotation(r, "own-1", { interval_minutes: 20160 });
    const { el, root } = await editor(r);
    expect(save(root).getAttribute("disabled-reason")).toBe(MAX);
    // the stepper counts hours here: 10 of them are in range and free Save
    type(root, "10");
    await el.updateComplete;
    expect(save(root).getAttribute("disabled-reason")).toBe("");
  });

  it("save names the shortest interval as its reason", async () => {
    const r = await rig("sourceOwnAlbums");
    patchRotation(r, "own-1", { interval_minutes: 1 });
    const { el, root } = await editor(r);
    expect(save(root).getAttribute("disabled-reason")).toBe(MIN);
    expect(save(root).hasAttribute("disabled")).toBe(true);
    type(root, "30");
    await el.updateComplete;
    expect(save(root).hasAttribute("disabled")).toBe(false);
  });
});
