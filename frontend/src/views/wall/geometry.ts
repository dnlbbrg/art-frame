/**
 * Wall geometry (pure). Placements are fractions of the wall photo: `x` and `width` of its width,
 * `y` of its height. The photo is always drawn 3 : 2, so a frame's height in photo fractions follows
 * from its width, its own outer shape (millimetres as it hangs, see data/frame-specs) and the photo aspect.
 *
 * One scale for the whole wall: how many millimetres one photo width shows. A shipped
 * photo knows it (its manifest `width_mm`, from furniture of standard size), an own photo stores it with the
 * place (`wall_width_mm`), and the user may correct either. It never follows from the frames. A place on an own
 * photo saved before it existed takes it from its first placement. Every frame is drawn at its real outer width
 * on that scale.
 */
import { PLAIN_BACKGROUND, type BackgroundBox, type BackgroundEntry, type BackgroundMeasure, type Place, type Placement } from "../../api/contract";

export const PHOTO_ASPECT = 3 / 2;

/** Outer width and height of a frame in millimetres, as it hangs. */
export interface Shape {
  w: number;
  h: number;
}

/** The factory frame (Gen 2, 13.3 in) upright: the shape of a default slot. */
export const DEFAULT_SHAPE: Shape = { w: 267, h: 335 };

export const MIN_WIDTH = 0.04;
export const MAX_WIDTH = 0.5;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Orientation = "portrait" | "landscape";

/**
 * A frame mounted at 90 or 270 degrees is landscape. The frame's own orientation setting is the
 * only source: a placement positions the frame on the
 * wall and draws it in that orientation, its legacy `rotation` field is ignored.
 */
export function orientationOf(mounting: number): Orientation {
  return ((mounting % 180) + 180) % 180 === 0 ? "portrait" : "landscape";
}

/** The mounting after turning a frame clockwise by 90 degrees. */
export function nextMounting(mounting: number): number {
  return (((mounting + 90) % 360) + 360) % 360;
}

/** Height over width of the frame as drawn, in pixels. */
export function aspectRatio(shape: Shape): number {
  return shape.h / shape.w;
}

/** Height of a frame of `width` (photo fraction) in photo-height fractions. */
export function heightFor(width: number, shape: Shape): number {
  return width * PHOTO_ASPECT * aspectRatio(shape);
}

export function rectOf(p: Placement, shape: Shape): Rect {
  return { x: p.x, y: p.y, w: p.width, h: heightFor(p.width, shape) };
}

const round = (n: number): number => Math.round(n * 10_000) / 10_000;

/**
 * Keep the whole frame on the photo. The design allows a frame to hang partly off the photo, but the
 * backend clamps `x` to the photo and would move it back after saving, so the editor never offers more
 * than it can keep. The width stays as given (at most the photo): it is the frame's real width on the
 * wall's scale, so a 7.1 in next to a 31.5 in may be narrower than MIN_WIDTH. MIN_WIDTH and MAX_WIDTH
 * only bound what a hand resizes (wall-stage) and how far rescaleWall moves the scale.
 */
export function clampPlacement(p: Placement, shape: Shape): Placement {
  const width = Math.min(1, Math.max(0, p.width));
  const h = heightFor(width, shape);
  const x = Math.min(1 - width, Math.max(0, p.x));
  const y = Math.min(Math.max(0, 1 - h), Math.max(0, p.y));
  return { ...p, x: round(x), y: round(y), width: round(width) };
}

/**
 * Reshape a placement for a frame whose mounting changes (it was turned on the wall or in its
 * settings). The frame turns around its centre and keeps its scale, so its long side stays as long
 * as it was and it does not jump in size when it flips between portrait and landscape. When it would
 * now leave the free areas (`areas`, none means the whole photo) or come near one of `others` (the
 * other frames' boxes) it moves to the nearest free spot.
 */
export function turnPlacement(p: Placement, before: Shape, after: Shape, others: readonly Rect[] = [], areas: readonly Rect[] = []): Placement {
  const was = rectOf(p, before);
  const turned: Placement = { ...p, rotation: 0, width: (p.width * after.w) / before.w };
  const now = rectOf(turned, after);
  turned.x = was.x + was.w / 2 - now.w / 2;
  turned.y = was.y + was.h / 2 - now.h / 2;
  const kept = clampPlacement(turned, after);
  const spot = freeSpot(rectOf(kept, after), others, areas);
  return { ...kept, x: round(spot.x), y: round(spot.y) };
}

export function nudge(p: Placement, shape: Shape, dx: number, dy: number): Placement {
  return clampPlacement({ ...p, x: p.x + dx, y: p.y + dy }, shape);
}

