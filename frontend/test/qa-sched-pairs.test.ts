// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { editorOf, mount, q, qa, settle, toastTexts } from "./support/qa-sched-mount";

beforeAll(() => {
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  setLanguage("de", "24");
  document.body.innerHTML = "";
});

/**
 * The editor's own options, all pairs: target (frame, place) x kind (interval, windows) x unit (min, h) x order
 * (shuffle, in order) x language (de, en). The eight rows are the first five columns of the L8 orthogonal array, so
 * every pair of two options meets at least once. Each row is set through the controls and saved through the store.
 */
describe("schedule editor, all pairs of its options", () => {
  const L8 = [
    [0, 0, 0, 0, 0],
    [0, 0, 0, 1, 1],
    [0, 1, 1, 0, 0],
    [0, 1, 1, 1, 1],
    [1, 0, 1, 0, 1],
    [1, 0, 1, 1, 0],
    [1, 1, 0, 0, 1],
    [1, 1, 0, 1, 0],
  ] as const;
  for (const [target, kind, unit, order, lang] of L8) {
    const name = `${target ? "place" : "frame"}, ${kind ? "windows" : "interval"}, ${unit ? "h" : "min"}, ${order ? "in order" : "shuffle"}, ${lang ? "en" : "de"}`;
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
      const segs = qa<HTMLElement & { options: { id: string }[] }>(editor, "af-segmented");
      if (kind) segs.find((s) => s.options.some((o) => o.id === "windows"))!.dispatchEvent(new CustomEvent("af-change", { detail: "windows" }));
      await settle(editor);
      q(editor, "af-segmented.unit")!.dispatchEvent(new CustomEvent("af-change", { detail: unit ? "h" : "min" }));
      await settle(editor);
      q(editor, "af-field.interval")!.dispatchEvent(new CustomEvent("af-input", { detail: unit ? "2" : "30" }));
      if (order)
        qa<HTMLElement & { options: { id: string }[] }>(editor, "af-segmented")
          .find((s) => s.options.some((o) => o.id === "sequential"))!
          .dispatchEvent(new CustomEvent("af-change", { detail: "sequential" }));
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
      expect(rotation.windows).toHaveLength(kind ? 1 : 0);
      expect(store.state.rotations).toHaveLength(3);
      expect(toastTexts(store)).toContain(lang ? "Slideshow created" : "Diashow angelegt");
    });
  }
});
