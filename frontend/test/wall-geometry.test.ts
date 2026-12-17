import { describe, expect, it } from "vitest";
import type { Placement } from "../src/api/contract";
import {
  PHOTO_ASPECT,
  clampPlacement,
  cropWindow,
  editWindow,
  freeSlot,
  heightFor,
  nudge,
  orientationOf,
  rectOf,
  turnPlacement,
  nextMounting,
  rescaleWall,
  inSlot,
  wallMm,
  atWallScale,
  DEFAULT_SHAPE,
  type Shape,
} from "../src/views/wall/geometry";
import { wideWindow } from "../src/views/wall/wall-wide";
import { frameGeometry } from "../src/data/frame-specs";

const P: Shape = DEFAULT_SHAPE;
const L: Shape = { w: DEFAULT_SHAPE.h, h: DEFAULT_SHAPE.w };
const shape = (gen: 1 | 2, size: "7.1" | "7.3" | "13.3" | "31.5", o: "portrait" | "landscape" = "portrait"): Shape => {
  const g = frameGeometry(gen, size, o);
  return { w: g.w, h: g.h };
};

const p = (over: Partial<Placement> = {}): Placement => ({ device_id: "A", x: 0.4, y: 0.3, width: 0.12, rotation: 0, ...over });

describe("wall geometry", () => {
  it("derives orientation from the frame's mounting only", () => {
    expect(orientationOf(0)).toBe("portrait");
    expect(orientationOf(90)).toBe("landscape");
    expect(orientationOf(180)).toBe("portrait");
    expect(orientationOf(270)).toBe("landscape");
    // a legacy placement rotation does not change the drawn shape
    expect(rectOf(p({ rotation: 90 }), P)).toEqual(rectOf(p(), P));
  });

  it("computes frame height in photo fractions from the real outer aspect", () => {
    // 0.12 of a 1200 px wide photo is 144 px wide, so 180.7 px high on an 800 px high photo
    expect(heightFor(0.12, P) * 800).toBeCloseTo(144 * (33.5 / 26.7), 1);
    expect(heightFor(0.12, L) * 800).toBeCloseTo(144 * (26.7 / 33.5) * (1200 / 1200), 1);
    expect(PHOTO_ASPECT).toBe(1.5);
  });

  it("keeps the whole frame on the photo, as the backend does, and the width the wall's scale gives it", () => {
    expect(clampPlacement(p({ width: 1.4 }), P).width).toBe(1);
    // a 7.1 in next to a 31.5 in is narrower than MIN_WIDTH on the wall's scale and stays so
    expect(clampPlacement(p({ width: 0.015 }), P).width).toBe(0.015);
    const far = clampPlacement(p({ x: 5, y: 5 }), P);
    const r = rectOf(far, P);
    expect(r.x + r.w).toBeCloseTo(1, 3);
    expect(r.y + r.h).toBeCloseTo(1, 3);
    const near = clampPlacement(p({ x: -5, y: -5 }), P);
    expect(near.x).toBe(0);
    expect(near.y).toBe(0);
  });

  it("turns the frame around the centre and keeps the long side", () => {
    const start = p({ rotation: 90 });
    const before = rectOf(start, P);
    expect(nextMounting(0)).toBe(90);
    expect(nextMounting(270)).toBe(0);
    const turned = turnPlacement(start, P, L);
    expect(turned.rotation).toBe(0);
    const after = rectOf(turned, L);
    expect(after.x + after.w / 2).toBeCloseTo(before.x + before.w / 2, 2);
    expect(after.y + after.h / 2).toBeCloseTo(before.y + before.h / 2, 2);
    // portrait height (H units) equals landscape width (H units)
    expect(after.w * PHOTO_ASPECT).toBeCloseTo(before.h, 2);
    const back = rectOf(turnPlacement(turned, L, P), P);
    expect(back.w).toBeCloseTo(before.w, 3);
  });

  it("nudges within the clamp", () => {
    expect(nudge(p(), P, 0.01, -0.02)).toMatchObject({ x: 0.41, y: 0.28 });
  });

  it("a frame's height follows its own outer aspect", () => {
    // Gen 1 13.3 is 310 x 410 upright, Gen 2 7.1 is 172 x 208
    expect(heightFor(0.1, shape(1, "13.3")) / (0.1 * PHOTO_ASPECT)).toBeCloseTo(410 / 310, 5);
    expect(heightFor(0.1, shape(2, "7.1")) / (0.1 * PHOTO_ASPECT)).toBeCloseTo(208 / 172, 5);
  });

  it("a Gen 1 and a Gen 2 of 13.3 on one wall keep 410 : 335", () => {
    const shapes: Record<string, Shape> = { A: shape(1, "13.3", "landscape"), B: shape(2, "13.3", "landscape") };
    const wall = rescaleWall([p({ device_id: "B", x: 0.6 })], p({ device_id: "A", width: 0.2 }), (id) => shapes[id]);
    const a = wall.find((x) => x.device_id === "A")!;
    const b = wall.find((x) => x.device_id === "B")!;
    expect(a.width / b.width).toBeCloseTo(410 / 335, 3);
  });

  it("a legacy wall with a Gen 1 and a Gen 2 of 13.3 at equal stored widths is drawn 410 : 335", () => {
    const shapes: Record<string, Shape> = { A: shape(1, "13.3", "landscape"), B: shape(2, "13.3", "landscape") };
    const stored = [p({ device_id: "A", x: 0.1, width: 0.1 }), p({ device_id: "B", x: 0.6, width: 0.1 })];
    const drawn = atWallScale(stored, (id) => shapes[id], null);
    // the first placement fixes the scale: A keeps its width, B takes its real width on it
    expect(drawn[0]).toEqual(stored[0]);
    expect(drawn[0]!.width / drawn[1]!.width).toBeCloseTo(410 / 335, 3);
  });

  it("the place's wall width wins, so a frame resized in its settings changes size around its centre", () => {
    // B was a 13.3 in Gen 2 at 0.1 of a 3350 mm wall; its settings now say 31.5 in
    const shapes: Record<string, Shape> = { A: shape(2, "13.3", "landscape"), B: shape(2, "31.5", "landscape") };
    const stored = [p({ device_id: "B", x: 0.2, y: 0.3, width: 0.1 }), p({ device_id: "A", x: 0.6, width: 0.1 })];
    const drawn = atWallScale(stored, (id) => shapes[id], 3350);
    const b = drawn.find((x) => x.device_id === "B")!;
    expect(b.width).toBeCloseTo(761 / 3350, 4);
    expect(b.x + b.width / 2).toBeCloseTo(0.25, 4);
    expect(drawn.find((x) => x.device_id === "A")!.width).toBeCloseTo(0.1, 4);
  });

  it("resizing one frame rescales the whole wall", () => {
    const shapes: Record<string, Shape> = { A: shape(2, "31.5", "landscape"), B: shape(2, "7.1") };
    const start = [p({ device_id: "A", x: 0.1, width: 0.3 }), p({ device_id: "B", x: 0.6, width: 0.3 * (172 / 761) })];
    const grown = rescaleWall(start, { ...start[0]!, width: 0.4 }, (id) => shapes[id]);
    const b = grown.find((x) => x.device_id === "B")!;
    expect(b.width).toBeCloseTo(0.4 * (172 / 761), 4);
    expect(wallMm(grown, (id) => shapes[id])).toBeCloseTo(761 / 0.4, 1);
    // a frame put into a slot takes its real width on that scale, not the slot's
    const placed = inSlot(p({ device_id: "B" }), { x: 0.7, y: 0.2, width: 0.12 }, grown, (id) => shapes[id]);
    expect(placed.width).toBeCloseTo(0.4 * (172 / 761), 4);
  });

  it("picks the first free default slot, else a spot of the slots' size on their row next to them", () => {
    const slots = [
      { x: 0.1, y: 0.2, width: 0.1 },
      { x: 0.6, y: 0.2, width: 0.1 },
    ];
    expect(freeSlot(slots, [p({ x: 0.1, y: 0.2 })])).toEqual(slots[1]);
    // both slots taken: the same size on the same row, clear of both frames and the label slips under them
    const none = freeSlot(slots, [p({ x: 0.1, y: 0.2 }), p({ x: 0.6, y: 0.2 })]);
    expect(none).toMatchObject({ y: 0.2, width: 0.1 });
    expect(none.x + 0.1 <= 0.1 || none.x >= 0.21).toBe(true);
    expect(none.x + 0.1 <= 0.6 || none.x >= 0.71).toBe(true);
  });

  it("on a wall without slots (plain wall, own photo) starts in the middle and fills outwards on that row", () => {
    const first = freeSlot([], []);
    expect(first.x + first.width / 2).toBeCloseTo(0.5, 2);
    expect(first.y + heightFor(first.width, DEFAULT_SHAPE) / 2).toBeCloseTo(0.5, 2);
    const second = freeSlot([], [p({ ...first })]);
    expect(second.y).toBe(first.y);
    expect(second.width).toBe(first.width);
    // beside the first one, clear of it and its label slip, not at the wall's far edge
    expect(second.x + second.width <= first.x || second.x >= first.x + first.width).toBe(true);
    expect(Math.abs(second.x + second.width / 2 - 0.5)).toBeLessThan(0.25);
  });

  it("crops to the frames plus 18 % margin, at least half the photo, at the viewport aspect", () => {
    const boxes = [rectOf(p({ x: 0.4, y: 0.3 }), P)];
    const win = cropWindow(boxes, 4 / 3);
    expect(win.w).toBeGreaterThanOrEqual(0.5);
    expect((win.w * PHOTO_ASPECT) / win.h).toBeCloseTo(4 / 3, 5);
    expect(win.x).toBeGreaterThanOrEqual(0);
    expect(win.x + win.w).toBeLessThanOrEqual(1 + 1e-9);
    expect(win.y + win.h).toBeLessThanOrEqual(1 + 1e-9);
    // frames stay inside the window
    expect(boxes[0]!.x).toBeGreaterThanOrEqual(win.x);
    expect(boxes[0]!.x + boxes[0]!.w).toBeLessThanOrEqual(win.x + win.w);
  });

  it("widens the crop for frames far apart and fits portrait screens to the photo height", () => {
    const wide = cropWindow([rectOf(p({ x: 0.05 }), P), rectOf(p({ x: 0.8 }), P)], 0.5);
    // a 1:2 screen can show at most a third of the photo width (full height)
    expect(wide.w).toBeCloseTo(0.5 / PHOTO_ASPECT, 5);
    expect(wide.h).toBeCloseTo(1, 5);
    const whole = cropWindow([], 1.5);
    expect(whole).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });

  it("shows whole frames on a portrait phone when they hang further apart than the screen is wide", () => {
    // the default wall: two frames at 12 % and 74 % of the photo, presented on a 390 x 844 phone
    const inside = (b: { x: number; w: number }, win: { x: number; w: number }) => b.x >= win.x - 1e-9 && b.x + b.w <= win.x + win.w + 1e-9;
    const left = rectOf(p({ x: 0.12, y: 0.25, width: 0.12 }), P);
    const right = rectOf(p({ x: 0.74, y: 0.25, width: 0.12 }), P);
    const win = cropWindow([left, right], 390 / 844);
    expect(inside(left, win) || inside(right, win), "at least one frame shows whole").toBe(true);
    // three frames, two of them close together: the pair wins over the lone one
    const pairA = rectOf(p({ x: 0.6, width: 0.08 }), P);
    const pairB = rectOf(p({ x: 0.72, width: 0.08 }), P);
    const lone = rectOf(p({ x: 0.05, width: 0.08 }), P);
    const three = cropWindow([lone, pairA, pairB], 390 / 844);
    expect(inside(pairA, three) && inside(pairB, three)).toBe(true);
  });

  it("shows the photo's whole width in a box wider than the photo, cropping top and bottom around the frames", () => {
    const frames = [rectOf(p({ x: 0.2, y: 0.3, width: 0.1 }), P), rectOf(p({ x: 0.7, y: 0.35, width: 0.1 }), P)];
    const wide = wideWindow(frames, 2496 / 1112);
    expect(wide.x).toBe(0);
    expect(wide.w).toBe(1);
    expect(wide.h).toBeCloseTo(PHOTO_ASPECT / (2496 / 1112), 6);
    for (const f of frames) expect(f.y >= wide.y && f.y + f.h <= wide.y + wide.h, "every frame stays in view").toBe(true);
    // a box as wide as the photo or narrower shows all of it
    expect(wideWindow(frames, PHOTO_ASPECT)).toEqual({ x: 0, y: 0, w: 1, h: 1 });
    expect(wideWindow(frames, 4 / 3)).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });

  it("letterboxes the whole photo in the narrow editor until a small frame is selected, then zooms to it", () => {
    const whole = editWindow(null, 4 / 3, 358);
    expect(whole).toEqual({ x: 0, y: (1 - 1.125) / 2, w: 1, h: 1.125 });
    const frame = rectOf(p({ x: 0.05, y: 0.3, width: 0.12 }), P);
    const zoomed = editWindow(frame, 4 / 3, 358);
    // the selected frame is at least 120 px wide on screen
    expect((frame.w / zoomed.w) * 358).toBeGreaterThanOrEqual(119.9);
    // its height takes at most 60 % of the window
    expect(frame.h / zoomed.h).toBeLessThanOrEqual(0.6 + 1e-9);
    // the window keeps the viewport aspect and stays on the photo
    expect((zoomed.w * PHOTO_ASPECT) / zoomed.h).toBeCloseTo(4 / 3);
    expect(zoomed.x).toBeGreaterThanOrEqual(0);
    expect(zoomed.y).toBeGreaterThanOrEqual(0);
    expect(zoomed.y + zoomed.h).toBeLessThanOrEqual(1 + 1e-9);
    expect(frame.x).toBeGreaterThanOrEqual(zoomed.x);
    expect(frame.x + frame.w).toBeLessThanOrEqual(zoomed.x + zoomed.w);
    // a frame that is large enough already needs no zoom
    expect(editWindow(rectOf(p({ width: 0.4 }), P), 4 / 3, 358)).toEqual(whole);
  });
});
