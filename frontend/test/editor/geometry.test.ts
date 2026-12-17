import { describe, expect, it } from "vitest";
import {
  clampCenter,
  cropCornersO,
  cropSize,
  dimsO,
  flipPhoto,
  getCrop,
  OtoP,
  PtoO,
  rotateQuarter,
  sCover,
  setCrop,
  solve,
  srcToO,
  A,
  upscale,
  zoomForSize,
  type Geo,
} from "../../src/editor/geometry";
import { defaultRecipe } from "../../src/editor/recipe";

const geo = (w = 1600, h = 1200): Geo => ({ w, h, rec: defaultRecipe() });
const inside = (g: Geo, pts: [number, number][]): boolean => {
  const [W, H] = dimsO(g);
  return pts.every(([x, y]) => x > -0.6 && y > -0.6 && x < W + 0.6 && y < H + 0.6);
};

describe("editor geometry: spaces", () => {
  it("swaps the size of O on odd quarter turns", () => {
    const g = geo();
    expect(dimsO(g)).toEqual([1600, 1200]);
    g.rec.q = 1;
    expect(dimsO(g)).toEqual([1200, 1600]);
  });

  it("maps the source corners onto O for a quarter turn clockwise", () => {
    const g = geo(4, 2);
    g.rec.q = 1;
    const m = srcToO(g);
    // top left of the source lands top right of O after a clockwise turn
    expect(A.ap(m, 0, 0)).toEqual([2, 0]);
    expect(A.ap(m, 4, 2)).toEqual([0, 4]);
  });

  it("flips before it turns", () => {
    const g = geo(4, 2);
    g.rec.fh = true;
    expect(A.ap(srcToO(g), 0, 0)).toEqual([4, 0]);
  });

  it("inverts the keystone exactly", () => {
    const g = geo();
    g.rec.pv = 60;
    g.rec.ph = -35;
    for (const [x, y] of [
      [100, 100],
      [800, 600],
      [1500, 1100],
    ] as [number, number][]) {
      const [px, py] = OtoP(g, x, y);
      const [ox, oy] = PtoO(g, px, py);
      expect(ox).toBeCloseTo(x, 6);
      expect(oy).toBeCloseTo(y, 6);
    }
  });
});

describe("editor geometry: clamp to cover", () => {
  it("pulls a crop that hangs off the photo back onto it", () => {
    const g = geo();
    const { c, ok } = clampCenter(g, [50, 50], 0.5, 0, 300, 400);
    expect(ok).toBe(true);
    expect(c[0]).toBeGreaterThanOrEqual(299.9);
    expect(c[1]).toBeGreaterThanOrEqual(399.9);
  });

  it("reports a crop larger than the photo as impossible", () => {
    expect(clampCenter(geo(), [800, 600], 0.1, 0, 300, 400).ok).toBe(false);
  });

  it("needs more scale once the crop is turned, and then covers only photo", () => {
    const g = geo();
    const flat = sCover(g, 0, 300, 400, [800, 600]);
    const turned = sCover(g, 10, 300, 400, [800, 600]);
    expect(turned).toBeGreaterThan(flat);
    const { c, ok } = clampCenter(g, [800, 600], turned, 10, 300, 400);
    expect(ok).toBe(true);
    expect(inside(g, cropCornersO(g, c, turned, 10, 300, 400))).toBe(true);
  });

  it("keeps the corners on the photo with straighten and perspective together", () => {
    const g = geo();
    g.rec.angle = -7.5;
    g.rec.pv = 40;
    const rect = { x: 0, y: 0, w: 300, h: 400 };
    const sol = solve(g, "3:4", rect);
    expect(inside(g, cropCornersO(g, sol.c, sol.s, g.rec.angle, rect.w, rect.h))).toBe(true);
  });
});

describe("editor geometry: crops per aspect", () => {
  it("starts automatic at the focal point and fills the frame", () => {
    const g = geo();
    const sol = solve(g, "3:4", { x: 0, y: 0, w: 300, h: 400 });
    expect(sol.auto).toBe(true);
    expect(sol.s).toBeCloseTo(sol.sFill0, 6);
    expect(sol.c).toEqual([800, 600]);
  });

  it("an explicit crop moves the focal point and leaves the other aspect automatic", () => {
    const g = geo();
    setCrop(g, [400, 600], 1.5, "3:4");
    expect(g.rec.focal).toEqual([0.25, 0.5]);
    expect(getCrop(g, "4:3").auto).toBe(true);
    expect(getCrop(g, "4:3").c).toEqual([400, 600]);
  });

  it("keeps the content under a crop when the photo turns and turns back", () => {
    const g = geo();
    setCrop(g, [400, 300], 2, "3:4");
    rotateQuarter(g, 1);
    const c = getCrop(g, "3:4").c;
    expect(c[0]).toBeCloseTo(1200 - 300, 6);
    expect(c[1]).toBeCloseTo(400, 6);
    rotateQuarter(g, -1);
    expect(getCrop(g, "3:4").c[0]).toBeCloseTo(400, 6);
    expect(g.rec.q).toBe(0);
  });

  it("carries the perspective with a quarter turn", () => {
    const g = geo();
    g.rec.pv = 30;
    rotateQuarter(g, 1);
    expect(g.rec.ph).toBe(-30);
    expect(g.rec.pv).toBe(0);
  });

  it("mirrors the crop centre, the straighten angle and the matching perspective axis", () => {
    const g = geo();
    g.rec.angle = 3;
    g.rec.ph = 20;
    setCrop(g, [400, 300], 1.2, "3:4");
    flipPhoto(g, false);
    expect(g.rec.fh).toBe(true);
    expect(g.rec.angle).toBe(-3);
    expect(g.rec.ph).toBe(-20);
    expect(getCrop(g, "3:4").c[0]).toBeCloseTo(1200, 6);
  });

  it("flips the source axis that is on screen horizontal after a quarter turn", () => {
    const g = geo();
    g.rec.q = 1;
    flipPhoto(g, false);
    expect(g.rec.fv).toBe(true);
    expect(g.rec.fh).toBe(false);
  });

  it("limits the zoom by the upscale of the original", () => {
    const g = geo(800, 600);
    setCrop(g, [400, 300], 50, "3:4");
    const sol = solve(g, "3:4", { x: 0, y: 0, w: 300, h: 400 });
    expect(sol.s).toBeCloseTo(sol.sMax, 6);
    expect(upscale(sol)).toBeLessThanOrEqual(sol.fLimit + 1e-6);
  });

  it("round trips the stored crop size through the zoom", () => {
    const g = geo();
    setCrop(g, [700, 500], 1.8, "3:4");
    const { size } = cropSize(g, "3:4");
    expect(zoomForSize(g, "3:4", size)).toBeCloseTo(1.8, 6);
    // a portrait crop of the full height of a 4:3 photo is 0.5625 of its width
    const h = geo();
    h.rec.crops["3:4"] = { cx: 0.5, cy: 0.5, z: 1 };
    expect(cropSize(h, "3:4").size).toBeCloseTo(0.5625, 6);
  });
});
