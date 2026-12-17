/**
 * What a frame shows (source): every state of the "Zeigt" section and its editor on "Sofa" (AA0000000003,
 * Gen 2, hangs on the wall "Wohnzimmer", which has the wall rotation "rot-1" in the default fixture) unless named.
 * Every figure is invented to show the wording.
 *
 * `sourceOwnAlbums` own setting, two albums in order. `sourceOwnTimes` the same with times (every second weekend, Wednesday
 * afternoons) and a condition. `sourceStatic` own setting, one picture stays.
 * `sourceWall` the wall decides alone (no own setting). `sourceOwnOverWall` own setting that replaces the wall.
 * `sourceSeveral` two old schedules of the frame run side by side. `sourceFrameGen2` the frame's own pictures.
 * `sourceFrameGen1` the same on "Büro links" (Gen 1, no stepping). `sourceLibrary` the whole library.
 * `sourceEmpty` the chosen album has no picture. `sourceDeleted` the chosen album is gone.
 * `sourceBudget` the request budget is used up. `sourceAsleep` a sleep plan holds the frame now.
 * `sourcePaused` the own setting is paused until tonight. `sourceNever` a sleep plan leaves no minute for the setting.
 * `sourceOffline` the frame stopped answering. `sourceSlideshow` the frame's own vendor slideshow runs.
 * `sourceNonAdmin` the same as `sourceOwnAlbums`, without admin rights. `sourceLoading` the cost preview never answers.
 */
import type { FrameEntry, FrameSleep, Rotation, SleepPlan } from "../../api/contract";
import type { MockData } from "../fixtures";
import { times, window } from "../fixture-times";
import { SLEEP } from "./sleep";

const SOFA = "AA0000000003";
const BUERO = "AA0000000001";

const rotation = (change: Partial<Rotation>): Rotation => ({
  id: "own-1",
  target_type: "frame",
  target_id: SOFA,
  album_id: "album-natur",
  album_ids: ["album-natur"],
  source: "albums",
  mode: "rotate",
  replaces_place: true,
  interval_minutes: 180,
  ...times(),
  order: "shuffle",
  enabled: true,
  ...change,
});

const withRotations = (data: MockData, rotations: Rotation[]): MockData => ({ ...data, bootstrap: { ...data.bootstrap, rotations } });

/** The wall rotation of the default fixture stays; the frame's own entries are added. */
const withOwn = (data: MockData, ...own: Rotation[]): MockData => {
  const next = withRotations(data, [...data.bootstrap.rotations.filter((r) => r.target_id !== SOFA), ...own]);
  // the week's plan follows the setting that runs (a day has 1440 minutes), so the section never contradicts the interval
  const first = own.find((r) => r.mode === "rotate");
  const planned = first ? Math.round((7 * 1440) / first.interval_minutes) : 0;
  const sleep = next.bootstrap.sleep ?? SLEEP.empty(next.bootstrap.frames.map((f) => f.info.device_id));
  const frames = sleep.frames.map((f) => (f.device_id === SOFA ? { ...f, planned_7d: planned, planned_7d_without_sleep: planned } : f));
  return { ...next, bootstrap: { ...next.bootstrap, sleep: { ...sleep, frames } } };
};

const patchFrame = (data: MockData, id: string, change: (f: FrameEntry) => FrameEntry): MockData => ({
  ...data,
  bootstrap: { ...data.bootstrap, frames: data.bootstrap.frames.map((f) => (f.info.device_id === id ? change(f) : f)) },
});

/** Sofa without the temporary picture and the planned change of the default fixture, so the section reads alone. */
const calm = (data: MockData): MockData => patchFrame(data, SOFA, (f) => ({ ...f, temporary: null, next_change: null }));

export const sourceOwnAlbums = (_nowMs: number, base: () => MockData): MockData =>
  withOwn(calm(base()), rotation({ album_id: "album-natur", album_ids: ["album-natur", "album-abstrakt"], order: "sequential", interval_minutes: 180 }));

export const sourceOwnTimes = (_nowMs: number, base: () => MockData): MockData => {
  const kim = window([4], "16:00", "18:00");
  const rules = [
    { ...kim, id: "kim", every: 2, end_day: 2, start_date: "2026-11-20" },
    { ...window([2], "14:00", "18:00"), id: "wed" },
  ];
  const conditions = [{ kind: "entity" as const, entity_id: "input_boolean.gaestemodus", persons: [], state: "off" as const }];
  return withOwn(calm(base()), rotation({ album_id: "album-natur", album_ids: ["album-natur", "album-abstrakt"], order: "sequential", interval_minutes: 180, rules, conditions }));
};

export const sourceStatic = (_nowMs: number, base: () => MockData): MockData => withOwn(calm(base()), rotation({ mode: "static", interval_minutes: 180 }));

/** The wall decides alone: the old per-frame schedules of "Sofa" are gone. */
export const sourceWall = (_nowMs: number, base: () => MockData): MockData => calm(base());

export const sourceOwnOverWall = (_nowMs: number, base: () => MockData): MockData =>
  withOwn(calm(base()), rotation({ album_id: "album-abstrakt", album_ids: ["album-abstrakt"], order: "shuffle", interval_minutes: 60 }));

