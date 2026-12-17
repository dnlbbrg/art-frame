// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { Store } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { FrameInfo } from "../src/api/contract";
import type { RecipeV2 } from "../src/editor/recipe";
import { coverCrop, cropStyle } from "../src/views/library/logic";
import { buildSuggestion, fitsOrientation, frameShape, preferredPool, suggestedSlotMinutes, PICK_ALL, suggestionAlbum, tileCrop, tileScale } from "../src/views/schedules/suggestion-logic";
import { linePos, type AfScheduleSuggestion } from "../src/views/schedules/suggestion";

import { NOW, q, qa, settle } from "./support/schedules-suggestion-mount";

beforeAll(() => {
  setLanguage("de", "24");
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("suggestion logic", () => {
  it("changes every 3 hours from 7:00 to 19:00", () => {
    expect(suggestedSlotMinutes()).toEqual([7 * 60, 10 * 60, 13 * 60, 16 * 60, 19 * 60]);
  });

  it("uses the frames that answer, never the picture a frame shows now", async () => {
    const store = new Store({ now: () => NOW });
    await store.start(createMockTransport({ delayScale: 0, fixture: "schedNone", now: () => NOW }));
    const { frames, albums } = store.state;
    const cache = await store.loadLibrary({}, false, 60);
    const sug = buildSuggestion(frames, cache.images)!;
    const answering = frames.filter((f) => f.status?.online !== false);
    expect(sug.lanes.map((l) => l.deviceId)).toEqual(answering.map((f) => f.info.device_id));
    expect(sug.offline).toEqual(frames.filter((f) => f.status?.online === false).map((f) => f.info.device_id));
    for (const lane of sug.lanes) {
      const own = frames.find((f) => f.info.device_id === lane.deviceId)!;
      expect(lane.slots).toHaveLength(5);
      expect(lane.slots.some((s) => s.image.id === own.current_image_id)).toBe(false);
      expect(lane.now?.url).toBe(own.current_url);
    }
    expect(buildSuggestion(frames, [])).toBeNull();
    expect(buildSuggestion([], cache.images)).toBeNull();
    expect(albums.length).toBeGreaterThan(1);
  });

  it("fills from the picked album, else the largest that fills the day, else from none (the whole library)", () => {
    const album = (id: string, n: number) => ({ id, name: id, image_ids: Array.from({ length: n }, (_, i) => `${id}-${i}`) }) as never;
    const albums = [album("leer", 0), album("natur", 6), album("stadt", 8), album("klein", 1)];
    expect(suggestionAlbum(albums, "")!.id).toBe("stadt");
    expect(suggestionAlbum(albums, "natur")!.id).toBe("natur");
    // the picked album stays even when it is small
    expect(suggestionAlbum(albums, "klein")!.id).toBe("klein");
    expect(suggestionAlbum(albums, "leer")!.id).toBe("stadt");
    expect(suggestionAlbum(albums, PICK_ALL)).toBeNull();
    expect(suggestionAlbum([album("leer", 0)], "")).toBeNull();
    // one picture, or fewer than the day's slots, would repeat on a frame: the whole library draws instead
    expect(suggestionAlbum([album("klein", 1)], "")).toBeNull();
    expect(suggestionAlbum([album("vier", 4), album("eins", 1)], "")).toBeNull();
    expect(suggestionAlbum([album("fuenf", 5)], "")!.id).toBe("fuenf");
    // The backend lists live members only: an all-trashed album arrives empty and is skipped.
    expect(suggestionAlbum([album("kueste", 0), album("natur", 6)], "kueste")!.id).toBe("natur");
  });
});

const stamp = (h: number, m: number): Date => new Date(2026, 11, 10, h, m);
const info = (over: Partial<FrameInfo>): FrameInfo =>
  ({
    device_id: "x",
    name: "x",
    model: "m",
    generation: 2,
    firmware: null,
    capabilities: {},
    mounting: 0,
    mat_percent: 0,
    contain_background: "blur",
    size_class: "13.3",
    size_class_set: true,
    ...over,
  }) as FrameInfo;
const PICK_VECTORS = (
  JSON.parse(readFileSync(resolve(process.cwd(), "../tests/fixtures/orientation_pick_vectors.json"), "utf8")) as {
    cases: { name: string; frame: "portrait" | "landscape"; images: [number, number][]; pool: number[] }[];
  }
).cases;
const recipe = (over: Partial<RecipeV2> = {}): RecipeV2 =>
  ({
    v: 2,
    geometry: { rot90: 0, flip_h: false, flip_v: false, straighten: 0, perspective: { v: 0, h: 0 } },
    tone: {},
    focal_o: [0.5, 0.5],
    crops: {},
    finish: { fit: "cover", mat: null },
    ...over,
  }) as RecipeV2;

describe("tiles in the frame's shape", () => {
  it.each([
    { gen: 2, size: "13.3", mounting: 0, orientation: "portrait", aspect: 201 / 269 },
    { gen: 2, size: "13.3", mounting: 270, orientation: "landscape", aspect: 269 / 201 },
    { gen: 1, size: "31.5", mounting: 90, orientation: "landscape", aspect: 690 / 385 },
    { gen: 1, size: "31.5", mounting: 0, orientation: "portrait", aspect: 385 / 690 },
    { gen: 2, size: "7.1", mounting: 180, orientation: "portrait", aspect: 106 / 142 },
  ] as const)("Gen $gen $size in at $mounting degrees is $orientation", ({ gen, size, mounting, orientation, aspect }) => {
    const shape = frameShape(info({ generation: gen, size_class: size, mounting }));
    expect(shape.orientation).toBe(orientation);
    expect(shape.aspect).toBeCloseTo(aspect, 6);
  });

  it("a frame without a size is drawn as the 13.3 in", () => {
    expect(frameShape(info({ generation: 1, size_class: undefined, size_class_set: false, mounting: 90 })).aspect).toBeCloseTo(266 / 198, 6);
  });

  it("every tile has the area of the 3 : 4 thumb, its own ratio and fits under the row's widest", () => {
    for (const a of [385 / 690, 3 / 4, 4 / 3, 690 / 385]) {
      const s = tileScale(a);
      expect(s.w * s.h).toBeCloseTo(1, 9);
      expect(s.w / (s.h * (4 / 3))).toBeCloseTo(a, 9);
    }
    expect(tileScale(3 / 4)).toEqual({ w: 1, h: 1 });
  });

  it("the day line spends its width on the waking day; the quiet tails take the hours outside", () => {
    expect(linePos(0)).toEqual({ a: 0, b: 0 });
    expect(linePos(7 * 60)).toEqual({ a: 1, b: 0 });
    expect(linePos(14 * 60 + 30)).toEqual({ a: 1, b: 0.5 });
    expect(linePos(22 * 60)).toEqual({ a: 1, b: 1 });
    expect(linePos(24 * 60)).toEqual({ a: 2, b: 1 });
  });
});

describe("the part of each picture a frame shows", () => {
  const photo = { width: 4000, height: 3000, focal: [0.8, 0.4] as [number, number] };
  const portrait = { orientation: "portrait" as const, aspect: 3 / 4 };
  const wide = { orientation: "landscape" as const, aspect: 690 / 385 };

  it("without a recipe: the send path's cover crop around the focal point, then the window's middle", () => {
    const c = tileCrop(photo, portrait, null);
    const sent = coverCrop(4000, 3000, 3 / 4, [0.8, 0.4]);
    expect(c.fit).toBe("cover");
    expect(c.aspect).toBe(3 / 4);
    expect(c.focal[0]).toBeCloseTo(sent.x + sent.w / 2, 9);
    expect(c.zoom).toBeCloseTo(1, 9);
    // a 31.5 in on its side shows a 16 : 9 band of the 4 : 3 upload
    const w = tileCrop(photo, wide, null);
    expect(w.aspect).toBeCloseTo(690 / 385, 9);
    const shown = coverCrop(4000, 3000, w.aspect, w.focal, w.zoom);
    expect(shown.w).toBeCloseTo(1, 9);
    expect(shown.h).toBeCloseTo(4000 / (690 / 385) / 3000, 9);
  });

  it("a saved crop for the frame's ratio wins; the other ratio's crop is not used", () => {
    const r = recipe({ crops: { "4:3": { cx: 0.3, cy: 0.6, size: 0.5, ar: "frame", made_for: "landscape" }, "3:4": { cx: 0.9, cy: 0.1, size: 0.2, ar: "frame", made_for: "portrait" } } });
    const land = tileCrop(photo, { orientation: "landscape", aspect: 4 / 3 }, r);
    expect(land.focal).toEqual([0.3, 0.6]);
    // the crop is half the picture wide: zoom 2 over the full 4 : 3 picture
    expect(land.zoom).toBeCloseTo(2, 9);
    const port = tileCrop(photo, portrait, r);
    expect(port.focal[0]).toBeCloseTo(0.9, 9);
    expect(port.focal[1]).toBeCloseTo(0.1, 9);
  });

  it("a recipe without a crop uses its own focal point; a turned picture or Einpassen falls back as noted", () => {
    expect(tileCrop(photo, { orientation: "landscape", aspect: 4 / 3 }, recipe({ focal_o: [0.2, 0.7] })).focal).toEqual([0.5, 0.5]);
    const p = tileCrop(photo, portrait, recipe({ focal_o: [0.2, 0.7] }));
    const sent = coverCrop(4000, 3000, 3 / 4, [0.2, 0.7]);
    expect(p.focal[0]).toBeCloseTo(sent.x + sent.w / 2, 9);
    const turned = recipe({
      geometry: { rot90: 1, flip_h: false, flip_v: false, straighten: 0, perspective: { v: 0, h: 0 } },
      crops: { "3:4": { cx: 0.1, cy: 0.1, size: 0.2, ar: "frame", made_for: "portrait" } },
    });
    expect(tileCrop(photo, portrait, turned).focal).toEqual(tileCrop(photo, portrait, null).focal);
    expect(tileCrop(photo, portrait, recipe({ finish: { fit: "contain", mat: null } })).fit).toBe("contain");
  });
});

describe("pictures that hang the frame's way", () => {
  it.each(PICK_VECTORS)("$name", ({ frame, images, pool }) => {
    const list = images.map(([width, height], i) => ({ i, width, height }));
    expect(preferredPool(list, frame).map((x) => x.i)).toEqual(pool);
  });

  it("square and unknown sizes fit both orientations", () => {
    expect(fitsOrientation(10, 10, "portrait") && fitsOrientation(10, 10, "landscape")).toBe(true);
    expect(fitsOrientation(0, 0, "landscape")).toBe(true);
    expect(fitsOrientation(4, 3, "portrait")).toBe(false);
  });

  it("a landscape frame's row gets landscape pictures and its own shape, a portrait one portrait pictures", async () => {
    const store = new Store({ now: () => NOW });
    await store.start(createMockTransport({ delayScale: 0, fixture: "schedSuggestMixed", now: () => NOW }));
    const cache = await store.loadLibrary({}, false, 60);
    expect(cache.images.some((i) => i.width > i.height)).toBe(true);
    const sug = buildSuggestion(store.state.frames, cache.images)!;
    const lane = (id: string) => sug.lanes.find((l) => l.deviceId === id)!;
    expect(lane("AA0000000002")).toMatchObject({ orientation: "landscape" });
    expect(lane("AA0000000002").aspect).toBeCloseTo(690 / 385, 6);
    expect(lane("AA0000000001").aspect).toBeCloseTo(385 / 690, 6);
    for (const l of sug.lanes) {
      for (const s of l.slots) expect(s.image.width > s.image.height).toBe(l.orientation === "landscape");
    }
  });
});

describe("suggestion preview tiles", () => {
  it("each row's tiles and its now tile take the frame's ratio and show the frame's crop", async () => {
    const el = document.createElement("af-schedule-suggestion") as AfScheduleSuggestion;
    const image = { id: "p1", thumb_url: "/t", image_url: "/i", avg_color: "#888888", edge_light: false, title: "Fjord", width: 4000, height: 3000, focal: [0.5, 0.5] } as never;
    const slots = suggestedSlotMinutes().map((at) => ({ at, image }));
    el.lanes = [
      { deviceId: "a", orientation: "portrait", aspect: 201 / 269, now: { url: "/a", avgColor: "#111111", title: null }, slots },
      { deviceId: "b", orientation: "landscape", aspect: 690 / 385, now: { url: "/b", avgColor: "#111111", title: null }, slots },
    ];
    el.recipes = { p1: recipe({ crops: { "4:3": { cx: 0.3, cy: 0.6, size: 0.5, ar: "frame", made_for: "landscape" } } }) };
    el.now = stamp(9, 0);
    document.body.append(el);
    await settle(el, 2);
    const lanes = qa(el, ".lane");
    expect(parseFloat(lanes[0]!.style.getPropertyValue("--_a"))).toBeCloseTo(201 / 269, 6);
    expect(parseFloat(lanes[1]!.style.getPropertyValue("--_a"))).toBeCloseTo(690 / 385, 6);
    expect(parseFloat(lanes[1]!.style.getPropertyValue("--_wf"))).toBeCloseTo(tileScale(690 / 385).w, 6);
    // the now tile sits in the row, under the same ratio
    expect(lanes[1]!.querySelector(".now .th af-image")!.getAttribute("src")).toBe("/b");
    const boxes = (lane: Element) => [...lane.querySelectorAll<HTMLElement>(".slot .crop")];
    expect(boxes(lanes[0]!).map((b) => parseFloat(b.style.aspectRatio))).toEqual(Array(5).fill(201 / 269));
    expect(boxes(lanes[1]!).every((b) => Math.abs(parseFloat(b.style.aspectRatio) - 690 / 385) < 1e-9)).toBe(true);
    // the landscape row uses the saved 4 : 3 crop, the portrait row (no 3 : 4 crop) the send path's rule
    const c = tileCrop({ width: 4000, height: 3000, focal: [0.5, 0.5] }, { orientation: "landscape", aspect: 690 / 385 }, el.recipes.p1!);
    expect(boxes(lanes[1]!)[0]!.querySelector("img")!.getAttribute("style")).toBe(cropStyle(coverCrop(4000, 3000, c.aspect, c.focal, c.zoom)));
    const plain = tileCrop({ width: 4000, height: 3000, focal: [0.5, 0.5] }, { orientation: "portrait", aspect: 201 / 269 });
    expect(boxes(lanes[0]!)[0]!.querySelector("img")!.getAttribute("style")).toBe(cropStyle(coverCrop(4000, 3000, plain.aspect, plain.focal, plain.zoom)));
    // the line's tails are as wide as half the widest tile, for every row
    expect(parseFloat(el.style.getPropertyValue("--_wmax"))).toBeCloseTo(tileScale(690 / 385).w, 6);
  });
});

describe("suggestion preview", () => {
  it("puts the now line at the real time and fades the slots that are past", async () => {
    const el = document.createElement("af-schedule-suggestion") as AfScheduleSuggestion;
    const image = { id: "i", thumb_url: "/t", image_url: "/i", avg_color: "#888888", edge_light: false, title: null } as never;
    el.lanes = [{ deviceId: "a", orientation: "portrait", aspect: 3 / 4, now: { url: "/now", avgColor: "#111111", title: "Jetzt" }, slots: suggestedSlotMinutes().map((at) => ({ at, image })) }];
    el.names = { a: "Sofa" };
    el.now = stamp(14, 32);
    document.body.append(el);
    await settle(el, 2);
    const stem = q<HTMLElement>(el, ".track .stem")!;
    // 14:32 in the waking day from 7:00 to 22:00
    expect(parseFloat(stem.style.getPropertyValue("--b"))).toBeCloseTo((14 * 60 + 32 - 7 * 60) / (15 * 60), 3);
    expect(parseFloat(stem.style.getPropertyValue("--a"))).toBe(1);
    expect(qa(el, ".slot").map((s) => s.classList.contains("past"))).toEqual([true, true, true, false, false]);
    expect(q(el, ".now af-image")!.getAttribute("src")).toBe("/now");
    expect(q(el, ".nowt")!.textContent).toBe("jetzt 14:32");
    // quiet time is a dotted line said once under the rows, never a filled block
    expect(qa(el, ".line.quiet")).toHaveLength(2);
    expect(q(el, ".quiet-note")!.textContent).toBe("Jeder Rahmen ruht von 22:00 bis 7:00.");
  });

  it("narrow: the now image stays beside the name and each frame has a strip of five", async () => {
    const el = document.createElement("af-schedule-suggestion") as AfScheduleSuggestion;
    const image = { id: "i", thumb_url: "/t", image_url: "/i", avg_color: "#888888", edge_light: false, title: null } as never;
    el.lanes = [{ deviceId: "a", orientation: "portrait", aspect: 3 / 4, now: { url: "/now", avgColor: "#111111", title: "Jetzt" }, slots: suggestedSlotMinutes().map((at) => ({ at, image })) }];
    el.names = { a: "Sofa" };
    el.now = stamp(14, 32);
    el.narrow = true;
    document.body.append(el);
    await settle(el, 2);
    expect(q(el, ".head-row .now af-image")!.getAttribute("src")).toBe("/now");
    expect(qa(el, ".cell")).toHaveLength(5);
    expect(q(el, ".strip .stem")).not.toBeNull();
  });
});