/** Millimetres per photo width, fixed by the first placement whose shape is known; null on an empty wall. */
export function wallMm(placements: readonly Placement[], shapeOf: (id: string) => Shape | undefined): number | null {
  for (const p of placements) {
    const shape = shapeOf(p.device_id);
    if (shape && p.width > 0) return shape.w / p.width;
  }
  return null;
}

/**
 * The wall's one scale in millimetres per photo width: a shipped photo's width unless the user set one, else the
 * stored one; the plain wall without one is OWN_PHOTO_MM wide, null for an own photo that has none yet. Never taken
 * from the frames. Same rule as Places.wall_mm.
 */
export function wallScale(place: (Pick<Place, "wall_width_mm" | "wall_width_set"> & { background_id?: string }) | undefined, background: Pick<BackgroundEntry, "width_mm"> | undefined): number | null {
  const shipped = background?.width_mm ?? null;
  if (shipped !== null && !place?.wall_width_set) return shipped;
  return place?.wall_width_mm || shipped || (place?.background_id === PLAIN_BACKGROUND ? OWN_PHOTO_MM : null);
}

/**
 * The width assumed for an own photo nobody gave one yet (places.OWN_PHOTO_MM).
 * shortcut: an own photo has no known width until the user sets one; upgrade when an upload can carry its width
 */
export const OWN_PHOTO_MM = 3000;

/**
 * Room an automatically placed frame keeps from every other frame, in photo widths (and as many millimetres across in
 * height).
 */
const GAP = 0.02;
/** What rounding to four places may take off a gap or push over an area's edge. */
const SLACK = 2e-4;
const EPS = 1e-9;
/** An own photo has no free areas: all of it is free. */
const WHOLE_PHOTO: readonly Rect[] = [{ x: 0, y: 0, w: 1, h: 1 }];
const freeWall = (areas: readonly Rect[]): readonly Rect[] => (areas.length ? areas : WHOLE_PHOTO);

/** Whether two frames keep the gap between them, side by side or one above the other. */
function clear(a: Rect, b: Rect): boolean {
  const gapY = GAP * PHOTO_ASPECT;
  return a.x + a.w + GAP <= b.x + SLACK || b.x + b.w + GAP <= a.x + SLACK || a.y + a.h + gapY <= b.y + SLACK || b.y + b.h + gapY <= a.y + SLACK;
}

function inside(box: Rect, area: Rect): boolean {
  return box.x >= area.x - SLACK && box.y >= area.y - SLACK && box.x + box.w <= area.x + area.w + SLACK && box.y + box.h <= area.y + area.h + SLACK;
}

/**
 * Whether a frame hangs fully inside one free area of the photo (`areas`, the background's `free_areas`; none means
 * the whole photo) and clear of every frame in `placed`. Same rule as places._fits.
 */
export function fitsWall(box: Rect, areas: readonly Rect[], placed: readonly Rect[]): boolean {
  return freeWall(areas).some((a) => inside(box, a)) && placed.every((o) => clear(box, o));
}

const onPhoto = (v: number, size: number): number => Math.min(Math.max(0, 1 - size), Math.max(0, v));
const between = (v: number, low: number, high: number): number => Math.min(Math.max(low, high), Math.max(low, v));
/** An area rounded to millionths, so float noise never decides between two spots. */
const quantum = (v: number): number => Math.floor(v * 1_000_000 + 0.5) / 1_000_000;

/** Area two boxes share. */
function shared(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Area of the box that lies on free wall (areas may overlap, each part counts once). */
function covered(box: Rect, areas: readonly Rect[]): number {
  const clips = areas
    .map((a) => [Math.max(box.x, a.x), Math.max(box.y, a.y), Math.min(box.x + box.w, a.x + a.w), Math.min(box.y + box.h, a.y + a.h)] as const)
    .filter((c) => c[2] > c[0] && c[3] > c[1]);
  const xs = [...new Set(clips.flatMap((c) => [c[0], c[2]]))].sort((a, b) => a - b);
  const ys = [...new Set(clips.flatMap((c) => [c[1], c[3]]))].sort((a, b) => a - b);
  let total = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const cx = (xs[i]! + xs[i + 1]!) / 2;
      const cy = (ys[j]! + ys[j + 1]!) / 2;
      if (clips.some((c) => c[0] <= cx && cx <= c[2] && c[1] <= cy && cy <= c[3])) total += (xs[i + 1]! - xs[i]!) * (ys[j + 1]! - ys[j]!);
    }
  }
  return total;
}

