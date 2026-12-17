import { describe, expect, it } from "vitest";
import { entryOffset, pad, placeWallLabel, sampleWall, WALL_SPLIT, type Box, type WallGrid } from "../src/views/wall/labels";

const size = { w: 100, h: 36 };
const opts = { gap: 6, inset: 8 };
const bounds: Box = { x: 0, y: 0, w: 800, h: 500 };
const frame = (x: number, y: number, over: Partial<Box> = {}): Box => ({ x, y, w: 60, h: 80, ...over });
const hit = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const boxOf = (l: { x: number; y: number }): Box => ({ x: l.x, y: l.y, w: size.w, h: size.h });

describe("placeWallLabel", () => {
  it("hangs a free frame's label below, left edges aligned, 6 px away", () => {
    expect(placeWallLabel(frame(200, 100), size, bounds, [], opts)).toEqual({ side: "below", x: 200, y: 100 + 80 + 6 });
  });

  it("takes the right aligned spot below when the left one would leave the photo", () => {
    const l = placeWallLabel(frame(760, 100, { w: 30 }), size, bounds, [], opts);
    expect(l).toEqual({ side: "below", x: 790 - 100, y: 186 });
  });

  it("goes above a frame near the bottom", () => {
    const l = placeWallLabel(frame(200, 400), size, bounds, [], opts);
    expect(l).toEqual({ side: "above", x: 200, y: 400 - 6 - 36 });
  });

  it("a neighbour 10 px below forces the next candidate", () => {
    const own = frame(200, 100);
    const neighbour = frame(200, 190, { h: 60 });
    const l = placeWallLabel(own, size, bounds, [neighbour], opts);
    expect(l.side).not.toBe("below");
    expect(hit(boxOf(l), neighbour)).toBe(false);
  });

  it("sends a frame in the top right corner to the left or below, never off the photo", () => {
    const own = frame(730, 10, { w: 50, h: 70 });
    const l = placeWallLabel(own, size, bounds, [], opts);
    expect(l.x + size.w).toBeLessThanOrEqual(792);
    expect(hit(boxOf(l), own)).toBe(false);
  });

  it("goes to the left of a frame in the top right corner when below and above are taken", () => {
    const own = frame(730, 10, { w: 50, h: 70 });
    const below = { x: 600, y: 80, w: 200, h: 60 };
    const l = placeWallLabel(own, size, bounds, [below], opts);
    expect(l.side).toBe("left");
    expect(l.x).toBe(730 - 6 - 100);
  });

  it("never intersects any frame, the own one included, and stays inside the photo inset", () => {
    const frames = [frame(100, 100), frame(180, 100), frame(260, 100), frame(340, 60, { h: 120 }), frame(20, 380)];
    for (const own of frames) {
      const others = frames.filter((f) => f !== own).map((f) => pad(f, 8));
      const l = placeWallLabel(own, size, bounds, others, opts);
      const box = boxOf(l);
      for (const f of frames) expect(hit(box, f)).toBe(false);
      expect(box.x).toBeGreaterThanOrEqual(8);
      expect(box.y).toBeGreaterThanOrEqual(8);
      expect(box.x + size.w).toBeLessThanOrEqual(792);
      expect(box.y + size.h).toBeLessThanOrEqual(492);
    }
  });

  it("keeps the second label off the first", () => {
    const a = frame(200, 100);
    const b = frame(230, 100);
    const first = placeWallLabel(a, size, bounds, [pad(b, 8)], opts);
    const second = placeWallLabel(b, size, bounds, [pad(a, 8), pad(boxOf(first), 4)], opts);
    expect(hit(boxOf(second), pad(boxOf(first), 4))).toBe(false);
  });

  it("slides into the photo when every spot is crowded", () => {
    // the photo is as high as the frame: no spot is free, the least bad one comes back inside the inset
    const tight: Box = { x: 0, y: 0, w: 150, h: 100 };
    const l = placeWallLabel({ x: 20, y: 10, w: 110, h: 80 }, size, tight, [], opts);
    expect(l.x).toBeGreaterThanOrEqual(8);
    expect(l.x + size.w).toBeLessThanOrEqual(142);
    expect(l.y).toBeGreaterThanOrEqual(8);
    expect(l.y + size.h).toBeLessThanOrEqual(92);
  });

  it("starts a label 4 px further out on its own side", () => {
    expect(entryOffset("below", 4)).toEqual({ dx: 0, dy: 4 });
    expect(entryOffset("above", 4)).toEqual({ dx: 0, dy: -4 });
    expect(entryOffset("right", 4)).toEqual({ dx: 4, dy: 0 });
    expect(entryOffset("left", 4)).toEqual({ dx: -4, dy: 0 });
  });
});

describe("sampleWall", () => {
  const grid = (lum: (x: number, y: number) => number): WallGrid => ({ w: 48, h: 32, lum: Array.from({ length: 48 * 32 }, (_, i) => lum(i % 48, Math.floor(i / 48))) });
  const photo = { w: 480, h: 320 };
  const box = { x: 100, y: 100, w: 100, h: 40 };

  it("gives a black label on a light wall, not mixed", () => {
    expect(
      sampleWall(
        grid(() => 0.6),
        box,
        photo,
      ),
    ).toEqual({ tone: "ink", mixed: false });
  });

  it("gives a white label on a dark wall, not mixed", () => {
    expect(
      sampleWall(
        grid(() => 0.02),
        box,
        photo,
      ),
    ).toEqual({ tone: "paper", mixed: false });
  });

  it("marks a label over half dark and half light wall as mixed", () => {
    // the box (plus 4 px) covers cells 9 to 21: dark to the left of cell 15, light to the right
    const out = sampleWall(
      grid((x) => (x < 15 ? 0.02 : 0.6)),
      box,
      photo,
    );
    expect(out.mixed).toBe(true);
  });

  it("splits at 0.179: just above is ink, just below is paper", () => {
    expect(
      sampleWall(
        grid(() => WALL_SPLIT + 0.01),
        box,
        photo,
      ).tone,
    ).toBe("ink");
    expect(
      sampleWall(
        grid(() => WALL_SPLIT - 0.01),
        box,
        photo,
      ).tone,
    ).toBe("paper");
  });

  it("stays on the plain wall rule when the box lies off the grid", () => {
    expect(
      sampleWall(
        grid(() => 0.02),
        { x: 2000, y: 2000, w: 10, h: 10 },
        photo,
      ),
    ).toEqual({ tone: "ink", mixed: false });
  });
});
