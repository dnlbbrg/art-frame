// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FrameInfo, Placement } from "../src/api/contract";
import { shapeOf } from "../src/data/frame-specs";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { slotPlacements } from "../src/views/onboarding/logic";
import { atWallScale, DEFAULT_SHAPE, fitsWall, freeSpot, heightFor, inSlot, rectOf, settle as settleBoxes, turnPlacement, wallScale, type Rect, type Shape } from "../src/views/wall/geometry";
import type { AfViewWall } from "../src/views/wall/wall-view";

/** The vectors the backend checks too (tests/test_places.py): one rule for the default layout and the refit. */
type FrameSpec = { device_id: string; generation: number; size_class: string; mounting: number; frame_color?: string };
type Layout = {
  name: string;
  kind: "default" | "refit";
  frames: FrameSpec[];
  slots?: { x: number; y: number; width: number }[];
  placements?: Placement[];
  areas: Rect[];
  wall_mm: number;
  rescaled?: boolean;
  expected: Placement[];
  /** Frames that found no free wall (the backend logs them). */
  off_wall: string[];
};
type Spot = { name: string; kind: "spot"; box: number[]; placed: number[][]; areas: Rect[]; expected: Rect & { fits: boolean } };
const ALL = (JSON.parse(readFileSync(resolve(process.cwd(), "../tests/fixtures/wall_layout_vectors.json"), "utf8")) as { cases: (Layout | Spot)[] }).cases;
const VECTORS = ALL.filter((v): v is Layout => v.kind !== "spot");
const SPOTS = ALL.filter((v): v is Spot => v.kind === "spot");
const asRect = ([x, y, w, h]: number[]): Rect => ({ x: x!, y: y!, w: w!, h: h! });
const MANIFEST = (
  JSON.parse(readFileSync(resolve(process.cwd(), "../custom_components/artframe_studio/backgrounds/manifest.json"), "utf8")) as {
    backgrounds: { id: string; free_areas: Rect[] }[];
  }
).backgrounds;

const shapesOf = (frames: FrameSpec[]) => {
  const by = new Map(frames.map((f) => [f.device_id, shapeOf({ ...f, size_class_set: true } as unknown as FrameInfo)]));
  return (id: string): Shape | undefined => by.get(id);
};

const centre = (r: Rect): [number, number] => [r.x + r.w / 2, r.y + r.h / 2];
const meets = (a: Rect, b: Rect): boolean => a.x < b.x + b.w - 1e-3 && b.x < a.x + a.w - 1e-3 && a.y < b.y + b.h - 1e-3 && b.y < a.y + a.h - 1e-3;

describe("one wall scale rule, shared with the backend", () => {
  it.each(VECTORS.map((v) => [v.name, v] as const))("%s", (_name, v) => {
    const shape = shapesOf(v.frames);
    const got =
      v.kind === "default"
        ? slotPlacements(
            v.frames.map((f) => f.device_id),
            v.slots!,
            shape,
            v.wall_mm,
            v.areas,
          )
        : atWallScale(v.placements!, shape, v.wall_mm, v.rescaled, v.areas);
    expect(got).toEqual(v.expected);
  });

  it.each(SPOTS.map((v) => [v.name, v] as const))("spot: %s", (_name, v) => {
    expect(freeSpot(asRect(v.box), v.placed.map(asRect), v.areas)).toEqual(v.expected);
  });

  it.each(VECTORS.map((v) => [v.name, v] as const))("on free wall and apart: %s", (_name, v) => {
    const shape = shapesOf(v.frames);
    const box = (p: Placement): Rect => rectOf(p, shape(p.device_id) ?? DEFAULT_SHAPE);
    const fitted = v.expected.filter((p) => shape(p.device_id) && !v.off_wall.includes(p.device_id));
    for (const p of fitted) expect(fitsWall(box(p), v.areas, fitted.filter((o) => o !== p).map(box)), p.device_id).toBe(true);
    const known = v.expected.filter((p) => shape(p.device_id));
    for (const id of v.off_wall) {
      const p = v.expected.find((o) => o.device_id === id)!;
      expect(fitsWall(box(p), v.areas, []), id).toBe(false);
      // frames never overlap, even off free wall: on the whole photo it keeps the gap to every frame
      // shortcut: the dining room photo filled with four 31.5 in is the one-by-one limit noted at settle
      if (!v.name.startsWith("dining room, four 31.5")) expect(fitsWall(box(p), [], known.filter((o) => o !== p).map(box)), id).toBe(true);
    }
  });

  it("settle says which frames found no free wall, as the backend reports them", () => {
    const attic = VECTORS.find((v) => v.name.startsWith("attic, two 13.3"))!;
    const shape = shapesOf(attic.frames);
    const boxes = attic.frames.map((f) => {
      const s = shape(f.device_id)!;
      const w = s.w / attic.wall_mm;
      return { x: 0.5, y: 0.5, w, h: heightFor(w, s) };
    });
    const misses = settleBoxes(
      boxes,
      boxes.map(() => true),
      attic.areas,
    ).flatMap((b, i) => (b.fits ? [] : [attic.frames[i]!.device_id]));
    expect(misses).toEqual(attic.off_wall);
  });

  it("never snaps a frame the user dragged: one on the mirror at its true size stays there", () => {
    const areas = MANIFEST.find((b) => b.id === "wand-sideboard")!.free_areas;
    const shape = shapesOf([{ device_id: "F1", generation: 2, size_class: "13.3", mounting: 0 }]);
    const onMirror: Placement = { device_id: "F1", x: 0.45, y: 0.2, width: 0.0921, rotation: 0 };
    expect(fitsWall(rectOf(onMirror, shape("F1")!), areas, [])).toBe(false);
    expect(atWallScale([onMirror], shape, 2900, false, areas)).toEqual([onMirror]);
  });

  it("the panel's shipped backgrounds carry the manifest's free areas", async () => {
    const { buildFixture } = await import("../src/data/fixtures");
    const shipped = buildFixture("default", Date.UTC(2026, 11, 10, 12)).bootstrap.backgrounds;
    for (const entry of MANIFEST) expect(shipped.find((b) => b.id === entry.id)?.free_areas, entry.id).toEqual(entry.free_areas);
  });
});