/** Lexicographic comparison of two keys of equal length. */
function before(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! < b[i]!;
  return false;
}

/**
 * The nearest spot fully inside one free area (`areas`, none means the whole photo) and clear of every placed frame,
 * and whether one exists. The frame wants its own spot (kept on the photo). The nearest spot in an area has each side
 * where the frame wants it, on the area's edge or a gap away from a placed frame's edge, so only those spots are
 * tried. Ties go to the higher, then the further left spot. Without any such spot the frame takes
 * the spot that stays the gap clear of every other frame (frames never overlap), then covers the least wall
 * outside the free areas, then the nearest; only when no spot on the photo stays clear the least overlap with
 * other frames. Same rule as places._free_spot.
 */
export function freeSpot(box: Rect, placed: readonly Rect[], areas: readonly Rect[] = []): Rect & { fits: boolean } {
  const free = freeWall(areas);
  const { w, h } = box;
  const x0 = onPhoto(box.x, w);
  const y0 = onPhoto(box.y, h);
  if (fitsWall({ x: x0, y: y0, w, h }, free, placed)) return { x: x0, y: y0, w, h, fits: true };
  const gapY = GAP * PHOTO_ASPECT;
  const beside = placed.flatMap((o) => [o.x - w - GAP, o.x + o.w + GAP]);
  const above = placed.flatMap((o) => [o.y - h - gapY, o.y + o.h + gapY]);
  const dist = (left: number, top: number): number => {
    const dx = left - x0;
    const dy = (top - y0) / PHOTO_ASPECT;
    return Math.sqrt(dx * dx + dy * dy);
  };
  let best: { key: number[]; spot: Rect } | null = null;
  for (const a of free) {
    if (w > a.w + EPS || h > a.h + EPS) continue;
    const right = a.x + a.w - w;
    const bottom = a.y + a.h - h;
    const xs = [between(x0, a.x, right), a.x, right, ...beside];
    const ys = [between(y0, a.y, bottom), a.y, bottom, ...above];
    for (const top of ys) {
      for (const left of xs) {
        const spot = { x: left, y: top, w, h };
        if (!fitsWall(spot, [a], placed)) continue;
        const key = [dist(left, top), top, left];
        if (!best || before(key, best.key)) best = { key, spot };
      }
    }
  }
  if (best) return { ...best.spot, fits: true };
  const xs = [x0, 0, 1 - w, ...free.flatMap((a) => [a.x, a.x + a.w - w]), ...beside];
  const ys = [y0, 0, 1 - h, ...free.flatMap((a) => [a.y, a.y + a.h - h]), ...above];
  let worst: { key: number[]; spot: Rect } | null = null;
  for (const top of ys) {
    for (const left of xs) {
      if (left < -EPS || top < -EPS || left + w > 1 + EPS || top + h > 1 + EPS) continue;
      const spot = { x: left, y: top, w, h };
      const offWall = quantum(w * h - covered(spot, free));
      const onFrames = quantum(placed.reduce((sum, o) => sum + shared(spot, o), 0));
      const apart = placed.every((o) => clear(spot, o)) ? 0 : 1;
      const key = [apart, onFrames, offWall, dist(left, top), top, left];
      if (!worst || before(key, worst.key)) worst = { key, spot };
    }
  }
  return { ...(worst?.spot ?? { x: x0, y: y0, w, h }), fits: false };
}

const holds = (area: Rect, w: number, h: number): boolean => w <= area.w + EPS && h <= area.h + EPS;

/**
 * The order frames of these sizes choose their spots in: the one with the least room first. A frame's room is how far
 * it can move inside the free areas that hold it (the area of the spots its top left corner can take, summed over
 * those areas). A frame no area holds goes last, so it never takes a spot another frame needs. Ties go to the wider,
 * then the taller frame, then the list order. Same rule as places._order.
 */
export function placeOrder(sizes: readonly { w: number; h: number }[], areas: readonly Rect[] = []): number[] {
  const free = freeWall(areas);
  const keys = sizes.map(({ w, h }) => {
    const holding = free.filter((a) => holds(a, w, h));
    const room = quantum(holding.reduce((sum, a) => sum + (a.w - w) * (a.h - h), 0));
    return [holding.length ? 0 : 1, room, -w, -h];
  });
  return sizes.map((_, i) => i).sort((a, b) => (before(keys[a]!, keys[b]!) ? -1 : before(keys[b]!, keys[a]!) ? 1 : 0));
}

