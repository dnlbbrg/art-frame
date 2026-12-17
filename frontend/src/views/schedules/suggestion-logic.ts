import type { Album, FrameEntry, FrameInfo, ImageEntry, Rotation, SleepPlan } from "../../api/contract";
import { frameLook, geometryOf, type Orientation } from "../../data/frame-specs";
import type { RecipeV2 } from "../../editor/recipe";
import { coverCrop } from "../library/logic";
import { blankRotation, DAY_MIN, minIntervalMinutes, parseClock, plannedChanges, validationProblem, WEEK } from "./logic";

/** The suggestion of the empty schedules page: a new image every 3 hours, quiet from 22:00 to 7:00. */
export const SUGGEST_EVERY = 180;
export const QUIET_FROM = "22:00";
export const QUIET_TO = "07:00";

export interface SuggestedSlot {
  /** Minutes after midnight. */
  at: number;
  image: ImageEntry;
}

export interface SuggestedLane {
  deviceId: string;
  /** How the frame hangs, and width over height of the picture it shows that way (its window). */
  orientation: Orientation;
  aspect: number;
  /** What the frame shows now (the store's own current image), null when it reported none. */
  now: { url: string; avgColor: string; title: string | null } | null;
  slots: SuggestedSlot[];
}

export interface Suggestion {
  lanes: SuggestedLane[];
  /** Device ids of frames that are offline: not in the preview and not in the commit. */
  offline: string[];
}

const quietSpans = () => [
  { start: 0, end: parseClock(QUIET_TO) },
  { start: parseClock(QUIET_FROM), end: DAY_MIN },
];

/** The minutes of a day at which the suggested rhythm changes the image: 7:00, 10:00, 13:00, 16:00, 19:00. */
export function suggestedSlotMinutes(): number[] {
  return plannedChanges({ ...blankRotation("preview"), interval_minutes: SUGGEST_EVERY, id: "preview" }, 0, quietSpans()).map((c) => c.at);
}

/** The schedule a frame gets: whole day, so the sleep plan alone decides where the quiet time is. */
export function suggestedRotation(albumId: string, deviceId: string): Omit<Rotation, "id"> {
  return { ...blankRotation(albumId, { type: "frame", id: deviceId }), interval_minutes: SUGGEST_EVERY };
}

export function suggestedPlan(): Omit<SleepPlan, "id"> {
  return { name: null, origin_rotation_id: null, target_type: "home", target_id: null, windows: [{ days: [...WEEK], start: QUIET_FROM, end: QUIET_TO }], enabled: true };
}

/** How a frame hangs and the width over height of what it shows: the window of its size, as the Rahmen and Wand views draw it. */
export function frameShape(info: FrameInfo): { orientation: Orientation; aspect: number } {
  const look = frameLook(info);
  const g = geometryOf(look);
  return { orientation: look.orientation, aspect: g.windowW / g.windowH };
}

/** The tile every picture thumb of the app is: 3 : 4. */
const BASE_ASPECT = 3 / 4;

/**
 * Width and height of a tile of `aspect` as factors of the 3 : 4 thumb (width 1, height 4 / 3 of the thumb size):
 * the same area, so a landscape row weighs as much as a portrait one and five tiles still fit between their hours.
 */
export function tileScale(aspect: number): { w: number; h: number } {
  return { w: Math.sqrt(aspect / BASE_ASPECT), h: Math.sqrt(BASE_ASPECT / aspect) };
}

/** A picture hangs the frame's way when its long side lies the same way; square and unknown sizes fit both. */
export function fitsOrientation(width: number, height: number, orientation: Orientation): boolean {
  if (!(width > 0) || !(height > 0) || width === height) return true;
  return width > height === (orientation === "landscape");
}

/**
 * The pictures a shuffle on a frame draws from: those that hang its way, once there are two (one alone would repeat on
 * every change), otherwise all. Mirrors `preferred_pool` in scheduler_windows.py; both read tests/fixtures/orientation_pick_vectors.json.
 */
export function preferredPool<T extends { width: number; height: number }>(images: readonly T[], orientation: Orientation): T[] {
  const fitting = images.filter((i) => fitsOrientation(i.width, i.height, orientation));
  return fitting.length >= 2 ? fitting : [...images];
}

/** What a tile passes to `cropBox`: the box ratio, the centre and zoom of the cover crop, or the whole picture. */
export interface TileCrop {
  aspect: number;
  focal: [number, number];
  zoom: number;
  fit: "cover" | "contain";
}

const plainGeometry = (g: RecipeV2["geometry"]): boolean => g.rot90 % 4 === 0 && !g.flip_h && !g.flip_v && !g.straighten && !g.perspective.v && !g.perspective.h;

