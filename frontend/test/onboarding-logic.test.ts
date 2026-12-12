import { describe, expect, it, vi } from "vitest";
import type { FrameEntry } from "../src/api/contract";
import { houseOf } from "../src/data/house";
import { shapeOf } from "../src/data/frame-specs";
import { callsPerDay } from "../src/views/schedules/logic";
import {
  advance,
  costNote,
  dailyRotation,
  defaultBackground,
  FRESH,
  hasOwnName,
  imageOutcome,
  imageStepIndex,
  isUpsideDown,
  loadProgress,
  mountingFor,
  primeProgress,
  PROGRESS_KEY,
  saveProgress,
  scheduleTargetPhrase,
  setupFacts,
  setupGroups,
  shouldAutoShow,
  slotPlacements,
  swipeDirection,
  turnDegrees,
  USER_DATA_KEY,
  wallPhotoProblem,
} from "../src/views/onboarding/logic";
import { createMockTransport } from "../src/data/mock";
import { Store } from "../src/data/store";
import { buildFixture } from "../src/data/fixtures";
import { DEFAULT_SHAPE, fitsWall, heightFor, rectOf } from "../src/views/wall/geometry";

const memory = (): Storage => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) } as Storage;
};

describe("first run", () => {
  const fresh = { status: "ready", isAdmin: true, frames: 4, rotations: 0, deliveries: 0 };

  it("opens on its own only for an admin with frames and nothing sent or scheduled", () => {
    expect(shouldAutoShow(fresh, FRESH)).toBe(true);
    expect(shouldAutoShow({ ...fresh, isAdmin: false }, FRESH)).toBe(false);
    expect(shouldAutoShow({ ...fresh, frames: 0 }, FRESH)).toBe(false);
    expect(shouldAutoShow({ ...fresh, rotations: 1 }, FRESH)).toBe(false);
    expect(shouldAutoShow({ ...fresh, deliveries: 3 }, FRESH)).toBe(false);
    expect(shouldAutoShow({ ...fresh, status: "booting" }, FRESH)).toBe(false);
  });

  it("stays closed once put off or finished", () => {
    expect(shouldAutoShow(fresh, { ...FRESH, later: true })).toBe(false);
    expect(shouldAutoShow(fresh, { ...FRESH, finished: true })).toBe(false);
  });

  it("stays closed for a user who set the frames up elsewhere: places exist and every frame has its own name", () => {
    // every combination of places and naming, on an otherwise fresh setup
    expect(shouldAutoShow({ ...fresh, places: 1, named: true }, FRESH)).toBe(false);
    expect(shouldAutoShow({ ...fresh, places: 3, named: true }, FRESH)).toBe(false);
    expect(shouldAutoShow({ ...fresh, places: 1, named: false }, FRESH)).toBe(true);
    expect(shouldAutoShow({ ...fresh, places: 0, named: true }, FRESH)).toBe(true);
    expect(shouldAutoShow({ ...fresh, places: 0, named: false }, FRESH)).toBe(true);
    expect(shouldAutoShow({ ...fresh, places: 1 }, FRESH)).toBe(true);
  });

  it("tells a frame's own name from the maker's", () => {
    const info = (name: string, model = "AI Art Frame") => ({ name, model, device_id: "AA0000000099" });
    expect(hasOwnName(info("Büro links"))).toBe(true);
    expect(hasOwnName(info("Flur"))).toBe(true);
    expect(hasOwnName(info("AI Art Frame 3C"))).toBe(false);
    expect(hasOwnName(info("ai art frame"))).toBe(false);
    expect(hasOwnName(info("  AI Art Frame 2 7F", "AI Art Frame 2"))).toBe(false);
    expect(hasOwnName(info("AA0000000099"))).toBe(false);
    expect(hasOwnName(info("   "))).toBe(false);
    // a model the backend does not know yet says nothing against the name
    expect(hasOwnName(info("Anrichte", ""))).toBe(true);
  });

  it("advances chapter by chapter and finishes after the last", () => {
    let p = advance(FRESH, "frames");
    expect(p).toMatchObject({ step: "walls", done: ["frames"], finished: false });
    p = advance(advance(advance(p, "walls"), "image"), "automation");
    expect(p).toMatchObject({ step: "done", done: ["frames", "walls", "image", "automation"], finished: true });
    expect(advance(p, "walls").done).toHaveLength(4);
  });

  it("keeps progress and survives broken storage", () => {
    const store = memory();
    saveProgress({ ...FRESH, step: "image", done: ["frames", "walls"] }, store);
    expect(loadProgress(store)).toEqual({ step: "image", done: ["frames", "walls"], later: false, finished: false });
    store.setItem(PROGRESS_KEY, "{not json");
    expect(loadProgress(store)).toEqual(FRESH);
    store.setItem(PROGRESS_KEY, JSON.stringify({ step: "nowhere", done: ["frames", "bogus"] }));
    expect(loadProgress(store)).toEqual({ ...FRESH, done: ["frames"] });
  });

  describe("per HA user", () => {
    const userData = (initial?: unknown) => {
      const values = new Map<string, unknown>(initial === undefined ? [] : [[USER_DATA_KEY, initial]]);
      return {
        values,
        get: vi.fn(async (key: string) => values.get(key) ?? null),
        set: vi.fn(async (key: string, value: unknown) => void values.set(key, value)),
      };
    };

    it("opens put off or finished in a new browser when the HA user decided so elsewhere", async () => {
      for (const decided of [{ later: true, finished: false }, { later: false, finished: true }, { later: true, finished: true }]) {
        await primeProgress(userData(decided));
        const browser = memory();
        expect(loadProgress(browser)).toEqual({ ...FRESH, ...decided });
        expect(shouldAutoShow({ status: "ready", isAdmin: true, frames: 4, rotations: 0, deliveries: 0 }, loadProgress(browser))).toBe(false);
      }
    });

    it("keeps this browser's step and chapters next to the user's decisions", async () => {
      await primeProgress(userData({ later: true }));
      const browser = memory();
      browser.setItem(PROGRESS_KEY, JSON.stringify({ step: "image", done: ["frames", "walls"], later: false, finished: false }));
      expect(loadProgress(browser)).toEqual({ step: "image", done: ["frames", "walls"], later: true, finished: false });
    });

    it("reads nothing set, junk or a failed read as undecided", async () => {
      for (const value of [null, undefined, "yes", 42, { later: "true" }]) {
        await primeProgress(userData(value));
        expect(loadProgress(memory())).toEqual(FRESH);
      }
      const broken = { get: async () => Promise.reject(new Error("unknown_command")), set: async () => undefined };
      await expect(primeProgress(broken)).resolves.toBeUndefined();
      expect(loadProgress(memory())).toEqual(FRESH);
    });

    it("writes Später and finished to the HA user when they change, and only then", async () => {
      const data = userData();
      await primeProgress(data);
      const browser = memory();
      saveProgress({ ...FRESH, step: "walls", done: ["frames"] }, browser);
      expect(data.set).not.toHaveBeenCalled();
      saveProgress({ ...FRESH, later: true }, browser);
      expect(data.set).toHaveBeenLastCalledWith(USER_DATA_KEY, { later: true, finished: false });
      saveProgress({ ...FRESH, step: "image", later: true }, browser);
      expect(data.set).toHaveBeenCalledTimes(1);
      saveProgress({ ...FRESH, step: "done", later: true, finished: true }, browser);
      expect(data.set).toHaveBeenLastCalledWith(USER_DATA_KEY, { later: true, finished: true });
      saveProgress({ ...FRESH }, browser);
      expect(data.set).toHaveBeenLastCalledWith(USER_DATA_KEY, { later: false, finished: false });
      expect(data.set).toHaveBeenCalledTimes(3);
    });

    it("keeps working when the write fails", async () => {
      await primeProgress({ get: async () => null, set: async () => Promise.reject(new Error("lost")) });
      const browser = memory();
      expect(() => saveProgress({ ...FRESH, later: true }, browser)).not.toThrow();
      await new Promise((r) => setTimeout(r, 0));
      expect(loadProgress(browser).later).toBe(true);
    });

    it("is read before the panel turns ready, so the auto open check sees it", async () => {
      const mock = createMockTransport({ fixture: "firstrun", delayScale: 0 });
      await mock.call("frontend/set_user_data", { key: USER_DATA_KEY, value: { later: true, finished: false } });
      const store = new Store();
      const seen: boolean[] = [];
      store.subscribe(() => {
        if (store.state.status === "ready" && seen.length === 0) seen.push(loadProgress(memory()).later);
      });
      await store.start(mock);
      expect(seen).toEqual([true]);
      // and a decision made in the panel reaches the HA user
      saveProgress({ ...FRESH, finished: true }, memory());
      await vi.waitFor(async () => expect((await mock.call("frontend/get_user_data", { key: USER_DATA_KEY })).value).toEqual({ later: false, finished: true }));
      store.stop();
    });
  });

  it("maps orientation and upside down onto the backend mounting", () => {
    expect([mountingFor("portrait", false), mountingFor("landscape", false), mountingFor("portrait", true), mountingFor("landscape", true)]).toEqual([0, 270, 180, 90]);
    expect([0, 90, 180, 270].map(isUpsideDown)).toEqual([false, true, true, false]);
    expect(turnDegrees(0, 270)).toBe(-90);
    expect(turnDegrees(270, 0)).toBe(90);
    expect(turnDegrees(0, 180)).toBe(180);
  });

  const unknown = (): undefined => undefined;

  it("hangs frames centred on the default slots in order, at their size on the wall's width", () => {
    const slots = [
      { x: 0.1, y: 0.2, width: 0.12 },
      { x: 0.5, y: 0.2, width: 0.12 },
    ];
    // a 13.3 in Gen 2 upright (the default shape) on a 2.67 m wall is 0.1 photo widths wide
    expect(slotPlacements(["A", "B"], slots, unknown, 2670).map((p) => [p.device_id, p.x, p.width])).toEqual([
      ["A", 0.11, 0.1],
      ["B", 0.51, 0.1],
    ]);
  });

  type Box = { x: number; y: number; r: number; b: number };
  const box = (s: { x: number; y: number; width: number }): Box => ({ x: s.x, y: s.y, r: s.x + s.width, b: s.y + heightFor(s.width, DEFAULT_SHAPE) });
  const apart = (a: Box, b: Box): boolean => a.r <= b.x || b.r <= a.x || a.b <= b.y || b.b <= a.y;
  const inside = (a: Box, o: Box): boolean => a.x >= o.x - 1e-6 && a.y >= o.y - 1e-6 && a.r <= o.r + 1e-6 && a.b <= o.b + 1e-6;
  const shipped = buildFixture("default", Date.parse("2026-12-10T12:00:00")).bootstrap.backgrounds;

  it("gives every shipped wall four to six free wall slots that neither overlap nor leave the photo", () => {
    for (const wall of shipped) {
      expect(wall.default_slots.length).toBeGreaterThanOrEqual(4);
      expect(wall.default_slots.length).toBeLessThanOrEqual(6);
      const boxes = wall.default_slots.map(box);
      for (const [i, a] of boxes.entries()) {
        expect(inside(a, { x: 0, y: 0, r: 1, b: 1 })).toBe(true);
        for (const b of boxes.slice(i + 1)) expect(apart(a, b)).toBe(true);
      }
    }
  });

  it.each([7, 9, 10])("hangs %i frames at their real size on the photo, none over another, like the backend", (count) => {
    for (const wall of shipped) {
      const ids = Array.from({ length: count }, (_, i) => `F${i}`);
      const placed = slotPlacements(ids, wall.default_slots, unknown, wall.width_mm!);
      expect(placed.map((p) => p.device_id)).toEqual(ids);
      for (const p of placed) expect(p.width).toBeCloseTo(DEFAULT_SHAPE.w / wall.width_mm!, 4);
      const boxes = placed.map(box);
      for (const [i, a] of boxes.entries()) {
        expect(inside(a, { x: 0, y: 0, r: 1, b: 1 })).toBe(true);
        for (const b of boxes.slice(i + 1)) expect(apart(a, { ...b, x: b.x + 1e-3, y: b.y + 1e-3, r: b.r - 1e-3, b: b.b - 1e-3 })).toBe(true);
      }
    }
  });

  it.each([1, 4, 6, 13])("hangs %i frames on a photo without slots in a centred block", (count) => {
    const placed = slotPlacements(Array.from({ length: count }, (_, i) => `F${i}`), [], unknown, 3000);
    const boxes = placed.map(box);
    for (const [i, a] of boxes.entries()) {
      expect(inside(a, { x: 0, y: 0, r: 1, b: 1 })).toBe(true);
      for (const b of boxes.slice(i + 1)) expect(apart(a, b)).toBe(true);
    }
    // one row up to four frames, more rows after that
    expect(new Set(placed.map((p) => p.y)).size === 1).toBe(count <= 4);
  });

  it("starts four frames on a wall with a free slot for each, never across furniture", () => {
    const shipped = buildFixture("default", Date.parse("2026-12-10T12:00:00")).bootstrap.backgrounds;
    expect(defaultBackground(shipped, "wand-sideboard", 2)?.id).toBe("wand-sideboard");
    const wall = defaultBackground(shipped, "wand-sideboard", 4)!;
    expect(wall.default_slots.length).toBeGreaterThanOrEqual(4);
    // the four slots hold portrait frames that neither overlap nor leave the photo
    const rects = wall.default_slots.slice(0, 4).map((s) => ({ ...s, h: heightFor(s.width, DEFAULT_SHAPE) }));
    for (const [i, a] of rects.entries()) {
      expect(a.x + a.width).toBeLessThanOrEqual(1);
      expect(a.y + a.h).toBeLessThanOrEqual(1);
      for (const b of rects.slice(i + 1)) {
        const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart).toBe(true);
      }
    }
    // an own photo knows no furniture, so it is never picked on its own
    const own = { id: "custom-1", shipped: false, default_slots: [{}, {}, {}, {}, {}, {}] };
    expect(defaultBackground([own, ...shipped], "wand-sideboard", 6)?.id).toBe("wand-sideboard");
  });

  it("the first run fixture hangs four frames at the photo's width on its free wall, apart, like the backend", () => {
    const { bootstrap } = buildFixture("firstrun", Date.parse("2026-12-10T12:00:00"));
    const place = bootstrap.places[0]!;
    const wall = bootstrap.backgrounds.find((b) => b.id === place.background_id)!;
    expect(place.placements.length).toBe(bootstrap.frames.length);
    expect(place.wall_width_mm).toBe(wall.width_mm);
    const shapeById = (id: string) => shapeOf(bootstrap.frames.find((f) => f.info.device_id === id)!.info);
    const boxes = place.placements.map((p) => rectOf(p, shapeById(p.device_id)));
    place.placements.forEach((p, i) => {
      expect(p.width).toBeCloseTo(shapeById(p.device_id).w / wall.width_mm!, 4);
      expect(fitsWall(boxes[i]!, wall.free_areas ?? [], boxes.filter((_, j) => j !== i)), p.device_id).toBe(true);
    });
  });

  it("names the schedule target by its frames when a wall holds them all", () => {
    expect(scheduleTargetPhrase({ type: "place", label: "Alle Rahmen", frames: 4 }, 4)).toEqual({ key: "ob.auto.onAll", name: "Alle Rahmen", count: 4 });
    expect(scheduleTargetPhrase({ type: "place", label: "Flur", frames: 2 }, 4).key).toBe("ob.auto.onWall");
    expect(scheduleTargetPhrase({ type: "place", label: "Flur", frames: 1 }, 1).key).toBe("ob.auto.onWall");
    expect(scheduleTargetPhrase({ type: "frame", label: "Büro links", frames: 1 }, 4).key).toBe("ob.auto.onFrame");
  });

  it("tells wall photo upload errors apart", () => {
    expect(["too_large", "413", "unreadable", "415", "network", "aborted", "500"].map((code) => wallPhotoProblem({ code }))).toEqual([
      "size",
      "size",
      "unreadable",
      "unreadable",
      "network",
      "aborted",
      "other",
    ]);
    expect(wallPhotoProblem(null)).toBe("other");
  });

  it("tells a delivery in four plain steps", () => {
    expect(["queued", "preparing", "uploading", "evicting", "confirming", "shown"].map((p) => imageStepIndex(p as never))).toEqual([0, 0, 1, 1, 2, 4]);
    expect(imageOutcome("confirming")).toBe("running");
    expect(imageOutcome("unconfirmed")).toBe("unconfirmed");
    expect(imageOutcome("failed")).toBe("failed");
    expect(imageOutcome("shown")).toBe("shown");
  });

  it("plans one change a day for the quick schedule", () => {
    const r = dailyRotation("album-natur", { type: "place", id: "p1" }, 7);
    expect(r.windows[0]).toMatchObject({ start: "07:00", end: "07:30" });
    expect(callsPerDay({ ...r, id: "x" }, 4)).toBe(16);
  });

  it("tells an exhausted budget apart from a tight one", () => {
    expect(costNote("ok", false)).toBe("fits");
    expect(costNote("tight", false)).toBe("tight");
    expect(costNote("over", false)).toBe("tight");
    expect(costNote("over", true)).toBe("out");
    expect(costNote("ok", true)).toBe("out");
  });

  it("swipes only on a clear sideways move", () => {
    expect(swipeDirection(-80, 10)).toBe(1);
    expect(swipeDirection(80, 10)).toBe(-1);
    expect(swipeDirection(30, 0)).toBe(0);
    expect(swipeDirection(80, 70)).toBe(0);
  });
});