/**
 * Keep the fixed boxes and fit the movable ones to free wall (`areas`, none means the whole photo); frames are never
 * shrunk. First every movable frame whose spot (kept on the photo) already lies on free wall clear of the fixed frames
 * and of every other frame's spot stays there, and the rest move to their nearest free spot in placeOrder. When that
 * leaves a frame off free wall, all movable frames move in placeOrder instead, and the pass that leaves fewer frames
 * off free wall wins (the first on a tie). Each box says whether it found free wall (a fixed box always does). Same
 * rule as places._settle.
 * shortcut: two passes in one order; a wall where the frames only fit in another order leaves a frame off free wall,
 * upgrade to a search over orders when such a wall shows up.
 * shortcut: frames without free wall pick their spots one by one, so on a photo almost full of them (four 31.5 in on
 * the 2 m dining room) two can overlap although a tight grid would keep them apart; upgrade to a packing search when
 * a real wall needs it
 */
export function settle(boxes: readonly Rect[], movable: readonly boolean[], areas: readonly Rect[] = []): (Rect & { fits: boolean })[] {
  const misses = (list: { fits: boolean }[]): number => list.filter((b) => !b.fits).length;
  const first = settlePass(boxes, movable, areas, true);
  if (!misses(first)) return first;
  const second = settlePass(boxes, movable, areas, false);
  return misses(second) < misses(first) ? second : first;
}

function settlePass(boxes: readonly Rect[], movable: readonly boolean[], areas: readonly Rect[], keep: boolean): (Rect & { fits: boolean })[] {
  const placed: Rect[] = boxes.filter((_, i) => !movable[i]);
  const out = boxes.map((b) => ({ ...b, fits: true }));
  let moving = boxes.map((_, i) => i).filter((i) => movable[i]);
  if (keep) {
    const here = new Map(moving.map((i) => [i, { ...boxes[i]!, x: onPhoto(boxes[i]!.x, boxes[i]!.w), y: onPhoto(boxes[i]!.y, boxes[i]!.h) }]));
    const kept = moving.filter((i) => fitsWall(here.get(i)!, areas, [...placed, ...moving.filter((j) => j !== i).map((j) => here.get(j)!)]));
    for (const i of kept) out[i] = { ...here.get(i)!, fits: true };
    placed.push(...kept.map((i) => here.get(i)!));
    moving = moving.filter((i) => !kept.includes(i));
  }
  for (const k of placeOrder(
    moving.map((i) => boxes[i]!),
    areas,
  )) {
    const i = moving[k]!;
    out[i] = freeSpot(boxes[i]!, placed, areas);
    placed.push(out[i]!);
  }
  return out;
}

/**
 * Every known frame at its real outer width on the wall's one scale (`wallWidthMm`, else the first placement's).
 * A frame whose width is not its real one (its size, frame or orientation changed), or every known frame with
 * `rescaled` (the wall's scale changed), keeps its centre where that spot lies inside a free area (`areas`, none means
 * the whole photo) and clear of the frames that stay, else moves to the nearest such spot, in placeOrder. A frame of
 * unknown shape stays as it is. Same rule as places._at_wall_scale.
 */
export function atWallScale(placements: readonly Placement[], shapeOf: (id: string) => Shape | undefined, wallWidthMm?: number | null, rescaled = false, areas: readonly Rect[] = []): Placement[] {
  const mm = wallWidthMm || wallMm(placements, shapeOf);
  if (!mm) return [...placements];
  const movable: boolean[] = [];
  const boxes = placements.map((p) => {
    const shape = shapeOf(p.device_id);
    const was = rectOf(p, shape ?? DEFAULT_SHAPE);
    const width = shape ? shape.w / mm : p.width;
    const move = !!shape && (rescaled || Math.abs(width - p.width) > 1e-4);
    movable.push(move);
    if (!move) return was;
    const h = heightFor(width, shape!);
    return { x: was.x + was.w / 2 - width / 2, y: was.y + was.h / 2 - h / 2, w: width, h };
  });
  const settled = settle(boxes, movable, areas);
  return placements.map((p, i) => (movable[i] ? { ...p, x: round(settled[i]!.x), y: round(settled[i]!.y), width: round(settled[i]!.w) } : p));
}

/** A placement drawn at its real outer width on the wall's scale, turned around its centre. */
export function atScale(p: Placement, shape: Shape, mm: number): Placement {
  const was = rectOf(p, shape);
  const width = shape.w / mm;
  const h = heightFor(width, shape);
  return clampPlacement({ ...p, width, x: was.x + was.w / 2 - width / 2, y: was.y + was.h / 2 - h / 2 }, shape);
}