/**
 * The part of a picture a frame shows, for a tile of the frame's own shape. The send path (imaging.py) uploads 3 : 4
 * or 4 : 3 by orientation: with a saved Bildstudio crop for that ratio it is that crop, else the cover crop around
 * the picture's focal point (the recipe's own when it has one). The frame's window then shows the middle of it.
 * shortcut: a recipe that turns, flips, straightens or tilts the picture falls back to its focal point, an Einpassen
 * recipe shows the whole picture and no mat is drawn; render the recipe in the tile once the preview needs that detail.
 */
export function tileCrop(image: Pick<ImageEntry, "width" | "height" | "focal">, lane: Pick<SuggestedLane, "orientation" | "aspect">, recipe: RecipeV2 | null = null): TileCrop {
  const a = lane.aspect;
  const W = image.width;
  const H = image.height;
  if (!(W > 0) || !(H > 0)) return { aspect: a, focal: [0.5, 0.5], zoom: 1, fit: "cover" };
  if (recipe?.finish.fit === "contain") return { aspect: a, focal: [0.5, 0.5], zoom: 1, fit: "contain" };
  const upload = lane.orientation === "portrait" ? 3 / 4 : 4 / 3;
  const own = recipe && plainGeometry(recipe.geometry) ? recipe : null;
  const saved = own?.crops?.[lane.orientation === "portrait" ? "3:4" : "4:3"];
  // the uploaded part as a rect of the picture (fractions of width and height)
  const rect = saved
    ? { x: saved.cx - saved.size / 2, y: saved.cy - (saved.size * W) / upload / H / 2, w: saved.size, h: (saved.size * W) / upload / H }
    : coverCrop(W, H, upload, own?.focal_o ?? image.focal);
  // the window's middle of it, in pixels, then as a zoom over the cover crop of the tile's ratio
  const px = { w: rect.w * W, h: rect.h * H };
  const shown = a > px.w / px.h ? px.w : px.h * a;
  const fill = W / H > a ? (a * H) / W : 1;
  return { aspect: a, focal: [rect.x + rect.w / 2, rect.y + rect.h / 2], zoom: Math.max(1, fill / (shown / W)), fit: "cover" };
}

/**
 * Real data only: the frames that answer, their current pictures, and library images they do not show right now.
 * Null when there is nothing honest to preview (no online frame, no library image).
 */
export function buildSuggestion(frames: FrameEntry[], images: ImageEntry[]): Suggestion | null {
  const online = frames.filter((f) => f.status?.online !== false);
  const offline = frames.filter((f) => f.status?.online === false).map((f) => f.info.device_id);
  if (online.length === 0 || images.length === 0) return null;
  const minutes = suggestedSlotMinutes();
  const lanes = online.map((f, lane) => {
    const shape = frameShape(f.info);
    const pool = images.filter((i) => i.id !== f.current_image_id);
    // the rule the scheduler shuffles by: a landscape frame gets landscape pictures when the library has them
    const from = preferredPool(pool.length > 0 ? pool : images, shape.orientation);
    return {
      deviceId: f.info.device_id,
      ...shape,
      now: f.current_url ? { url: f.current_url, avgColor: f.avg_color ?? "", title: f.current_title } : null,
      slots: minutes.map((at, j) => ({ at, image: from[(lane * minutes.length + j) % from.length]! })),
    };
  });
  return { lanes, offline };
}

/** The owner picked the whole library in the album menu (an album id never equals this). */
export const PICK_ALL = "all";

/**
 * The album the suggestion fills its frames from. The owner's pick stays, a small album included, and `PICK_ALL` means
 * the whole library. Without a pick it is the largest album, but only when it fills the day's slots without repeating
 * a picture on one frame; otherwise null: the whole library (adopting then makes one album from it first).
 */
export function suggestionAlbum(albums: Album[], picked: string): Album | null {
  if (picked === PICK_ALL) return null;
  const filled = albums.filter((a) => a.image_ids.length > 0);
  const own = filled.find((a) => a.id === picked);
  if (own) return own;
  const best = filled.reduce<Album | null>((top, a) => (top && top.image_ids.length >= a.image_ids.length ? top : a), null);
  return best && best.image_ids.length >= suggestedSlotMinutes().length ? best : null;
}

/** The suggestion can be stored as it is: the day's share is not spent and every frame may run the rhythm. */
export function canAdopt(s: Suggestion, budgetSpent: boolean): boolean {
  if (budgetSpent) return false;
  const floor = minIntervalMinutes(s.lanes.length);
  return s.lanes.every((l) => validationProblem(suggestedRotation("album", l.deviceId), floor) === null);
}
