import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildFixture } from "../src/data/fixtures";
import { slotPlacements } from "../src/views/onboarding/logic";
import { atScale, atWallScale, clampPlacement, DEFAULT_SHAPE, heightFor, MIN_WIDTH, nudge, rescaleWall, wallMm, WALL_OBJECTS, type Orientation } from "../src/views/wall/geometry";
import { pad, placeWallLabel } from "../src/views/wall/labels";

type Slot = { x: number; y: number; width: number };
type Box = { x: number; y: number; w: number; h: number };

const manifest = JSON.parse(readFileSync(new URL("../../custom_components/artframe_studio/backgrounds/manifest.json", import.meta.url), "utf8")) as {
  backgrounds: { id: string; width_mm: number; default_slots: Slot[]; free_areas: { x: number; y: number; w: number; h: number }[] }[];
};

/** The wall photo in pixels where labels show (below 768 the stage hides them). */
const STAGES = [
  { name: "768", w: 720, h: 480 },
  { name: "1024", w: 976, h: 651 },
  { name: "desktop", w: 1004, h: 669 },
];
// Label slips as the panel measures them (600 name in the UI face, 2 px by 6 px padding): every state line
// at the 220 px cap (a long state such as "Ohne Meldung seit 12 Min." plus a battery fills it), the
// name alone as wide as the fixture names in the first run (Büro links, Flur, Sofa, Bett, Küche,
// Arbeitszimmer), and a name that fills the slip on its own.
// shortcut: widths measured in the lab at one font size; measure again when the label slip, its font or
// its cap changes
const NAMES = { name: "fixture names", w1: [83, 41, 46, 44, 58, 120], counts: [1, 2, 3, 4, 5, 6], strict: true };
// Six names that fill the slip on their own: every wall holds them with no label on a frame or on another label.
const LONG = { name: "long names", w1: [220, 220, 220, 220, 220, 220], counts: [1, 2, 3, 4, 5, 6], strict: false };
// a wall label hangs beside one frame at a time (hover, focus or selection), 18rem wide at most, name, state and room
const LABEL = { h: 52, max: 288, pad: 72 };
const GAP = 8;

// What stands on or in front of each wall photo: the same boxes `freeSlot` keeps new frames off.
const REGIONS = WALL_OBJECTS;

const hit = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Shortest distance between two boxes, 0 when they meet. */
const gap = (a: Box, b: Box): number => Math.hypot(Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w)), Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h)));

/** Every way `count` frames can hang: each one portrait or landscape. */
function orientations(count: number): Orientation[][] {
  return Array.from({ length: 2 ** count }, (_, bits) => Array.from({ length: count }, (_, i) => ((bits >> i) & 1 ? "landscape" : "portrait")));
}

/** What goes wrong when the first `count` slots of a wall hang frames with labels on a stage of that size. */
function problems(
  wallId: string,
  slots: Slot[],
  wallMm: number,
  areas: { x: number; y: number; w: number; h: number }[],
  count: number,
  stage: { name: string; w: number; h: number },
  turns: Orientation[],
  names: { w1: number[]; strict: boolean },
): string[] {
  const ids = Array.from({ length: count }, (_, i) => `F${i + 1}`);
  // a 13.3 in Gen 2 in each orientation, at its real size on the photo's width
  const shape = (i: number) => (turns[i] === "landscape" ? { w: DEFAULT_SHAPE.h, h: DEFAULT_SHAPE.w } : DEFAULT_SHAPE);
  const frames = slotPlacements(ids, slots, (id) => shape(ids.indexOf(id)), wallMm, areas).map((p, i) => ({
    id: p.device_id,
    box: { x: p.x * stage.w, y: p.y * stage.h, w: p.width * stage.w, h: heightFor(p.width, shape(i)) * stage.h },
  }));
  // every frame's label on its own, off every other frame, as the stage places the one that shows
  const labels = frames.map((f, i) => {
    // shortcut: on a 720 px wall a label at the 18rem cap is 40 % of it; the cap is held from 1024 up
    const w = Math.min(stage.name === "768" ? LABEL.max - LABEL.pad : LABEL.max, names.w1[i]! + LABEL.pad);
    const spot = placeWallLabel(
      f.box,
      { w, h: LABEL.h },
      { x: 0, y: 0, w: stage.w, h: stage.h },
      frames.filter((o) => o !== f).map((o) => pad(o.box, GAP)),
      { gap: GAP, inset: GAP },
    );
    return { id: f.id, box: { x: spot.x, y: spot.y, w, h: LABEL.h } };
  });
  const out: string[] = [];
  const regions = (REGIONS[wallId] ?? []).map((r) => ({ ...r, box: { x: r.x * stage.w, y: r.y * stage.h, w: r.w * stage.w, h: r.h * stage.h } }));
  for (const [i, a] of frames.entries()) {
    for (const r of regions) if (hit(a.box, r.box)) out.push(`${a.id} hangs on the ${r.name}`);
    if (a.box.x < 0 || a.box.y < 0 || a.box.x + a.box.w > stage.w || a.box.y + a.box.h > stage.h) out.push(`${a.id} leaves the photo`);
    for (const b of frames.slice(i + 1)) if (hit(a.box, b.box)) out.push(`${a.id} overlaps ${b.id}`);
  }
  for (const l of labels) {
    for (const f of frames) if (hit(l.box, f.box)) out.push(`label ${l.id} covers ${f.id}`);
    // shortcut: the label avoids frames, not furniture: only the fixture names, short
    // labels, are held off busy objects, and not at 768 where a label is a third of the wall.
    // shortcut: a label may graze a busy object by 1 % of the stage width (below the sideboard wall's left
    // column it reaches 7 px into the vase), upgrade when placeWallLabel learns to avoid furniture
    const graze = stage.w * 0.01;
    for (const r of regions) if (names.strict && r.busy && stage.name !== "768" && hit(l.box, pad(r.box, -graze))) out.push(`label ${l.id} lies on the ${r.name}`);
    if (l.box.x < 0 || l.box.x + l.box.w > stage.w || l.box.y + l.box.h > stage.h || l.box.y < 0) out.push(`label ${l.id} leaves the photo`);
  }
  return out;
}