/**
 * The wall after `changed` was placed or resized: its width sets the scale and every other frame is
 * redrawn at its real width on it, so a 31.5 in frame stays more than twice as wide as a 13.3 in one.
 */
export function rescaleWall(placements: readonly Placement[], changed: Placement, shapeOf: (id: string) => Shape | undefined): Placement[] {
  const shape = shapeOf(changed.device_id);
  const list = placements.some((p) => p.device_id === changed.device_id) ? placements.map((p) => (p.device_id === changed.device_id ? changed : p)) : [...placements, changed];
  if (!shape) return list;
  // keep the widest frame within MAX_WIDTH and the narrowest within MIN_WIDTH. A wall whose scale is already
  // outside that band (a 7.1 in next to a 31.5 in on default slots) keeps it: a resize may not push it further
  // out, but the whole wall never jumps on the first touch.
  const widths = list.map((p) => shapeOf(p.device_id)?.w).filter((w): w is number => w !== undefined);
  const now = wallMm(placements, shapeOf);
  const fewest = Math.max(...widths) / MAX_WIDTH;
  const most = Math.min(...widths) / MIN_WIDTH;
  const mm = Math.min(now ? Math.max(most, now) : most, Math.max(now ? Math.min(fewest, now) : fewest, shape.w / changed.width));
  return list.map((p) => {
    const own = shapeOf(p.device_id);
    if (p.device_id === changed.device_id && Math.abs(shape.w / mm - changed.width) < 1e-6) return p;
    return own ? atScale(p, own, mm) : p;
  });
}

export type Slot = { x: number; y: number; width: number };

/** Something that stands on or in front of a wall photo, as fractions of the photo. */
export interface WallObject extends Rect {
  name: string;
  /** A plant, a vase, a shelf of figures: a label's text gets lost on it, so no label lies there. */
  busy: boolean;
}

/**
 * What stands on or in front of each shipped wall photo. No frame may hang on any of it; a label may
 * lie on furniture (a slip on a cabinet front still reads) but never on a busy object.
 * shortcut: boxes marked by eye on the shipped photos (a slope as steps that stay above its line); mark
 * them again when a photo changes, or move them into the manifest when the backend places frames by them
 */
export const WALL_OBJECTS: Readonly<Record<string, readonly WallObject[]>> = {
  "wand-akustik": [
    { name: "cabinet", busy: false, x: 0, y: 0, w: 0.14, h: 1 },
    { name: "ceiling", busy: false, x: 0, y: 0, w: 1, h: 0.015 },
    { name: "left planter", busy: false, x: 0.255, y: 0.07, w: 0.045, h: 0.19 },
    { name: "top planter", busy: false, x: 0.355, y: 0.07, w: 0.04, h: 0.13 },
    { name: "hanging plant", busy: true, x: 0.31, y: 0.24, w: 0.065, h: 0.19 },
    { name: "figure shelves", busy: true, x: 0.52, y: 0.13, w: 0.215, h: 0.28 },
    { name: "potted plant", busy: true, x: 0.18, y: 0.62, w: 0.08, h: 0.12 },
    { name: "record bench", busy: false, x: 0.06, y: 0.71, w: 0.735, h: 0.29 },
    { name: "window", busy: false, x: 0.81, y: 0, w: 0.19, h: 1 },
  ],
  "wand-sideboard": [
    { name: "corner", busy: false, x: 0, y: 0, w: 0.035, h: 1 },
    { name: "mirror", busy: false, x: 0.378, y: 0.107, w: 0.269, h: 0.425 },
    { name: "vase", busy: true, x: 0.277, y: 0.552, w: 0.104, h: 0.173 },
    { name: "sideboard", busy: false, x: 0.189, y: 0.711, w: 0.616, h: 0.21 },
    { name: "door", busy: false, x: 0.882, y: 0.06, w: 0.118, h: 0.94 },
    { name: "floor", busy: false, x: 0, y: 0.9, w: 1, h: 0.1 },
  ],
  "wand-regal": [
    { name: "kitchen opening", busy: false, x: 0.2, y: 0, w: 0.38, h: 0.5 },
    { name: "lava lamp", busy: true, x: 0.545, y: 0.16, w: 0.07, h: 0.34 },
    { name: "shelf", busy: false, x: 0.225, y: 0.5, w: 0.477, h: 0.5 },
    { name: "vase and candles", busy: true, x: 0.295, y: 0.64, w: 0.16, h: 0.21 },
  ],
  "wand-dachschraege": [
    { name: "window", busy: false, x: 0, y: 0.03, w: 0.21, h: 0.9 },
    ...[0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95].map((x) => ({
      name: "ceiling slope",
      busy: false,
      x,
      y: 0,
      w: 0.05,
      h: Math.min(0.47, (x - 0.34) * 0.94),
    })),
    { name: "wall shelf", busy: false, x: 0.25, y: 0.485, w: 0.485, h: 0.025 },
    // shortcut: the shipped slot at (0.44, 0.555) puts its label on the leaves' right edge from 1024 up,
    // so the leaves count as calm here; mark them busy once that slot moves right in the manifest
    { name: "plant leaves", busy: false, x: 0.255, y: 0.575, w: 0.16, h: 0.135 },
    { name: "plant pot", busy: false, x: 0.305, y: 0.7, w: 0.06, h: 0.085 },
    { name: "books", busy: false, x: 0.605, y: 0.73, w: 0.1, h: 0.06 },
    { name: "sideboard", busy: false, x: 0.22, y: 0.76, w: 0.57, h: 0.2 },
    { name: "speaker", busy: false, x: 0.82, y: 0.59, w: 0.075, h: 0.37 },
    { name: "floor", busy: false, x: 0, y: 0.93, w: 1, h: 0.07 },
  ],
};