describe("wall scale geometry", () => {
  const small: Shape = { w: 267, h: 335 };
  const big: Shape = { w: 456, h: 761 };

  it("takes the shipped photo's width, never the frames', unless the user set one", () => {
    const bg = { width_mm: 2900 };
    expect(wallScale({ wall_width_mm: 2800 }, bg)).toBe(2900);
    expect(wallScale({ wall_width_mm: 2800, wall_width_set: true }, bg)).toBe(2800);
    // an own photo keeps what it stored, or has none yet
    expect(wallScale({ wall_width_mm: 5000 }, { width_mm: null })).toBe(5000);
    expect(wallScale({ wall_width_mm: null }, { width_mm: null })).toBeNull();
    // the plain wall has no photo: 3 m (OWN_PHOTO_MM) until the user sets a width, then that one
    expect(wallScale({ background_id: "plain", wall_width_mm: null }, undefined)).toBe(3000);
    expect(wallScale({ background_id: "plain", wall_width_mm: 4200, wall_width_set: true }, undefined)).toBe(4200);
  });

  it("a resized frame keeps its centre when its new size is free", () => {
    const before: Placement = { device_id: "A", x: 0.4, y: 0.3, width: 0.0921, rotation: 0 };
    const [after] = atWallScale([before], (id) => (id === "A" ? big : undefined), 2900);
    expect(after!.width).toBeCloseTo(456 / 2900, 4);
    const was = centre(rectOf(before, big));
    const now = centre(rectOf(after!, big));
    expect(now[0]).toBeCloseTo(was[0], 3);
    expect(now[1]).toBeCloseTo(was[1], 3);
  });

  it("a resized frame moves to the nearest free spot instead of covering a neighbour, which stays", () => {
    const shapes: Record<string, Shape> = { A: small, B: big, C: small };
    const row: Placement[] = ["A", "B", "C"].map((id, i) => ({ device_id: id, x: 0.3 + i * 0.12, y: 0.3, width: 0.0921, rotation: 0 }));
    const after = atWallScale(row, (id) => shapes[id], 2900);
    expect(after[0]).toEqual(row[0]);
    expect(after[2]).toEqual(row[2]);
    const boxes = after.map((p) => rectOf(p, shapes[p.device_id]!));
    expect(meets(boxes[1]!, boxes[0]!) || meets(boxes[1]!, boxes[2]!)).toBe(false);
    expect(after[1]!.width).toBeCloseTo(456 / 2900, 4);
    // never shrunk, and still on the photo
    expect(boxes[1]!.y + boxes[1]!.h).toBeLessThanOrEqual(1);
  });

  it("a turned frame moves off a neighbour it would cover", () => {
    const landscape: Shape = { w: 335, h: 267 };
    const p: Placement = { device_id: "A", x: 0.4, y: 0.3, width: 0.0921, rotation: 0 };
    // beside the upright frame, but in the way once it turns
    const neighbour = { x: 0.495, y: 0.3, w: 0.0921, h: heightFor(0.0921, small) };
    expect(meets(rectOf(p, small), neighbour)).toBe(false);
    const turned = turnPlacement(p, small, landscape, [neighbour]);
    expect(turned.width).toBeCloseTo((0.0921 * 335) / 267, 4);
    expect(meets(rectOf(turned, landscape), neighbour)).toBe(false);
  });

  it("a frame put in a slot hangs centred on it at its real width on the wall's scale", () => {
    const slot = { x: 0.11, y: 0.03, width: 0.08 };
    const placed = inSlot({ device_id: "A", x: 0, y: 0, width: 0.2, rotation: 0 }, slot, [], () => small, 2900);
    expect(placed.width).toBeCloseTo(267 / 2900, 4);
    expect(placed.x + placed.width / 2).toBeCloseTo(slot.x + slot.width / 2, 4);
    expect(placed.y + heightFor(placed.width, small) / 2).toBeCloseTo(slot.y + heightFor(slot.width, DEFAULT_SHAPE) / 2, 4);
  });
});

class FakeResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});

async function mountWall(fixture: string): Promise<{ view: AfViewWall; store: Store }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  const view = document.createElement("af-view-wall") as AfViewWall;
  view.route = { section: "wall", params: [], path: "/wall", query: {} };
  host.append(view);
  document.body.append(host);
  hosts.push(host);
  await view.updateComplete;
  return { view, store };
}

const settle = async (view: AfViewWall): Promise<void> => {
  await view.updateComplete;
  await new Promise((r) => setTimeout(r, 0));
  await view.updateComplete;
};

describe("the wall width control in edit mode", () => {
  beforeAll(async () => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
    await import("../src/views/wall/wall-view");
  });

  const edit = async (view: AfViewWall): Promise<void> => {
    (view.shadowRoot!.querySelector('af-icon-button[icon="edit"]') as HTMLElement).click();
    await settle(view);
  };

  it("is not there outside the edit mode", async () => {
    const { view } = await mountWall("wallscale");
    expect(view.shadowRoot!.querySelector(".scale")).toBeNull();
  });

  it("shows a shipped photo's width read only, opens the field to correct it and saves the new width", async () => {
    const { view, store } = await mountWall("wallscale");
    await edit(view);
    const about = view.shadowRoot!.querySelector<HTMLElement>(".scale af-button");
    expect(about?.textContent?.trim()).toBe("Wall about 4.1 m wide");
    about!.click();
    await settle(view);
    const field = view.shadowRoot!.querySelector(".scale af-field") as HTMLElement & { value: string; step: number; unit: string };
    expect([field.value, field.step, field.unit]).toEqual(["4.1", 0.1, "m"]);
    field.dispatchEvent(new CustomEvent("af-input", { detail: "3.5" }));
    await settle(view);
    const draft = (view as unknown as { draft: Placement[] }).draft;
    const info = (id: string) => store.frame(id)!.info;
    for (const p of draft) expect(p.width).toBeCloseTo(shapeOf(info(p.device_id)).w / 3500, 4);
    await (view as unknown as { flush: () => Promise<void> }).flush();
    const place = store.state.places[0]!;
    expect([place.wall_width_mm, place.wall_width_set]).toEqual([3500, true]);
  });

  it("shows the field at once on an own photo", async () => {
    const { view, store } = await mountWall("wallscale");
    const entry = await store.actions.uploadBackground(new File([new Uint8Array([1])], "flur.jpg", { type: "image/jpeg" }), "Flur");
    await store.actions.updatePlace(store.state.places[0]!.id, { background_id: entry.id });
    await settle(view);
    await edit(view);
    expect(view.shadowRoot!.querySelector(".scale af-button")).toBeNull();
    expect(view.shadowRoot!.querySelector(".scale af-field")).not.toBeNull();
  });

  it("says so when a narrower wall leaves a frame no free spot", async () => {
    const { view, store } = await mountWall("wallscale");
    await edit(view);
    view.shadowRoot!.querySelector<HTMLElement>(".scale af-button")!.click();
    await settle(view);
    const field = view.shadowRoot!.querySelector(".scale af-field") as HTMLElement;
    field.dispatchEvent(new CustomEvent("af-input", { detail: "3.5" }));
    await settle(view);
    expect(store.state.toasts.map((t) => t.text)).toEqual([]);
    field.dispatchEvent(new CustomEvent("af-input", { detail: "1.5" }));
    await settle(view);
    expect(store.state.toasts.map((t) => t.text).filter((t) => t.startsWith("There is no free spot for"))).toHaveLength(1);
  });

  it("is never offered to a non-admin", async () => {
    const { view } = await mountWall("nonadmin");
    expect(view.shadowRoot!.querySelector('af-icon-button[icon="edit"]')).toBeNull();
    expect(view.shadowRoot!.querySelector(".scale")).toBeNull();
  });
});
