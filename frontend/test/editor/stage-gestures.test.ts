// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "../../src/editor/strings";
import { cropOf as crop, mountZoomable as open, pointer, stageKey, stubStudioEnvironment, type Rig } from "../support/editor-rig";

beforeEach(stubStudioEnvironment);
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

/** The photo point under a stage point, in O px. */
const photoAt = (r: Rig, x: number, y: number): [number, number] => {
  const sol = r.d.solve();
  const rc = [sol.rect.x + sol.rect.w / 2, sol.rect.y + sol.rect.h / 2];
  return [sol.c[0] + (x - rc[0]!) / sol.s, sol.c[1] + (y - rc[1]!) / sol.s];
};

/** Two fingers spread symmetrically about (mx, my) from distance d0 to d1 in `steps` moves. */
function pinch(r: Rig, mx: number, my: number, d0: number, d1: number, steps = 20): void {
  pointer(r.area, "pointerdown", 1, mx - d0 / 2, my);
  pointer(r.area, "pointerdown", 2, mx + d0 / 2, my);
  for (let i = 1; i <= steps; i += 1) {
    const d = d0 + ((d1 - d0) * i) / steps;
    pointer(r.area, "pointermove", 1, mx - d / 2, my);
    pointer(r.area, "pointermove", 2, mx + d / 2, my);
  }
}
const lift = (r: Rig): void => {
  pointer(r.area, "pointerup", 1, 0, 0);
  pointer(r.area, "pointerup", 2, 0, 0);
};

describe("a second finger during another touch gesture", () => {
  it("finishes a handle drag instead of leaving the stage on the half dragged rectangle", async () => {
    const r = await open();
    const handle = r.root.querySelector('[data-h="se"]')!;
    pointer(handle, "pointerdown", 1, 800, 575);
    pointer(r.area, "pointermove", 1, 740, 530);
    expect(r.d.S.g.resize).toBeTruthy();
    pointer(r.area, "pointerdown", 2, 300, 300);
    expect(r.d.S.g.resize).toBeFalsy();
    lift(r);
    expect(r.d.S.g.resize).toBeFalsy();
  });

  it("ends the held comparison when the fingers go on to pinch", async () => {
    const r = await open();
    pointer(r.area, "pointerdown", 1, 500, 350);
    vi.advanceTimersByTime(400);
    expect(r.d.S.compare).toBe("original");
    pointer(r.area, "pointerdown", 2, 560, 350);
    expect(r.d.S.compare).toBeNull();
    lift(r);
    expect(r.d.S.compare).toBeNull();
  });

  it("keeps the zoom of a pinch when a palm touches down meanwhile", async () => {
    const r = await open();
    pinch(r, 500, 350, 100, 250);
    pointer(r.area, "pointerdown", 3, 100, 100);
    lift(r);
    pointer(r.area, "pointerup", 3, 100, 100);
    expect(crop(r).z).toBeGreaterThan(2);
    expect(r.d.S.hist).toHaveLength(2);
    expect(r.api.isDirty()).toBe(true);
    expect(r.d.S.save).toBe("dirty");
  });
});

describe("pinching", () => {
  it("keeps the photo under the fingers while zooming about a point off the centre", async () => {
    const r = await open();
    const before = photoAt(r, 700, 300);
    pinch(r, 700, 300, 100, 220);
    expect(crop(r).z).toBeGreaterThan(1.8);
    const after = photoAt(r, 700, 300);
    expect(Math.hypot(after[0] - before[0], after[1] - before[1])).toBeLessThan(2);
  });

  it("starts the next pinch from the crop it has, also after an undo", async () => {
    const r = await open();
    pinch(r, 700, 300, 100, 220);
    lift(r);
    r.d.undo();
    expect(crop(r).z).toBeCloseTo(1, 2);
    const before = photoAt(r, 640, 330);
    pinch(r, 640, 330, 100, 200);
    const after = photoAt(r, 640, 330);
    expect(Math.hypot(after[0] - before[0], after[1] - before[1])).toBeLessThan(2);
  });
});

describe("the overview and a pinch", () => {
  it("opens when the fingers close at the full crop and closes again when they spread", async () => {
    const r = await open();
    pinch(r, 500, 350, 200, 100);
    lift(r);
    expect(r.d.S.overview).toBe(true);
    const histBefore = r.d.S.hist.length;
    const rec = JSON.stringify(r.d.S.rec);
    pinch(r, 500, 350, 100, 220);
    lift(r);
    expect(r.d.S.overview).toBe(false);
    expect(JSON.stringify(r.d.S.rec)).toBe(rec);
    expect(r.d.S.hist).toHaveLength(histBefore);
  });
});

describe("a double click or double tap", () => {
  const click = (r: Rig, type: "mouse" | "touch"): void => {
    pointer(r.area, "pointerdown", 1, 600, 300, type);
    pointer(r.area, "pointerup", 1, 600, 300, type);
  };
  const dblclick = (r: Rig): void => void r.area.dispatchEvent(new MouseEvent("dblclick", { clientX: 600, clientY: 300, bubbles: true }));

  it("zooms to 200 % once for a mouse, however fast the clicks are", async () => {
    const r = await open();
    click(r, "mouse");
    click(r, "mouse");
    dblclick(r);
    expect(crop(r).z).toBeCloseTo(2, 2);
    expect(r.d.S.hist).toHaveLength(2);
  });

  it("zooms once for a touch double tap, also when the browser sends a dblclick after it", async () => {
    const r = await open();
    click(r, "touch");
    click(r, "touch");
    dblclick(r);
    expect(crop(r).z).toBeCloseTo(2, 2);
    expect(r.d.S.hist).toHaveLength(2);
  });
});

describe("arrow keys on the stage", () => {
  const nudge = (r: Rig, key: string, times = 1): void => {
    for (let i = 0; i < times; i += 1) stageKey(r, key, { shiftKey: true });
  };
  const step = (r: Rig): number => (0.1 * r.d.solve().rect.w) / r.d.solve().s;

  it("move the picture back at once after pushing against the edge", async () => {
    const r = await open();
    r.area.focus();
    r.d.zoomTo(2);
    nudge(r, "ArrowRight", 60);
    const edge = crop(r).c[0];
    nudge(r, "ArrowLeft");
    expect(edge - crop(r).c[0]).toBeGreaterThan(step(r) * 0.5);
  });

  it("start from the restored position after an undo", async () => {
    const r = await open();
    r.area.focus();
    r.d.zoomTo(2);
    const start = crop(r).c[0];
    nudge(r, "ArrowRight", 60);
    vi.advanceTimersByTime(900);
    r.d.undo();
    expect(crop(r).c[0]).toBeCloseTo(start, 1);
    nudge(r, "ArrowRight");
    expect(crop(r).c[0] - start).toBeCloseTo(step(r), 0);
  });
});