/** The box a slot or placement may take: its portrait box, which holds the landscape one too. */
function slotBox(s: Slot): Rect {
  return { x: s.x, y: s.y, w: s.width, h: heightFor(s.width, DEFAULT_SHAPE) };
}

/** Space kept between two frames, in photo fractions, so neighbours never touch. */
const SLOT_GAP = 0.01;
/**
 * The slip a frame's label takes under it, in photo fractions: the widest slip with its state line
 * (220 by 44 px plus the 8 px gap on the 1004 by 669 px desktop photo), centred under the frame.
 */
const LABEL_ROOM = { w: 0.22, h: 0.08 };
/** A slip with the name only, about 80 px on the desktop photo. */
const NAME_SLIP = 0.08;

function meets(a: Rect, b: Rect, gap = SLOT_GAP): boolean {
  return a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
}

/** The room a frame's label takes below the frame's box, `w` wide. */
const labelRoom = (r: Rect, w = LABEL_ROOM.w): Rect => ({ x: r.x + r.w / 2 - w / 2, y: r.y + r.h, w, h: LABEL_ROOM.h });

/**
 * Where the next frame goes on a wall. First the first default slot whose box no frame touches. When
 * every slot is taken, the first spot (at the slots' size, else at under half of it) where the frame
 * and its label slip below it keep clear of every frame and its label slip, the frame keeps off every
 * object on the photo and the label off every busy one, and both stay on the photo. Spots on the rows
 * the slots already use come first, so the new frame lines up with the others; a wall without slots
 * starts on its middle row from the centre outwards. Frames already placed are never moved.
 * shortcut: an own photo knows no objects, so there the spot may cover furniture; upgrade when an
 * upload can mark free wall
 */
export function freeSlot(slots: Slot[], taken: Placement[], objects: readonly WallObject[] = []): Slot {
  const boxes = taken.map((p) => slotBox(p));
  const rooms = boxes.map((b) => labelRoom(b));
  const round4 = (s: Slot): Slot => ({ x: round(s.x), y: round(s.y), width: round(s.width) });
  const whole = slots.find((s) => !boxes.some((b) => meets(slotBox(s), b)));
  if (whole) return round4(whole);
  // a crowded wall leaves a new frame less room: first a whole label slip at the slots' size, then a
  // name-only slip (the label pass drops the state line where slips would meet), then both at a smaller size
  const free = (s: Slot, slip: number): boolean => {
    const box = slotBox(s);
    const room = labelRoom(box, Math.max(slip, box.w));
    return (
      box.x >= SLOT_GAP &&
      box.y >= SLOT_GAP &&
      box.x + box.w <= 1 - SLOT_GAP &&
      room.x >= 0 &&
      room.x + room.w <= 1 &&
      room.y + room.h <= 1 &&
      !objects.some((o) => meets(box, o) || (o.busy && meets(room, o, 0))) &&
      ![...boxes, ...rooms].some((b) => meets(box, b) || meets(room, b))
    );
  };
  const base = slots.length ? Math.min(...slots.map((s) => s.width)) : 0.08;
  const grid = Array.from({ length: 99 }, (_, i) => (i + 1) / 100);
  for (const width of [base, base * 0.6]) {
    // a wall without slots (the plain wall, an own photo) fills from its middle outwards, like _loose_block
    const rows = slots.length ? [...new Set(slots.map((s) => s.y))].sort((a, b) => a - b) : [0.5 - slotBox({ x: 0, y: 0, width }).h / 2];
    const xs = Array.from({ length: Math.floor((1 - width) / 0.005) + 1 }, (_, i) => i * 0.005);
    if (!slots.length) xs.sort((a, b) => Math.abs(a + width / 2 - 0.5) - Math.abs(b + width / 2 - 0.5));
    for (const slip of [LABEL_ROOM.w, NAME_SLIP]) {
      for (const y of [...rows, ...grid]) {
        for (const x of xs) {
          if (free({ x, y, width }, slip)) return round4({ x, y, width });
        }
      }
    }
  }
  const step = taken.length % 6;
  return { x: 0.4 + step * 0.03, y: 0.3 + step * 0.03, width: 0.12 };
}

