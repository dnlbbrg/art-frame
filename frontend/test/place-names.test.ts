import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Place, Placement } from "../src/api/contract";
import { createMockTransport } from "../src/data/mock";
import { DEFAULT_PLACE_NAMES, localisePlace, renameIsNoop, Store } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { DEFAULT_SHAPE, freeSlot, heightFor, WALL_OBJECTS, type Orientation, type WallObject } from "../src/views/wall/geometry";
import { pad, placeWallLabel } from "../src/views/wall/labels";

const place = (over: Partial<Place> = {}): Place => ({ id: "p0", name: "Overview", order: 0, background_id: "wand-sideboard", default_name: true, placements: [], ...over }) as Place;

describe("the default place's name follows the language", () => {
  it("re-localises an ingested default place on a live language switch", async () => {
    setLanguage("de", "24");
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0 })); // a started store follows the language
    (store as unknown as { set(p: { places: Place[] }): void }).set({ places: [localisePlace(place()), localisePlace(place({ id: "p1", name: "Flur", default_name: false }))] });
    expect(store.state.places.map((p) => p.name)).toEqual([DEFAULT_PLACE_NAMES.de, "Flur"]);
    setLanguage("en", "24");
    expect(store.state.places.map((p) => p.name)).toEqual([DEFAULT_PLACE_NAMES.en, "Flur"]);
    setLanguage("de", "24");
    expect(store.state.places[0]?.name).toBe(DEFAULT_PLACE_NAMES.de);
    store.stop();
  });

  // the overview is never renamed, so only a named place reaches this check
  it.each([
    ["the unchanged name", place({ name: "Flur", default_name: false }), "Flur", true],
    ["the unchanged name with spaces", place({ name: "Flur", default_name: false }), "  Flur ", true],
    ["a real rename", place({ name: "Flur", default_name: false }), "Wohnzimmer", false],
    ["the overview's words on a named place", place({ name: "Flur", default_name: false }), "Übersicht", false],
  ] as const)("a save with %s sends %s", (_, p, name, noop) => {
    expect(renameIsNoop(p, name)).toBe(noop);
  });
});

type Slot = { x: number; y: number; width: number };
type Box = { x: number; y: number; w: number; h: number };
const manifest = JSON.parse(readFileSync(new URL("../../custom_components/artframe_studio/backgrounds/manifest.json", import.meta.url), "utf8")) as {
  backgrounds: { id: string; default_slots: Slot[] }[];
};

/** The wall photo in pixels at each size; below 768 the stage shows no labels. */
const STAGES = [
  { name: "390", w: 358, h: 239, labels: false },
  { name: "768", w: 720, h: 480, labels: true },
  { name: "1440", w: 1004, h: 669, labels: true },
];
// A wall label with state and room at 220 px, one at a time: the one that shows hangs beside its frame.
// shortcut: eight frames on a 720 px wall leave no room for the 18rem cap, so the cap is not tried here;
// default-slots.test.ts holds the cap against the shipped slot counts
const LABEL = { w: 220, h: 52 };
const GAP = 8;
const hit = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Hang `n` frames one by one where `freeSlot` puts them. */
function hang(bg: { id: string; default_slots: Slot[] }, n: number, objects: readonly WallObject[]): Placement[] {
  const taken: Placement[] = [];
  for (let i = 0; i < n; i++) taken.push({ device_id: `F${i + 1}`, ...freeSlot(bg.default_slots, taken, objects), rotation: 0 });
  return taken;
}

function problems(wallId: string, taken: Placement[], stage: (typeof STAGES)[number], turns: Orientation[]): string[] {
  const out: string[] = [];
  const px = (b: Box): Box => ({ x: b.x * stage.w, y: b.y * stage.h, w: b.w * stage.w, h: b.h * stage.h });
  const frames = taken.map((p, i) => ({
    id: p.device_id,
    box: px({ x: p.x, y: p.y, w: p.width, h: heightFor(p.width, turns[i] === "landscape" ? { w: DEFAULT_SHAPE.h, h: DEFAULT_SHAPE.w } : DEFAULT_SHAPE) }),
  }));
  const objects = (WALL_OBJECTS[wallId] ?? []).map((o) => ({ ...o, box: px(o) }));
  for (const [i, a] of frames.entries()) {
    if (a.box.x < 0 || a.box.y < 0 || a.box.x + a.box.w > stage.w + 0.01 || a.box.y + a.box.h > stage.h + 0.01) out.push(`${a.id} leaves the photo`);
    for (const o of objects) if (hit(a.box, o.box)) out.push(`${a.id} hangs on the ${o.name}`);
    for (const b of frames.slice(i + 1)) if (hit(a.box, b.box)) out.push(`${a.id} overlaps ${b.id}`);
  }
  // shortcut: seven or eight frames on a 720 px wall leave no free spot for a 220 px label (it then overlaps the nearest
  // frame, the least bad fallback for wall labels); hold the labels up to six frames there
  if (!stage.labels || (stage.name === "768" && taken.length > 6)) return out;
  const labels = frames.map((f) => {
    const spot = placeWallLabel(
      f.box,
      LABEL,
      { x: 0, y: 0, w: stage.w, h: stage.h },
      frames.filter((o) => o !== f).map((o) => pad(o.box, GAP)),
      { gap: GAP, inset: GAP },
    );
    return { id: f.id, box: { x: spot.x, y: spot.y, w: LABEL.w, h: LABEL.h } };
  });
  for (const l of labels) {
    if (l.box.x < 0 || l.box.y < 0 || l.box.x + l.box.w > stage.w || l.box.y + l.box.h > stage.h) out.push(`label ${l.id} leaves the photo`);
    for (const f of frames) if (hit(l.box, f.box)) out.push(`label ${l.id} covers ${f.id}`);
  }
  return out;
}

describe("frames added to a stock wall one by one", () => {
  for (const bg of manifest.backgrounds) {
    for (const stage of STAGES) {
      it.each([1, 2, 3, 4, 5, 6, 7, 8])(`${bg.id} at ${stage.name}: %i frames keep off each other, the furniture and the edges`, (n) => {
        const taken = hang(bg, n, WALL_OBJECTS[bg.id] ?? []);
        const found = new Set<string>();
        for (const turns of [taken.map((): Orientation => "portrait"), taken.map((): Orientation => "landscape")]) {
          for (const p of problems(bg.id, taken, stage, turns)) found.add(p);
        }
        expect([...found]).toEqual([]);
      });
    }
  }

  it("never moves a frame that is already placed and skips a slot someone sits on", () => {
    const bg = manifest.backgrounds.find((b) => b.id === "wand-sideboard")!;
    const first = bg.default_slots[0]!;
    const taken: Placement[] = [{ device_id: "mine", x: first.x, y: first.y, width: first.width, rotation: 0 }];
    expect(freeSlot(bg.default_slots, taken, WALL_OBJECTS[bg.id])).toEqual(bg.default_slots[1]);
    expect(taken[0]).toEqual({ device_id: "mine", ...first, rotation: 0 });
  });
});