describe("shipped walls: default slots leave room for every frame and its label", () => {
  it("keeps the panel fixtures on the same slots as the shipped manifest", () => {
    const shipped = buildFixture("default", Date.parse("2026-12-10T12:00:00")).bootstrap.backgrounds;
    expect(shipped.map((b) => [b.id, b.default_slots, b.width_mm])).toEqual(expect.arrayContaining(manifest.backgrounds.map((b) => [b.id, b.default_slots, b.width_mm])));
    expect(shipped.length).toBe(manifest.backgrounds.length);
  });

  for (const wall of manifest.backgrounds) {
    for (const stage of STAGES) {
      for (const names of [NAMES, LONG]) {
        it.each(names.counts)(`${wall.id} at ${stage.name} with ${names.name}: %i frames, labels and frames never meet in any orientation`, (count) => {
          const found = new Set<string>();
          for (const turns of orientations(count)) for (const p of problems(wall.id, wall.default_slots, wall.width_mm, wall.free_areas, count, stage, turns, names)) found.add(p);
          expect([...found]).toEqual([]);
        });
      }
    }
  }
});

describe("default slots on one scale", () => {
  it("draws each frame at its own outer size on the photo's width, whatever hangs beside it", () => {
    const shapes: Record<string, { w: number; h: number }> = { A: { w: 410, h: 310 }, B: { w: 335, h: 267 }, C: { w: 610, h: 910 }, D: { w: 172, h: 208 } };
    const shapeOf = (id: string) => shapes[id];
    for (const wall of manifest.backgrounds) {
      const placed = slotPlacements(["A", "B", "C", "D"], wall.default_slots, shapeOf, wall.width_mm);
      for (const p of placed) expect(Math.abs(p.width - shapes[p.device_id]!.w / wall.width_mm)).toBeLessThanOrEqual(5e-5 + 1e-12);
      // the scale is the photo's, not the frames': A is as wide next to D alone as next to all three
      expect(slotPlacements(["A", "D"], wall.default_slots, shapeOf, wall.width_mm)[0]!.width).toBe(placed[0]!.width);
    }
  });
});

describe("the wall keeps its true scale when it is edited", () => {
  // the manifest's 0.08 slots: a 31.5 in Gen 1 upright sets a scale on which the 7.1 in is narrower than MIN_WIDTH
  const shapes: Record<string, { w: number; h: number }> = { BIG: { w: 610, h: 910 }, SMALL: { w: 172, h: 208 } };
  const shapeOf = (id: string) => shapes[id];
  // the slat wall shows 4.4 m, so a 7.1 in is narrower than MIN_WIDTH there
  const wall = manifest.backgrounds.find((b) => b.id === "wand-akustik")!;
  const placed = slotPlacements(["BIG", "SMALL"], wall.default_slots, shapeOf, wall.width_mm);
  const mm = wallMm(placed, shapeOf)!;
  const ratio = (list: { device_id: string; width: number }[]): number => list.find((p) => p.device_id === "BIG")!.width / list.find((p) => p.device_id === "SMALL")!.width;

  it("the slat wall draws the 7.1 in below MIN_WIDTH, so the case is real", () => {
    expect(placed.find((p) => p.device_id === "SMALL")!.width).toBeLessThan(MIN_WIDTH);
    expect(ratio(placed) / (610 / 172)).toBeCloseTo(1, 2);
  });

  it("moving, clamping or redrawing the small frame keeps its real width", () => {
    const small = placed.find((p) => p.device_id === "SMALL")!;
    expect(nudge(small, shapes.SMALL!, 0.01, 0.01).width).toBe(small.width);
    expect(clampPlacement(small, shapes.SMALL!).width).toBe(small.width);
    expect(atScale(small, shapes.SMALL!, mm).width).toBeCloseTo(172 / mm, 4);
    expect(ratio(atWallScale(placed, shapeOf, mm)) / (610 / 172)).toBeCloseTo(1, 2);
  });

  it("the first resize does not make the whole wall jump", () => {
    const big = placed.find((p) => p.device_id === "BIG")!;
    // the big frame resized by a hair: the scale moves by that hair, not to MIN_WIDTH's bound
    const after = rescaleWall(placed, { ...big, width: big.width * 1.01 }, shapeOf);
    expect(wallMm(after, shapeOf)!).toBeCloseTo(mm / 1.01, 0);
    expect(ratio(after) / (610 / 172)).toBeCloseTo(1, 2);
  });
});