/**
 * The window onto the photo for small and portrait screens: the frames'
 * bounding box plus 18 % margin on every side, never narrower than half the photo, with the
 * viewport's aspect. Returns fractions of the photo; the whole fitted photo when nothing hangs.
 */
export function cropWindow(boxes: Rect[], viewportAspect: number, options: { margin?: number; minWidth?: number } = {}): Rect {
  const margin = options.margin ?? 0.18;
  const minWidth = options.minWidth ?? 0.5;
  // widest window that still fits the photo at this viewport aspect
  const fit = Math.min(1, viewportAspect / PHOTO_ASPECT);
  const heightOf = (w: number): number => (w * PHOTO_ASPECT) / viewportAspect;
  if (boxes.length === 0) return { x: (1 - fit) / 2, y: (1 - heightOf(fit)) / 2, w: fit, h: heightOf(fit) };
  // Frames further apart than the window is wide: a window centred between them shows none of them whole, so it
  // takes the largest group that fits side by side (the leftmost on a tie) and crops to that.
  const span = Math.max(...boxes.map((b) => b.x + b.w)) - Math.min(...boxes.map((b) => b.x));
  if (span > fit) {
    const groups = boxes.map((a) => boxes.filter((b) => b.x >= a.x && b.x + b.w <= a.x + fit));
    const best = groups.reduce(
      (top, g, i) => (g.length > top.length || (g.length === top.length && g.length && Math.min(...g.map((b) => b.x)) < Math.min(...top.map((b) => b.x))) ? g : top),
      groups[0] ?? [],
    );
    if (best.length && best.length < boxes.length) return cropWindow(best, viewportAspect, options);
  }
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.w));
  const bottom = Math.max(...boxes.map((b) => b.y + b.h));
  const bw = right - left;
  const bh = bottom - top;
  const wantW = bw * (1 + 2 * margin);
  const wantH = bh * (1 + 2 * margin);
  // width needed so that both extents fit once the aspect is applied
  const w = Math.min(fit, Math.max(minWidth, wantW, (wantH * viewportAspect) / PHOTO_ASPECT));
  const h = heightOf(w);
  const x = Math.min(1 - w, Math.max(0, left + bw / 2 - w / 2));
  const y = Math.min(1 - h, Math.max(0, top + bh / 2 - h / 2));
  return { x, y, w, h };
}

/**
 * The window of the narrow editor. Nothing selected: the whole photo, letterboxed
 * into the viewport so every spot can be reached. A frame selected: zoom until it is at least
 * `minPx` wide on screen, but keep its height within 60 % of the window so the handles and the
 * tool cluster above it stay in view; centred on the frame, kept inside the photo. A frame that is
 * already large enough leaves the whole photo in view.
 */
export function editWindow(frame: Rect | null, viewportAspect: number, viewportPx: number, minPx = 120): Rect {
  // height of a window `w` wide, in photo-height fractions, at the viewport's aspect
  const heightOf = (w: number): number => (w * PHOTO_ASPECT) / viewportAspect;
  const whole = { x: 0, y: (1 - heightOf(1)) / 2, w: 1, h: heightOf(1) };
  if (!frame || frame.w * viewportPx >= minPx || viewportPx <= 0) return whole;
  const byWidth = (frame.w * viewportPx) / minPx;
  const byHeight = (frame.h / 0.6) * (viewportAspect / PHOTO_ASPECT);
  const w = Math.min(1, Math.max(byWidth, byHeight));
  const h = heightOf(w);
  const clampTo = (v: number, size: number): number => (size >= 1 ? (1 - size) / 2 : Math.min(1 - size, Math.max(0, v)));
  return {
    x: clampTo(frame.x + frame.w / 2 - w / 2, w),
    // a little more room above the frame than below it: the tool cluster sits on its top edge
    y: clampTo(frame.y + frame.h / 2 - h * 0.46, h),
    w,
    h,
  };
}

