import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM lab module without types
import { clsOf, doubleExposures, frameStats, GHOST_LIMIT, GHOST_PX, ghostMax, ghostScores, panelDips, pixelGhosts, scrollJumps, sheetSummary, shrink } from "../lab/motion-checks.mjs";
import { DIM_STALE, FADE_IN, OPACITY, SCALE } from "../src/styles/motion";
import baseline from "./fixtures/motion-transitions-baseline.json";
import ghostPx from "./fixtures/motion-ghost-px.json";

const s = (t: number, scroll: Record<string, number>, restore: Record<string, string> = {}) => ({ t, scroll, restore });

describe("motion lab scroll jump check", () => {
  it("flags a deliberate jump of a layer on screen", () => {
    expect(scrollJumps([s(0, { library: 300 }), s(16, { library: 0 })])).toEqual([{ t: 16, key: "library", from: 300, to: 0 }]);
  });

  it("lets small moves pass", () => {
    expect(scrollJumps([s(0, { library: 300 }), s(16, { library: 280 })])).toEqual([]);
  });

  it("exempts a jump to exactly the position the layer marked, in the sample the mark changed", () => {
    expect(scrollJumps([s(0, { library: 300 }, { library: "0@1" }), s(16, { library: 820 }, { library: "820@2" })])).toEqual([]);
  });

  it("does not exempt a jump to another position than the mark", () => {
    expect(scrollJumps([s(0, { library: 300 }, { library: "0@1" }), s(16, { library: 600 }, { library: "820@2" })])).toHaveLength(1);
  });

  it("does not exempt a jump when the mark did not change", () => {
    expect(scrollJumps([s(0, { library: 300 }, { library: "820@2" }), s(16, { library: 820 }, { library: "820@2" })])).toHaveLength(1);
  });

  it("does not exempt another layer because one layer marked a restore", () => {
    expect(scrollJumps([s(0, { library: 300, frames: 500 }, { library: "0@1" }), s(16, { library: 300, frames: 0 }, { library: "0@2" })])).toEqual([{ t: 16, key: "frames", from: 500, to: 0 }]);
  });
});

describe("motion lab sheet summary", () => {
  const sheet = (op: number, y: number, scrimCover = true, modal = true) => ({ op, x: 0, y, visible: true, modal, scrimOp: op, scrimCover });
  it("reports first show, scrim coverage and the settle time of an opening sheet", () => {
    const out = sheetSummary([{ t: 0 }, { t: 16, sheet: sheet(0.3, 400) }, { t: 32, sheet: sheet(1, 300) }, { t: 48, sheet: sheet(1, 300) }], true);
    expect(out).toEqual({ firstSheetMs: 16, scrimFullFirst: true, sheetSettledMs: 32, measured: true });
  });

  it("reports when a closing sheet first moved and when it was gone", () => {
    const out = sheetSummary([{ t: 0, sheet: sheet(1, 300) }, { t: 16, sheet: sheet(1, 300) }, { t: 32, sheet: sheet(0.5, 400) }, { t: 48 }, { t: 64 }], false);
    expect(out).toEqual({ firstSheetMs: 32, scrimFullFirst: null, sheetSettledMs: 48, measured: true });
  });

  it("marks a run that never found a sheet as unmeasured, opening or closing (it passed every budget before)", () => {
    expect(
      sheetSummary(
        [
          { t: 0, sheet: null },
          { t: 16, sheet: null },
          { t: 32, sheet: null },
        ],
        true,
      ).measured,
    ).toBe(false);
    expect(
      sheetSummary(
        [
          { t: 0, sheet: null },
          { t: 16, sheet: null },
        ],
        false,
      ).measured,
    ).toBe(false);
  });

  it("catches a scrim that covers only part of the panel in the first frame", () => {
    expect(sheetSummary([{ t: 0 }, { t: 16, sheet: sheet(0.3, 400, false) }], true).scrimFullFirst).toBe(false);
  });
});

/*
 * Replays of earlier captures (test/fixtures/motion-transitions-baseline.json: the first run and the
 * integrated main, frames measured on their contact sheet tiles, samples and shifts as recorded).
 * That gate reported 0 blank frames and passed every one of these changes except on settle time;
 * each new check must fail them.
 */
type Rec = { frames: { t: number; fullSd: number; cells: number[] }[]; samples: Record<string, unknown>[]; layoutShifts: { value: number }[] };
const old = (baseline as unknown as { transitions: Record<string, Rec> }).transitions;
const rec = (id: string): Rec => old[id]!;

