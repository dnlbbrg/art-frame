// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { chooseOften, editorOf, mount, q, qa, settle, toastTexts } from "./support/schedules-editor-mount";

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  setLanguage("de", "24");
  document.body.innerHTML = "";
});

/**
 * The editor's own options, all pairs: target (frame, place) x unit (a preset in minutes, hours under "Andere") x order (shuffle, in order) x language
 * (de, en). The eight rows are four columns of the L8 orthogonal array, so every pair of two options meets at least
 * once. Each row is set through the controls and saved through the store.
 */
describe("schedule editor, all pairs of its options", () => {
  const L8 = [
    [0, 0, 0, 0],
    [0, 0, 1, 1],
    [0, 1, 0, 0],
    [0, 1, 1, 1],
    [1, 1, 0, 1],
    [1, 1, 1, 0],
    [1, 0, 0, 1],
    [1, 0, 1, 0],
  ] as const;
  for (const [target, unit, order, lang] of L8) {
    const name = `${target ? "place" : "frame"}, ${unit ? "h" : "min"}, ${order ? "in order" : "shuffle"}, ${lang ? "en" : "de"}`;
    it(name, async () => {
      const { view, store, sent } = await mount("default", { path: "/schedules/new", lang: lang ? "en" : "de" });
      const editor = editorOf(view);
      await settle(editor);
      const pickName = target ? "Büro" : "Sofa";
      const own = (i: Element): string =>
        [...i.childNodes]
          .filter((n) => n.nodeType === 3)
          .map((n) => n.textContent)
          .join("")
          .trim();
      const pick = qa(editor, ".picks af-list-item").find((i) => own(i) === pickName)!;
      pick.dispatchEvent(new CustomEvent("af-activate"));
      await settle(editor);
      await chooseOften(editor, unit ? { value: "2", unit: "hours" } : 30);
      if (order) q(editor, '[data-key="sequential"]')!.dispatchEvent(new CustomEvent("af-activate"));
      await settle(editor);
      const save = qa<HTMLElement & { disabled: boolean }>(editor, ".actions af-button").at(-1)!;
      expect(save.getAttribute("disabled-reason") ?? "").toBe("");
      save.click();
      await settle(view);
      const rotation = sent.filter((c) => c.type === "artframe_studio/rotation/upsert").at(-1)!.payload.rotation;
      expect(rotation).toMatchObject({
        target_type: target ? "place" : "frame",
        interval_minutes: unit ? 120 : 30,
        order: order ? "sequential" : "shuffle",
        enabled: true,
      });
      // a new slideshow runs always: no rules, holding outside them, no conditions
      expect([rotation.rules, rotation.outside, rotation.conditions]).toEqual([[], "hold", []]);
      expect(store.state.rotations).toHaveLength(3);
      expect(toastTexts(store)).toContain(lang ? "Slideshow created" : "Diashow angelegt");
    });
  }
});