describe("frames chapter grouping", () => {
  const frame = (id: string, name: string, area: string | null): FrameEntry => ({ info: { device_id: id, name, area_id: area } } as unknown as FrameEntry);
  const home = { floors: [{ floor_id: "eg", name: "Erdgeschoss", icon: null, level: 0 }], areas: [{ area_id: "a", name: "Büro", icon: null, picture: null, floor_id: "eg" }], labels: [] };

  it("groups by room, then the loose frames, and counts rooms and floors", () => {
    const house = houseOf([frame("1", "Links", "a"), frame("2", "Rechts", null)], home, "de");
    expect(setupGroups(house).flatMap((s) => s.groups).map((g) => [g.title, g.noRoom, g.frames.length])).toEqual([["Büro", false, 1], [null, true, 1]]);
    expect(setupFacts(house)).toEqual({ rooms: 1, floors: 1 });
  });

  const wide = {
    floors: [
      { floor_id: "eg", name: "Erdgeschoss", icon: null, level: 0 },
      { floor_id: "og", name: "Obergeschoss", icon: null, level: 1 },
    ],
    areas: [
      { area_id: "a", name: "Büro", icon: null, picture: null, floor_id: "eg" },
      { area_id: "b", name: "Flur", icon: null, picture: null, floor_id: "og" },
      { area_id: "c", name: "Keller", icon: null, picture: null, floor_id: null },
    ],
    labels: [],
  };

  it("counts rooms on floors and heads each floor, then the rooms without a floor, when floors show", () => {
    const house = houseOf([frame("1", "A", "a"), frame("2", "B", "b"), frame("3", "C", "c")], wide, "de");
    expect(setupFacts(house)).toEqual({ rooms: 3, floors: 2 });
    expect(setupGroups(house).map((s) => [s.heading, s.floor, s.groups.map((g) => g.title)])).toEqual([
      ["floor", "Erdgeschoss", ["Büro"]],
      ["floor", "Obergeschoss", ["Flur"]],
      ["nofloor", "", ["Keller"]],
    ]);
  });

  it("names no floor when one floor holds everything", () => {
    const house = houseOf([frame("1", "A", "a")], wide, "de");
    expect(house.floorHeadings).toBe(false);
    expect(setupFacts(house)).toEqual({ rooms: 1, floors: 0 });
    expect(setupGroups(house).map((s) => s.heading)).toEqual([null]);
  });

  it("names no floor when the rooms have none", () => {
    const flat = { floors: [], areas: [{ area_id: "a", name: "Büro", icon: null, picture: null, floor_id: null }, { area_id: "b", name: "Flur", icon: null, picture: null, floor_id: null }], labels: [] };
    const house = houseOf([frame("1", "A", "a"), frame("2", "B", "b")], flat, "de");
    expect(setupFacts(house)).toEqual({ rooms: 2, floors: 0 });
    expect(setupGroups(house).map((s) => s.heading)).toEqual([null]);
  });

  it("is one flat group without a heading when no frame has a room", () => {
    const house = houseOf([frame("1", "Links", null)], home, "de");
    expect(setupGroups(house)).toEqual([{ heading: null, floor: "", groups: [{ title: null, noRoom: false, frames: house.flat }] }]);
  });
});
