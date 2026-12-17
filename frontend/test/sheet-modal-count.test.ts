// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AfSheet } from "../src/components/af-sheet";
import "../src/components/af-sheet";
import { topLayers } from "../src/components/top-layer";
import { layerPhaseContext, type LayerPhase } from "../src/data/activity";
import { DOCK_EVENT, MODAL_EVENT, type PanelSize } from "../src/data/layout";
import { made, panel } from "./sheet-rig";

// no animation engine: sheets open and close at once, as under the motion helpers' fallback
(HTMLElement.prototype as { animate?: unknown }).animate = undefined;

afterEach(() => {
  for (const el of made.splice(0)) el.remove();
  topLayers.clear();
});

describe("the modal count waits for the sheet (SHEETS-PICKER-OPEN-CLOSE)", () => {
  afterEach(() => {
    (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
  });

  /** Animations that run until the test finishes them: entrance and exit are still running. */
  let finishAll: (() => void)[] = [];
  function heldAnimations(): void {
    finishAll = [];
    (HTMLElement.prototype as { animate?: unknown }).animate = () => {
      let done!: () => void;
      const finished = new Promise<void>((ok) => (done = ok));
      finishAll.push(done);
      return { finished, cancel() {} };
    };
  }
  const frames = (n: number) =>
    new Promise<void>((ok) => {
      const step = (left: number): unknown => (left ? requestAnimationFrame(() => step(left - 1)) : ok());
      step(n);
    });

  async function counted(size: PanelSize): Promise<{ sheet: AfSheet; counts: number[] }> {
    heldAnimations();
    const counts: number[] = [];
    const { root } = panel(size);
    root.addEventListener(MODAL_EVENT, (e) => counts.push((e as CustomEvent<number>).detail));
    const sheet = document.createElement("af-sheet") as AfSheet;
    sheet.heading = "Bild wählen";
    root.append(sheet);
    return { sheet, counts };
  }

  for (const size of ["narrow", "medium"] as const) {
    it(`${size}: hides the navigation once the slide has finished, and brings it back while the sheet leaves`, async () => {
      const { sheet, counts } = await counted(size);
      sheet.open = true;
      await sheet.updateComplete;
      await Promise.resolve();
      expect(counts, "in the frame the slide starts").toEqual([]);
      await frames(3);
      expect(counts, "the slide still runs: no relayout under it").toEqual([]);
      for (const done of finishAll) done();
      await vi.waitFor(() => expect(counts, "the sheet is in place").toEqual([1]));
      sheet.open = false;
      await sheet.updateComplete;
      await Promise.resolve();
      expect(counts, "in the frame the exit starts").toEqual([1]);
      await frames(3);
      expect(counts, "the exit runs, the navigation is back").toEqual([1, -1]);
    });
  }

  it("a sheet closed in the frame it opened never counts", async () => {
    const { sheet, counts } = await counted("narrow");
    sheet.open = true;
    await sheet.updateComplete;
    sheet.open = false;
    await sheet.updateComplete;
    await frames(4);
    expect(counts).toEqual([]);
  });

  it("a docked sheet makes room after its first frame, not in the click's own, and never counts as modal", async () => {
    heldAnimations();
    const counts: number[] = [];
    const docks: number[] = [];
    const { root } = panel("wide");
    root.addEventListener(MODAL_EVENT, (e) => counts.push((e as CustomEvent<number>).detail));
    root.addEventListener(DOCK_EVENT, (e) => docks.push((e as CustomEvent<number>).detail));
    const sheet = document.createElement("af-sheet") as AfSheet;
    root.append(sheet);
    sheet.open = true;
    await sheet.updateComplete;
    await Promise.resolve();
    expect(docks, "the relayout waits for the slide's first frame").toEqual([]);
    await vi.waitFor(() => expect(docks.at(-1)).toBeGreaterThan(0));
    sheet.open = false;
    await sheet.updateComplete;
    await Promise.resolve();
    expect(docks.at(-1)).toBe(0);
    await frames(3);
    expect(counts).toEqual([]);
  });
});

describe("a sheet in a layer that goes away", () => {
  async function inLayer(size: PanelSize): Promise<{ sheet: AfSheet; counts: number[]; closes: number[]; phase: (p: LayerPhase) => void }> {
    const counts: number[] = [];
    const closes: number[] = [];
    const { host, root } = panel(size);
    const provider = new ContextProvider(host, { context: layerPhaseContext, initialValue: "active" as LayerPhase });
    root.addEventListener(MODAL_EVENT, (e) => counts.push((e as CustomEvent<number>).detail));
    root.addEventListener("af-close", () => closes.push(1));
    const sheet = document.createElement("af-sheet") as AfSheet;
    sheet.heading = "Filter";
    root.append(sheet);
    sheet.open = true;
    await sheet.updateComplete;
    await new Promise((ok) => setTimeout(ok, 30));
    return { sheet, counts, closes, phase: (p) => provider.setValue(p) };
  }

  for (const size of ["narrow", "medium"] as const) {
    it(`${size}: gives the count back at once when its layer leaves and counts once when it returns`, async () => {
      const { sheet, counts, closes, phase } = await inLayer(size);
      expect(counts).toEqual([1]);
      phase("outgoing");
      expect(counts, "the page on screen is no longer locked").toEqual([1, -1]);
      phase("hidden");
      expect(counts).toEqual([1, -1]);
      expect(sheet.open, "the host still owns the sheet").toBe(true);
      expect(closes, "no af-close: a host would navigate or ask to discard").toEqual([]);
      phase("active");
      await sheet.updateComplete;
      expect(counts).toEqual([1, -1, 1]);
      sheet.open = false;
      await sheet.updateComplete;
      await new Promise((ok) => setTimeout(ok, 30));
      expect(counts).toEqual([1, -1, 1, -1]);
    });
  }

  it("leaves the Escape stack while away and rejoins it when the layer returns", async () => {
    const { sheet, closes, phase } = await inLayer("medium");
    phase("hidden");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(closes).toEqual([]);
    phase("active");
    await sheet.updateComplete;
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(closes).toEqual([1]);
  });

  it("a sheet opened while its layer is hidden counts only once the layer shows", async () => {
    const counts: number[] = [];
    const { host, root } = panel("narrow");
    const provider = new ContextProvider(host, { context: layerPhaseContext, initialValue: "hidden" as LayerPhase });
    root.addEventListener(MODAL_EVENT, (e) => counts.push((e as CustomEvent<number>).detail));
    const sheet = document.createElement("af-sheet") as AfSheet;
    root.append(sheet);
    sheet.open = true;
    await sheet.updateComplete;
    await new Promise((ok) => setTimeout(ok, 30));
    expect(counts).toEqual([]);
    provider.setValue("active");
    await sheet.updateComplete;
    expect(counts).toEqual([1]);
  });
});