export const sourceSeveral = (_nowMs: number, base: () => MockData): MockData =>
  withOwn(
    calm(base()),
    rotation({ id: "old-1", replaces_place: false, album_id: "album-natur", album_ids: ["album-natur"], interval_minutes: 120 }),
    rotation({
      id: "old-2",
      replaces_place: false,
      album_id: "album-abstrakt",
      album_ids: ["album-abstrakt"],
      interval_minutes: 240,
      order: "sequential",
      ...times(window([5, 6], "10:00", "18:00", "album-abstrakt")),
    }),
  );

export const sourceFrameGen2 = (_nowMs: number, base: () => MockData): MockData =>
  withOwn(calm(base()), rotation({ source: "frame", album_id: "", album_ids: [], order: "sequential", interval_minutes: 360 }));

/** "Büro links" is a Gen 1 frame: it has no stepping command, so the frame source is not offered. */
export const sourceFrameGen1 = (_nowMs: number, base: () => MockData): MockData => {
  const data = patchFrame(base(), BUERO, (f) => ({ ...f, temporary: null, next_change: null }));
  return withRotations(data, [...data.bootstrap.rotations.filter((r) => r.target_id !== BUERO), rotation({ id: "own-gen1", target_id: BUERO, mode: "static", interval_minutes: 180 })]);
};

export const sourceLibrary = (_nowMs: number, base: () => MockData): MockData =>
  withOwn(calm(base()), rotation({ source: "library", album_id: "", album_ids: [], order: "shuffle", interval_minutes: 120 }));

/** The album of the own setting has no picture left. */
export const sourceEmpty = (_nowMs: number, base: () => MockData): MockData => {
  const data = sourceOwnAlbums(0, base);
  const albums = data.albums.map((a) => (a.id === "album-natur" || a.id === "album-abstrakt" ? { ...a, cover_image_id: null, image_ids: [] } : a));
  return { ...data, albums, bootstrap: { ...data.bootstrap, albums } };
};

/** One of the two albums is deleted. */
export const sourceDeleted = (_nowMs: number, base: () => MockData): MockData => {
  const data = sourceOwnAlbums(0, base);
  const albums = data.albums.filter((a) => a.id !== "album-abstrakt");
  return { ...data, albums, bootstrap: { ...data.bootstrap, albums } };
};

export const sourceBudget = (_nowMs: number, base: () => MockData): MockData => {
  const data = sourceOwnAlbums(0, base);
  return { ...data, bootstrap: { ...data.bootstrap, usage: { ...data.bootstrap.usage, used_today: data.bootstrap.usage.share } } };
};

const NAP: SleepPlan = {
  id: "frame-shows-source-nap",
  name: "Nachtruhe",
  origin_rotation_id: null,
  target_type: "frame",
  target_id: SOFA,
  windows: [{ days: [0, 1, 2, 3, 4, 5, 6], start: "00:00", end: "23:59" }],
  enabled: true,
};

/** Every frame awake and unplanned but "Sofa", which `change` shapes. */
const sleepOf = (data: MockData, plan: SleepPlan, change: (f: FrameSleep) => FrameSleep): MockData => {
  const frames = data.bootstrap.frames.map((f): FrameSleep => {
    const awake: FrameSleep = {
      device_id: f.info.device_id,
      asleep: false,
      reasons: [],
      plan_ids: [],
      until: null,
      skipped_7d: 0,
      planned_7d: 56,
      planned_7d_without_sleep: 56,
      dead_rotation_ids: [],
      battery: null,
    };
    return f.info.device_id === SOFA ? change(awake) : awake;
  });
  return { ...data, bootstrap: { ...data.bootstrap, sleep: { plans: [plan], holds: [], frames } } };
};

export const sourceAsleep = (nowMs: number, base: () => MockData): MockData =>
  sleepOf(sourceOwnAlbums(nowMs, base), NAP, (f) => ({ ...f, asleep: true, reasons: ["plan"], plan_ids: [NAP.id], until: new Date(nowMs + 5 * 3_600_000).toISOString() }));

export const sourceNever = (nowMs: number, base: () => MockData): MockData =>
  sleepOf(sourceOwnAlbums(nowMs, base), NAP, (f) => ({ ...f, plan_ids: [NAP.id], dead_rotation_ids: ["own-1"], planned_7d: 0 }));

/** The own setting is paused until tonight. */
export const sourcePaused = (nowMs: number, base: () => MockData): MockData => {
  const end = new Date(nowMs);
  end.setHours(23, 0, 0, 0);
  return patchFrame(sourceOwnAlbums(nowMs, base), SOFA, (f) => ({ ...f, schedule_paused: { until: end.toISOString() } }));
};

export const sourceOffline = (nowMs: number, base: () => MockData): MockData =>
  patchFrame(sourceOwnAlbums(nowMs, base), SOFA, (f) => ({ ...f, status: f.status ? { ...f.status, online: false } : f.status }));

export const sourceSlideshow = (nowMs: number, base: () => MockData): MockData =>
  patchFrame(sourceOwnAlbums(nowMs, base), SOFA, (f) => ({ ...f, status: f.status ? { ...f.status, display_mode: 1 } : f.status }));

export const sourceNonAdmin = (nowMs: number, base: () => MockData): MockData => {
  const data = sourceOwnAlbums(nowMs, base);
  return { ...data, bootstrap: { ...data.bootstrap, is_admin: false } };
};

export const sourceLoading = (nowMs: number, base: () => MockData): MockData => ({ ...sourceOwnAlbums(nowMs, base), previewPending: true });
