import { beforeAll, describe, expect, it } from "vitest";
import type { Album, FrameEntry, FrameSleep, Place, Rotation, RotationPreview } from "../src/api/contract";
import { buildFixture } from "../src/data/fixtures";
import { setLanguage } from "../src/i18n";
import { targetFrameIds } from "../src/views/schedules/logic";
import { times, window } from "./support/rules";
import { missingAlbumIds, normalizeRotation, presetRow, showsFact, showsFor, showsIcon, showsMeta, showsNotices, showsSentence, sourcePool, type NoticeInput } from "../src/views/frames/shows-logic";

const NOW = Date.UTC(2026, 11, 10, 12);
const data = buildFixture("default", NOW);
const places = data.bootstrap.places as Place[];
const albums = data.bootstrap.albums as Album[];
const entry = data.bootstrap.frames.find((f) => f.info.device_id === "AA0000000003") as FrameEntry;
const SOFA = "AA0000000003";

const rot = (change: Partial<Rotation>): Rotation => ({
  id: "r",
  target_type: "frame",
  target_id: SOFA,
  album_id: "album-natur",
  album_ids: ["album-natur"],
  source: "albums",
  mode: "rotate",
  replaces_place: true,
  interval_minutes: 60,
  ...times(),
  order: "shuffle",
  enabled: true,
  ...change,
});
const wall = rot({ id: "wall", target_type: "place", target_id: "place-wohnzimmer", replaces_place: false });

beforeAll(() => setLanguage("de"));

describe("which setting decides", () => {
  it("an own setting decides alone, even when it is paused, and names the walls it replaces", () => {
    const shows = showsFor(SOFA, { places, rotations: [wall, rot({ enabled: false })] });
    expect(shows.kind).toBe("own");
    expect(shows.kind === "own" && shows.replacesWalls.map((p) => p.id)).toEqual(["place-wohnzimmer"]);
  });
  it("a wall decides when the frame has no own setting; a disabled wall does not", () => {
    expect(showsFor(SOFA, { places, rotations: [wall] }).kind).toBe("wall");
    expect(showsFor(SOFA, { places, rotations: [{ ...wall, enabled: false }] }).kind).toBe("none");
  });
  it("old schedules that run side by side are 'several'; a single one is the frame's own", () => {
    const old = (id: string): Rotation => rot({ id, replaces_place: false });
    expect(showsFor(SOFA, { places, rotations: [old("a"), old("b")] }).kind).toBe("several");
    expect(showsFor(SOFA, { places, rotations: [old("a"), wall] }).kind).toBe("several");
    expect(showsFor(SOFA, { places: [], rotations: [old("a")] }).kind).toBe("own");
  });
  it("nothing stored shows nothing", () => {
    expect(showsFor(SOFA, { places: [], rotations: [] }).kind).toBe("none");
  });
  it("a wall's target list drops the frames that have an own setting", () => {
    expect(targetFrameIds(wall, places)).toContain(SOFA);
    expect(targetFrameIds(wall, places, [rot({ enabled: false })])).not.toContain(SOFA);
  });
});

describe("normalizeRotation", () => {
  it("mirrors the first album into album_id and keeps the order", () => {
    const n = normalizeRotation({ ...rot({}), album_id: "x", album_ids: ["b", "a", "b"] });
    expect([n.album_ids, n.album_id]).toEqual([["b", "a"], "b"]);
  });
  it("lifts a legacy album_id into the list and drops albums of other sources", () => {
    expect(normalizeRotation({ ...rot({}), album_ids: [], album_id: "a" }).album_ids).toEqual(["a"]);
    const lib = normalizeRotation({ ...rot({ source: "library" }), album_ids: ["a"], album_id: "a" });
    expect([lib.album_ids, lib.album_id]).toEqual([[], ""]);
  });
  it("a wall rotation never replaces anything", () => {
    expect(normalizeRotation({ ...wall, replaces_place: true }).replaces_place).toBe(false);
  });
});

describe("sentences", () => {
  it("says mode, interval, albums and times in one sentence", () => {
    const r = rot({ album_ids: ["album-natur", "album-abstrakt"], interval_minutes: 45, ...times(window([0, 1, 2, 3, 4, 5, 6], "07:00", "21:00")) });
    expect(showsSentence(r, albums)).toBe("Wechselt alle 45 Minuten zu einem zufälligen Bild aus den Alben „Natur“ und „Abstrakt“, täglich von 7:00 bis 21:00.");
  });
  it("a static setting says the picture stays; on a frame with its own slideshow it warns", () => {
    expect(showsSentence(rot({ mode: "static" }), albums)).toBe("Keine Diashow. Das Bild bleibt, bis du ein anderes schickst.");
    expect(showsSentence(rot({ mode: "static" }), albums, true)).toContain("Diashow des Rahmens");
  });
  it("the short phrase of lists and the wall", () => {
    expect(showsFact(rot({}), albums)).toBe("zufällig aus „Natur“");
    expect(showsFact(rot({ album_ids: ["album-natur", "album-abstrakt"], order: "sequential" }), albums)).toBe("der Reihe nach aus 2 Alben");
    expect(showsFact(rot({ source: "frame", album_ids: [], album_id: "" }), albums)).toBe("vom Rahmen");
    expect(showsFact(rot({ mode: "static" }), albums)).toBeNull();
  });
  it("names no count of albums when every album of the setting is gone", () => {
    expect(showsFact(rot({ album_id: "album-gone", album_ids: ["album-gone"] }), albums)).toBeNull();
    expect(showsFact(rot({ album_id: "", album_ids: [] }), albums)).toBeNull();
    setLanguage("en", "24");
    expect(showsFact(rot({ album_id: "album-gone", album_ids: ["album-gone"] }), albums)).toBeNull();
    setLanguage("de", "24");
  });
});