describe("motion gate: whole panel dips", () => {
  it("fails the white panel of the docked side sheet opening and closing", () => {
    expect(panelDips(rec("desktop/sheet-side-open").frames)).toEqual([17]);
    expect(panelDips(rec("desktop/sheet-side-close").frames)).toEqual([38]);
    expect(panelDips(rec("desktop/sheet-side-close-r1").frames)).toEqual([29]);
  });

  it("fails a blank page next to a sheet that keeps its own contrast (the panel sd alone missed it)", () => {
    const close = rec("desktop/sheet-side-close").frames;
    expect(close.find((f) => f.t === 38)!.fullSd).toBeGreaterThan(15);
    expect(panelDips(close.map((f) => ({ ...f, cells: [] })))).toEqual([]);
  });

  it("fails the wall's frame row that blanked during a phone's place tab change", () => {
    expect(panelDips(rec("mobile/m-wall-tab-place-1-to-2").frames)).toEqual([211, 228]);
  });

  it("fails the fade-through that dips through the bare ground between two pages", () => {
    expect(panelDips(rec("desktop/page-schedules-to-activity").frames)).toEqual(expect.arrayContaining([64, 81]));
  });

  it("fails the flat grey skeleton a phone showed for the library", () => {
    expect(panelDips(rec("mobile/m-page-frames-to-library").frames).length).toBeGreaterThan(5);
  });

  it("passes changes that never lose the page: dialogs, a sheet over the page, tabs", () => {
    for (const id of ["desktop/dialog-confirm-open", "desktop/dialog-confirm-close", "desktop/wall-tab-place-1-to-2", "desktop/library-tab-trash-to-all", "mobile/m-sheet-picker-close"]) {
      expect(panelDips(rec(id).frames), id).toEqual([]);
    }
  });

  it("measures the frame stats the dip check reads: whole panel sd and an 8 x 6 grid", () => {
    const flat = frameStats(new Array(16 * 12).fill(200), 16, 12);
    expect(flat).toEqual({ fullSd: 0, cells: new Array(48).fill(0) });
    const stripes = frameStats(
      Array.from({ length: 16 * 12 }, (_, i) => (i % 2 ? 0 : 200)),
      16,
      12,
    );
    expect(stripes.fullSd).toBe(100);
    expect(stripes.cells.every((c: number) => c === 100)).toBe(true);
  });

  it("holds a plain page that rests below 15 to 40 % of its own contrast", () => {
    expect(
      panelDips([
        { t: -10, fullSd: 10, cells: [] },
        { t: 20, fullSd: 9, cells: [] },
        { t: 40, fullSd: 10, cells: [] },
      ]),
    ).toEqual([]);
    expect(
      panelDips([
        { t: -10, fullSd: 10, cells: [] },
        { t: 20, fullSd: 3, cells: [] },
        { t: 40, fullSd: 10, cells: [] },
      ]),
    ).toEqual([20]);
  });

  it("ignores the frame before the click", () => {
    expect(
      panelDips([
        { t: -10, fullSd: 2, cells: [] },
        { t: 20, fullSd: 50, cells: [] },
      ]),
    ).toEqual([]);
  });
});

describe("motion gate: two pages at once", () => {
  it("fails the 0.11 double exposure of schedules to activity against the 0.05 limit", () => {
    expect(ghostMax(rec("desktop/page-schedules-to-activity").samples)).toBeGreaterThan(GHOST_LIMIT);
  });

  it("passes a change where one page leaves before the other shows", () => {
    const one = [
      { t: 0, pre: true, key: "a", outKey: null, inOp: 1, outOp: null, inZ: 0, outZ: null },
      { t: 16, key: "b", outKey: "a", inOp: 0, outOp: 0.5, inZ: 5, outZ: 4 },
      { t: 32, key: "b", outKey: "a", inOp: 0.5, outOp: 0, inZ: 5, outZ: 4 },
    ];
    expect(ghostMax(one)).toBe(0);
  });

  it("fails two toolbar titles drawn at once and passes a single title", () => {
    expect(doubleExposures([{ t: 65, titles: ["Rahmen", "Bibliothek"] }])).toEqual([{ t: 65, what: "titles Rahmen over Bibliothek" }]);
    expect(doubleExposures([{ t: 82, titles: ["Rahmen", "Rahmen"] }])).toHaveLength(1);
    expect(
      doubleExposures([
        { t: 65, titles: ["Bibliothek"] },
        { t: 0, pre: true, titles: ["a", "b"] },
      ]),
    ).toEqual([]);
  });

  it("fails an old page that fades to 0 without resting at 0 (it comes back when the fade ends first)", () => {
    expect(doubleExposures([{ t: 40, titles: [], exposed: ["frames"] }])).toHaveLength(1);
    expect(doubleExposures([{ t: 40, titles: [], exposed: [] }])).toEqual([]);
  });
});

