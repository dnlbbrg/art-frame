/**
 * Fixtures of the wall's empty and error states. Every name here is invented.
 */
import type { FrameEntry, Place } from "../../api/contract";
import type { MockData } from "../fixtures";

/** Frames exist, the household has no wall yet. */
export const wallNone = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return { ...data, bootstrap: { ...data.bootstrap, places: [] } };
};

/** No wall yet and no frame has shown a picture: the first `shown` frames keep their last image, the rest lose it. */
export const wallNoneUnshown = (nowMs: number, base: () => MockData, shown = 0): MockData => {
  const data = wallNone(nowMs, base);
  const frames: FrameEntry[] = data.bootstrap.frames.map((f, i) => (i < shown ? f : { ...f, current_url: null, current_title: null, current_image_id: null, avg_color: null }));
  return { ...data, bootstrap: { ...data.bootstrap, frames } };
};

/** The same, with one frame that kept its last image. */
export const wallNoneOneShown = (nowMs: number, base: () => MockData): MockData => wallNoneUnshown(nowMs, base, 1);

/** The same household seen by someone without admin rights. */
export const wallNoneNonAdmin = (nowMs: number, base: () => MockData): MockData => {
  const data = wallNone(nowMs, base);
  return { ...data, bootstrap: { ...data.bootstrap, is_admin: false } };
};

/** The account reports no frame and the viewer is no admin: no buttons. */
export const wallNoFramesNonAdmin = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const { sleep } = data.bootstrap;
  return {
    ...data,
    bootstrap: {
      ...data.bootstrap,
      is_admin: false,
      frames: [],
      places: [],
      rotations: [],
      deliveries: [],
      frame_sync: {},
      ...(sleep && { sleep: { ...sleep, frames: [] } }),
    },
  };
};

/** One wall without a frame on it. */
export const wallBare = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const places: Place[] = [{ id: "place-leer", name: "Wohnzimmer", background_id: "wand-sideboard", order: 0, placements: [] }];
  return { ...data, bootstrap: { ...data.bootstrap, places } };
};

/** The wall photo of the first wall is gone: its address answers 404. */
export const wallPhotoMissing = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  // shortcut: the lab serves nothing under this name, so the request fails; upgrade when the mock can fail an asset on demand
  const backgrounds = data.bootstrap.backgrounds.map((b, i) => (i === 0 ? { ...b, url: b.url.replace(/[^/]+$/, "verschwunden.jpg") } : b));
  return { ...data, bootstrap: { ...data.bootstrap, backgrounds } };
};

/** One wall, two frames: Sofa has no image yet, Flur is offline and keeps its last one. */
export const wallNoNewImage = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const [sofa, flur] = data.bootstrap.frames;
  if (!sofa || !flur) return data;
  const since = new Date(nowMs - 40 * 60_000).toISOString();
  const frames: FrameEntry[] = [
    {
      ...sofa,
      info: { ...sofa.info, name: "Sofa" },
      current_url: null,
      current_title: null,
      current_image_id: null,
      avg_color: null,
      next_change: null,
      status: sofa.status && { ...sofa.status, online: true, reported: null },
    },
    { ...flur, info: { ...flur.info, name: "Flur" }, status: flur.status && { ...flur.status, online: false, observed_at: since } },
  ];
  const places: Place[] = [
    {
      id: "place-flurwand",
      name: "Wohnzimmer",
      background_id: "wand-sideboard",
      order: 0,
      placements: [
        { device_id: sofa.info.device_id, x: 0.12, y: 0.25, width: 0.12, rotation: 0 },
        { device_id: flur.info.device_id, x: 0.74, y: 0.25, width: 0.12, rotation: 0 },
      ],
    },
  ];
  return { ...data, bootstrap: { ...data.bootstrap, frames, places } };
};

/** One wall, two frames: Sofa shows its image, Flur is offline and keeps its last one. */
export const wallFrameOffline = (nowMs: number, base: () => MockData): MockData => {
  const data = wallNoNewImage(nowMs, base);
  const [sofa] = base().bootstrap.frames;
  if (!sofa) return data;
  const frames = data.bootstrap.frames.map((f) => (f.info.name === "Sofa" ? { ...sofa, info: { ...sofa.info, name: "Sofa" } } : f));
  return { ...data, bootstrap: { ...data.bootstrap, frames } };
};