describe("pool", () => {
  it("counts each picture of the chosen albums once", () => {
    const shared: Album[] = [
      { id: "a", name: "A", cover_image_id: null, image_ids: ["1", "2"], created_at: "" },
      { id: "b", name: "B", cover_image_id: null, image_ids: ["2", "3"], created_at: "" },
    ];
    expect(sourcePool(rot({ album_ids: ["a", "b"] }), shared, [], null, null).total).toBe(3);
  });
  it("the library and the frame's own album bring their own count", () => {
    expect(sourcePool(rot({ source: "library" }), albums, [], 312, null).total).toBe(312);
    expect(sourcePool(rot({ source: "frame" }), albums, [], 312, 7).total).toBe(7);
  });
  it("names the albums that are gone", () => {
    expect(missingAlbumIds(rot({ album_ids: ["album-natur", "weg"] }), albums)).toEqual(["weg"]);
  });
});

describe("interval rows", () => {
  const preview = (over: Partial<RotationPreview["per_interval"][number]>): RotationPreview => ({
    projected: 0,
    base_load: 0,
    limit: 4500,
    share: 5000,
    battery: {},
    calls_per_change: 11,
    per_interval: [{ minutes: 60, changes_per_day: { [SOFA]: 24 }, requests_per_day: 264, projected: 2000, fits: true, dwell_minutes: { [SOFA]: 15 }, ...over }],
  });
  it("shows the figures while the preview answers and nothing while it loads", () => {
    expect(presetRow(60, null, SOFA, 80, 5).meta).toBeNull();
    expect(presetRow(60, preview({}), SOFA, 80, 5).meta).toContain("24");
  });
  it("says one picture in the singular", () => {
    expect(presetRow(60, preview({ changes_per_day: { [SOFA]: 1 } }), SOFA, 80, 5).meta).toMatch(/Etwa 1 Bild am Tag/);
  });
  it("switches a row off with the reason: over budget, or a battery that needs longer than the interval", () => {
    expect(presetRow(60, preview({ fits: false }), SOFA, 80, 5)).toMatchObject({ disabled: true });
    expect(presetRow(15, { ...preview({}), per_interval: [{ ...preview({}).per_interval[0]!, minutes: 15, dwell_minutes: { [SOFA]: 30 } }] }, SOFA, 12, 5)).toMatchObject({ disabled: true });
  });
});

describe("notices", () => {
  const input = (change: Partial<NoticeInput> & { rotation?: Rotation }): NoticeInput => ({
    shows: { kind: "own", rotation: change.rotation ?? rot({}), replacesWalls: [] },
    albums,
    entry,
    frameName: "Sofa",
    sleep: undefined,
    budgetExhausted: false,
    isAdmin: true,
    now: new Date(NOW),
    libraryTotal: 10,
    frameAlbumCount: null,
    ...change,
  });
  it("says nothing when all is well", () => {
    expect(showsNotices(input({}))).toEqual([]);
  });
  it("a deleted album: all of them is a warning with a way out, some is a hint", () => {
    expect(showsNotices(input({ rotation: rot({ album_ids: ["weg"], album_id: "weg" }) })).map((n) => [n.kind, n.action])).toEqual([["deletedAll", "change"]]);
    expect(showsNotices(input({ rotation: rot({ album_ids: ["album-natur", "weg"] }) })).map((n) => n.kind)).toEqual(["deletedSome"]);
  });
  it("never more than two, the most urgent first", () => {
    const sleep: FrameSleep = {
      device_id: SOFA,
      asleep: true,
      reasons: ["plan"],
      plan_ids: ["p"],
      until: null,
      skipped_7d: 0,
      planned_7d: 0,
      planned_7d_without_sleep: 0,
      dead_rotation_ids: ["r"],
      battery: null,
    };
    const kinds = showsNotices(input({ budgetExhausted: true, sleep })).map((n) => n.kind);
    expect(kinds).toEqual(["never", "budget"]);
  });
  it("a manual pause is left to the frame page, a static setting never reports a budget", () => {
    const paused = { ...entry, schedule_paused: { until: new Date(NOW + 3_600_000).toISOString() } };
    expect(showsNotices(input({ entry: paused })).map((n) => n.kind)).toEqual([]);
    expect(showsNotices(input({ rotation: rot({ mode: "static" }), budgetExhausted: true })).map((n) => n.kind)).toEqual([]);
  });
});

describe("meta line", () => {
  const NOON = new Date(NOW);
  it("states pictures a day from the week's plan", () => {
    expect(showsMeta({ planned_7d: 56, planned_7d_without_sleep: 56 }, null, NOON)).toContain("8");
  });
  it("never says 'less than once a day' when no plan is known or sleep takes every minute", () => {
    expect(showsMeta({ planned_7d: 0, planned_7d_without_sleep: 0 }, null, NOON)).toBe("");
    expect(showsMeta({ planned_7d: 0, planned_7d_without_sleep: 56 }, null, NOON)).toBe("");
  });
  it("says it for a plan that really is rarer than once a day", () => {
    expect(showsMeta({ planned_7d: 2, planned_7d_without_sleep: 2 }, null, NOON)).toContain("Seltener");
  });
});

describe("section row icon", () => {
  it("never draws a chevron for the frame's own pictures", () => {
    expect(showsIcon({ mode: "rotate", source: "frame", order: "sequential" })).toBe("frames");
    expect(showsIcon({ mode: "static", source: "frame", order: "sequential" })).toBe("still");
    expect(showsIcon(null)).toBe("still");
  });
});