describe("motion gate: layout shift", () => {
  it("counts the 444 px side sheet shift the old 0.1 limit let through", () => {
    expect(clsOf(rec("desktop/sheet-side-open").layoutShifts)).toBeGreaterThan(0);
    expect(clsOf(rec("desktop/sheet-side-close").layoutShifts)).toBeGreaterThan(0);
  });

  it("is 0 for a change that moves nothing", () => {
    expect(clsOf(rec("desktop/wall-tab-place-1-to-2").layoutShifts)).toBe(0);
    expect(clsOf([])).toBe(0);
  });
});

/*
 * Replays of captured frames (test/fixtures/motion-ghost-px.json): an earlier side sheet ran a
 * view transition that cross-faded the old page over the relaid one, and the layer weight check
 * read 0 for it. The pixel check must fail those frames and pass slides and fades.
 */
type Grid = { t: number; w: number; h: number; lum: number[] };
const px = (ghostPx as unknown as { transitions: Record<string, { frames: { t: number; w: number; h: number; lum: string }[] }> }).transitions;
const grids = (id: string): Grid[] => px[id]!.frames.map((f) => ({ ...f, lum: [...Buffer.from(f.lum, "base64")] }));

describe("motion gate: ghost double exposure on screen", () => {
  it("fails the side sheet closing that drew the detail page twice (view transition cross-fade)", () => {
    expect(pixelGhosts(grids("desktop/sheet-side-close"))).toEqual([120, 170, 204]);
  });

  it("fails the side sheet opening that cross-faded the old layout over the new one", () => {
    expect(pixelGhosts(grids("desktop/sheet-side-open"))).toEqual([95, 129, 145]);
  });

  it("passes a page fade, a push and a pop that never draw both pages at their places", () => {
    for (const id of ["desktop/page-wall-to-frames", "mobile/m-frames-list-to-detail", "mobile/m-frames-detail-to-list"]) {
      expect(pixelGhosts(grids(id)), id).toEqual([]);
    }
  });

  const page = (w: number, h: number, bar: number): number[] => Array.from({ length: w * h }, (_, i) => (i % w === bar || i % w === bar + 1 ? 0 : 255));
  const blend = (a: number[], b: number[], k: number): number[] => a.map((v, i) => Math.round(v * (1 - k) + b[i]! * k));

  it("fails an even cross-fade of two synthetic pages and passes a fade through the ground", () => {
    const a = page(40, 20, 8);
    const b = page(40, 20, 28);
    const ground = new Array(800).fill(255);
    const f = (t: number, lum: number[]) => ({ t, w: 40, h: 20, lum });
    expect(pixelGhosts([f(-10, a), f(16, blend(a, b, 0.5)), f(300, b)])).toEqual([16]);
    expect(pixelGhosts([f(-10, a), f(16, blend(a, ground, 0.8)), f(32, blend(ground, b, 0.2)), f(300, b)])).toEqual([]);
  });

  it("ignores a change with nothing to double and frames of another size", () => {
    const a = page(40, 20, 8);
    const f = (t: number, lum: number[], w = 40, h = 20) => ({ t, w, h, lum });
    expect(ghostScores([f(-10, a), f(16, a), f(300, a)])).toEqual([]);
    expect(ghostScores([f(-10, a), f(300, page(40, 20, 28))])).toEqual([]);
    expect(ghostScores([f(-10, a), f(16, new Array(400).fill(0), 20, 20), f(300, page(40, 20, 28))])).toEqual([]);
  });

  it("shrinks a luminance map by box average to the grid width", () => {
    expect(shrink([0, 100, 200, 100, 0, 100, 200, 100], 4, 2, 2)).toEqual({ lum: [50, 150], w: 2, h: 1 });
    expect(shrink([1, 2, 3, 4], 2, 2, GHOST_PX.width)).toEqual({ lum: [1, 2, 3, 4], w: 2, h: 2 });
  });
});

describe("motion constants for keyframes", () => {
  it("FADE_IN is the one opacity pair every plain appear shares", () => {
    expect(FADE_IN).toEqual([{ opacity: 0 }, { opacity: 1 }]);
  });

  it("OPACITY and SCALE hold the literals a keyframe would otherwise carry", () => {
    expect(OPACITY).toEqual({ ghost: 0.85, dimStale: DIM_STALE });
    expect(SCALE.ghost).toBeLessThan(1);
    expect(SCALE.lift).toBeGreaterThan(1);
  });
});
