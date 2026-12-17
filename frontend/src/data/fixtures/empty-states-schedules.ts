/**
 * Empty and error states of the schedules and settings pages. Every figure is invented to show the wording.
 *
 * `schedNone` no schedule, admin. `schedNoneNonAdmin` no schedule, no admin rights. `schedPaused` every schedule paused.
 * `schedNoMoreToday` one schedule whose window is over for today. `schedAlbumEmpty` the album of "Wohnzimmer" has no
 * images. `schedAlbumGone` that album was deleted. `schedOffline` the frame of "Sofa" stopped reporting.
 * `schedNoAlbums` no album at all, the library holds images. `schedNoCalls` no request yet today.
 * `schedNoNumbers` the backend sent no request share. `schedOver` the share is nearly spent.
 * `schedNoneOffline` no schedule and no frame answers: the plain empty statement, no preview.
 * `schedSuggestOne` no schedule, one album ("Natur") and "Sofa" offline: the suggestion may be stored at once.
 */
import type { Rotation } from "../../api/contract";
import type { MockData } from "../fixtures";
import { times, window } from "../fixture-times";

const withRotations = (data: MockData, rotations: Rotation[]): MockData => ({ ...data, bootstrap: { ...data.bootstrap, rotations } });

export const schedNone = (_nowMs: number, base: () => MockData): MockData => withRotations(base(), []);

export const schedNoneNonAdmin = (nowMs: number, base: () => MockData): MockData => {
  const data = schedNone(nowMs, base);
  return { ...data, bootstrap: { ...data.bootstrap, is_admin: false } };
};

export const schedPaused = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withRotations(
    data,
    data.bootstrap.rotations.map((r) => ({ ...r, enabled: false })),
  );
};

/** One schedule on "Sofa" whose only window ended in the first half hour after midnight: the next change is tomorrow. */
export const schedNoMoreToday = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const rotation: Rotation = {
    id: "rot-early",
    target_type: "frame",
    target_id: "AA0000000001",
    album_id: data.bootstrap.albums[0]?.id ?? "",
    album_ids: data.bootstrap.albums[0] ? [data.bootstrap.albums[0].id] : [],
    source: "albums",
    mode: "rotate",
    replaces_place: false,
    interval_minutes: 30,
    ...times(window([0, 1, 2, 3, 4, 5, 6], "00:00", "00:30", data.bootstrap.albums[0]?.id ?? "")),
    order: "sequential",
    enabled: true,
  };
  return withRotations(data, [rotation]);
};

/** The album of the first schedule loses every image. */
export const schedAlbumEmpty = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const id = data.bootstrap.rotations[0]?.album_id;
  const albums = data.albums.map((a) => (a.id === id ? { ...a, cover_image_id: null, image_ids: [] } : a));
  return { ...data, albums, bootstrap: { ...data.bootstrap, albums } };
};

/** The album of the first schedule is gone. */
export const schedAlbumGone = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const id = data.bootstrap.rotations[0]?.album_id;
  const albums = data.albums.filter((a) => a.id !== id);
  return { ...data, albums, bootstrap: { ...data.bootstrap, albums } };
};

/** The frame "Sofa" reports itself offline since its last answer; the schedule that targets it stays. */
export const schedOffline = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const frames = data.bootstrap.frames.map((f) => (f.info.device_id === "AA0000000001" && f.status ? { ...f, status: { ...f.status, online: false } } : f));
  return { ...data, bootstrap: { ...data.bootstrap, frames } };
};

/** No schedule and every frame offline: there is no honest preview, the page keeps its plain empty statement. */
export const schedNoneOffline = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const frames = data.bootstrap.frames.map((f) => (f.status ? { ...f, status: { ...f.status, online: false } } : f));
  return { ...data, bootstrap: { ...data.bootstrap, frames, rotations: [] } };
};

/** One album, no schedule, "Sofa" offline: the empty page's suggestion has one album to fill, so "Vorschlag übernehmen" stores at once. */
export const schedSuggestOne = (nowMs: number, base: () => MockData): MockData => {
  const data = schedOffline(nowMs, base);
  const albums = data.albums.filter((a) => a.id === "album-natur");
  return { ...data, albums, bootstrap: { ...data.bootstrap, albums, rotations: [] } };
};

/** No album, no schedule: "Neue Diashow" has nothing to choose. The library keeps its images. */
export const schedNoAlbums = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return { ...data, albums: [], bootstrap: { ...data.bootstrap, albums: [], rotations: [] }, images: data.images.map((i) => ({ ...i, albums: [] })) };
};

/** The day has not made a request yet: every hour of the chart is zero. */
export const schedNoCalls = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const usage = { ...data.bootstrap.usage, used_today: 0, projected: 0, by_kind: { status: 0, confirm: 0, command: 0 }, hourly: Array.from({ length: 24 }, () => 0), by_device: {} };
  return { ...data, bootstrap: { ...data.bootstrap, usage } };
};

/** The integration sent no request share: the budget cannot be shown. */
export const schedNoNumbers = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return { ...data, bootstrap: { ...data.bootstrap, usage: { used_today: 0, share: 0, reserve: 0, projected: null } } };
};

/**
 * The day is on pace to pass the request share: a new schedule no longer fits while it still has a change to make today.
 * shortcut: a clock in the last quarter hour has none left, so the blocked state needs the lab to run earlier in the day, move to a fake clock when the lab has one.
 */
export const schedOver = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return { ...data, bootstrap: { ...data.bootstrap, usage: { ...data.bootstrap.usage, used_today: 4300, projected: 5600 } } };
};

/**
 * No schedule, every frame answers and they hang in mixed shapes: "Büro links" a Gen 1 31.5 in upright, "Flur" a Gen 1
 * 31.5 in on its side, "Sofa" a Gen 2 13.3 in upright, "Bett" a Gen 2 13.3 in on its side. The suggestion draws each
 * row in its frame's own shape and gives the landscape frames landscape pictures.
 */
export const schedSuggestMixed = (nowMs: number, base: () => MockData): MockData => {
  const data = schedNone(nowMs, base);
  const shapes: Record<string, { size_class: "31.5" | "13.3"; mounting: number }> = {
    AA0000000001: { size_class: "31.5", mounting: 0 },
    AA0000000002: { size_class: "31.5", mounting: 90 },
    AA0000000003: { size_class: "13.3", mounting: 0 },
    AA0000000004: { size_class: "13.3", mounting: 270 },
  };
  const frames = data.bootstrap.frames.map((f) => {
    const shape = shapes[f.info.device_id];
    const info = shape ? { ...f.info, ...shape, size_class_set: true, orientation: shape.mounting % 180 === 0 ? ("portrait" as const) : ("landscape" as const) } : f.info;
    return { ...f, info, status: f.status ? { ...f.status, online: true } : f.status };
  });
  return { ...data, bootstrap: { ...data.bootstrap, frames } };
};