/**
 * `p` moved to a free default slot: centred on the slot's box at its real width on the wall's scale (`wallWidthMm`,
 * else the other frames' scale, else the slot's width on an empty wall), and moved to the nearest spot inside a free
 * area (`areas`, none means the whole photo) clear of `others` when it is not there already.
 */
export function inSlot(
  p: Placement,
  slot: { x: number; y: number; width: number },
  others: readonly Placement[],
  shapeOf: (id: string) => Shape | undefined,
  wallWidthMm?: number | null,
  areas: readonly Rect[] = [],
): Placement {
  const shape = shapeOf(p.device_id) ?? DEFAULT_SHAPE;
  const rest = others.filter((o) => o.device_id !== p.device_id);
  const mm = wallWidthMm || wallMm(rest, shapeOf);
  const width = mm ? shape.w / mm : slot.width;
  const box = slotBox(slot);
  const h = heightFor(width, shape);
  const spot = freeSpot(
    { x: box.x + box.w / 2 - width / 2, y: box.y + box.h / 2 - h / 2, w: width, h },
    rest.map((o) => rectOf(o, shapeOf(o.device_id) ?? DEFAULT_SHAPE)),
    areas,
  );
  return { ...p, x: round(spot.x), y: round(spot.y), width: round(width) };
}

/* ---------------------------------------------------------------- own wall photos */

/** What a measured own photo may be across, in millimetres (places.SCALE_MIN_MM, SCALE_MAX_MM; the scale control's range). */
export const PHOTO_MIN_MM = 500;
export const PHOTO_MAX_MM = 20000;
/** The smallest crop or free wall, and the shortest measured line, in photo fractions (places.MIN_FRACTION, MIN_LINE). */
const MIN_BOX = 0.05;
const MIN_LINE = 0.02;

/**
 * Millimetres of wall across the 3 : 2 photo from a line on it (fractions) that is `mm` long on the wall; null when the
 * line is too short or the wall falls outside 0.5 to 20 m. Same rule as places.measure_width.
 */
export function measuredWidth(m: BackgroundMeasure): number | null {
  const across = Math.hypot(m.x2 - m.x1, (m.y2 - m.y1) / PHOTO_ASPECT);
  if (across < MIN_LINE || !(m.mm > 0)) return null;
  const width = Math.round(m.mm / across);
  return width >= PHOTO_MIN_MM && width <= PHOTO_MAX_MM ? width : null;
}

/** The largest centred part of a `w` x `h` photo that is 3 : 2, as fractions (places._default_crop). */
export function defaultCrop(w: number, h: number): BackgroundBox {
  if (w / h > PHOTO_ASPECT) {
    const cw = (h * PHOTO_ASPECT) / w;
    return { x: (1 - cw) / 2, y: 0, w: cw, h: 1 };
  }
  const ch = w / PHOTO_ASPECT / h;
  return { x: 0, y: (1 - ch) / 2, w: 1, h: ch };
}

/** A box moved by (dx, dy) fractions, kept on the photo. */
export function moveBox(box: BackgroundBox, dx: number, dy: number): BackgroundBox {
  return { ...box, x: Math.min(1 - box.w, Math.max(0, box.x + dx)), y: Math.min(1 - box.h, Math.max(0, box.y + dy)) };
}

/**
 * A box whose bottom right corner went to (x, y), its top left staying; with `ratio` (height per width in fractions,
 * a 3 : 2 crop of a photo of another shape) it keeps that shape. Never smaller than the smallest box, never off the photo.
 */
export function resizeBox(box: BackgroundBox, x: number, y: number, ratio?: number): BackgroundBox {
  let w = Math.min(1 - box.x, Math.max(MIN_BOX, x - box.x));
  let h = Math.min(1 - box.y, Math.max(MIN_BOX, y - box.y));
  if (ratio) {
    w = Math.min(w, (1 - box.y) / ratio);
    w = Math.max(w, MIN_BOX, MIN_BOX / ratio);
    h = w * ratio;
  }
  return { ...box, w, h };
}

/** Where the original photo sits inside a box that shows only its `crop`, as CSS percentages of that box. */
export function cropStyle(crop: BackgroundBox): Record<string, string> {
  return {
    left: `${((-crop.x / crop.w) * 100).toFixed(3)}%`,
    top: `${((-crop.y / crop.h) * 100).toFixed(3)}%`,
    width: `${(100 / crop.w).toFixed(3)}%`,
    height: `${(100 / crop.h).toFixed(3)}%`,
  };
}
