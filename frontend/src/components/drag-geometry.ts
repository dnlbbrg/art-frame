import { SCALE } from "../styles/motion";
import { SIZE } from "../styles/sizes";

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Size {
  w: number;
  h: number;
}

/** A grab point as a share of the ghost's box (0..1, a finger may hold it below the box: v > 1). */
export interface Grab {
  u: number;
  v: number;
}

export interface DragPicture {
  src: string;
  avgColor?: string | null;
  /** Width over height of the picture itself. */
  aspect: number;
}

/** What a target under the pointer says about the dragged payload. */
export interface DropHit {
  /** Stable id of the target (frame device id, album row id). */
  id: string;
  /** The target takes the payload. A target that does not stays a target: the ghost says why, a drop flies back. */
  accepts: boolean;
  /** Why a target cannot take it (shown under the ghost), or a note for one that can (an offline frame). */
  reason?: string;
  /** The picture area the ghost morphs to while over the target (a frame's crop); none keeps the picture's shape. */
  shape?: Rect | null;
  /** Where the ghost lands on a drop; `shape` when not given. */
  land?: Rect | null;
  /** Called once on a drop on a target that accepts, before the landing flight. */
  commit?: () => void;
}

/* ------------------------------------------------------------------ geometry */

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** A box of aspect `aspect` (width over height) whose long side is `long`. */
export function liftedSize(aspect: number, long: number): Size {
  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : 3 / 4;
  return a >= 1 ? { w: long, h: long / a } : { w: long * a, h: long };
}

/** The long side of a lifted picture for a viewport width: the phone size below 600 px. */
export function liftedLong(viewportWidth: number): number {
  return viewportWidth < 600 ? SIZE.dragGhostNarrow : SIZE.dragGhost;
}

/**
 * Where the pointer holds the ghost. A mouse or pen keeps the spot it pressed on the source (the share of the
 * source's box, so the picture grows around the cursor). A finger holds it centred, the picture's lower edge
 * `SIZE.dragFinger` above the touch point.
 */
export function grabOf(source: Rect, x: number, y: number, touch: boolean, lifted: Size): Grab {
  if (touch) return { u: 0.5, v: 1 + SIZE.dragFinger / Math.max(1, lifted.h) };
  const u = source.width > 0 ? clamp((x - source.left) / source.width, 0, 1) : 0.5;
  const v = source.height > 0 ? clamp((y - source.top) / source.height, 0, 1) : 0.5;
  return { u, v };
}

/** The ghost's box on screen for a pointer, a grab point and the ghost's current shape. */
export function ghostRect(x: number, y: number, grab: Grab, shape: Size): Rect {
  return { left: x - grab.u * shape.w, top: y - grab.v * shape.h, width: shape.w, height: shape.h };
}

/**
 * The ghost's shape over a target. In a frame's picture area (`snapped`) it takes that area's true size: the
 * frame's bezel and mat surround it. Still on its way there (the pointer over a wide target, a row in the house
 * view) it takes the frame's aspect at the lifted size, under the pointer. A target without a picture area (an
 * album row) takes the picture smaller.
 */
export function hoverShape(target: Rect | null | undefined, lifted: Size, picture: number, snapped = true): Size {
  if (!target || target.width <= 0 || target.height <= 0) {
    // a target without a picture area (an album): the picture steps back to show it goes into a list
    return liftedSize(picture, Math.max(lifted.w, lifted.h) * SCALE.pop);
  }
  return snapped ? { w: target.width, h: target.height } : liftedSize(target.width / target.height, Math.max(lifted.w, lifted.h));
}

/**
 * The uniform scale of a picture hovering over a frame's picture area of `shape`: it stands `SIZE.dragHoverOut`
 * out of the area on every side of its long side, so the drop that follows visibly drops it in.
 */
export function hoverLift(shape: Size): number {
  const long = Math.max(shape.w, shape.h);
  return long > 0 ? 1 + (2 * SIZE.dragHoverOut) / long : 1;
}

/** The scale of the ring a landed picture of `shape` sends out: it ends `SIZE.dragSeatOut` beyond every side. */
export function seatSpread(shape: Size): { x: number; y: number } {
  const f = (v: number): number => (v > 0 ? 1 + (2 * SIZE.dragSeatOut) / v : 1);
  return { x: f(shape.w), y: f(shape.h) };
}

/** Distance from a point to a rect (0 inside). */
function distanceTo(r: Rect, x: number, y: number): number {
  const dx = Math.max(r.left - x, 0, x - (r.left + r.width));
  const dy = Math.max(r.top - y, 0, y - (r.top + r.height));
  return Math.hypot(dx, dy);
}

/**
 * The picture area a ghost over `hit` sits in: an accepting target's shape once the pointer is within `reach` of
 * it (the ghost never jumps far from the pointer), else none: the ghost stays at the pointer.
 */
export function snapRect(hit: DropHit | null | undefined, x: number, y: number, reach: number): Rect | null {
  const r = hit?.accepts ? hit.shape : null;
  return r && r.width > 0 && r.height > 0 && distanceTo(r, x, y) <= reach ? r : null;
}

/** How far a carried picture leans (-1 to 1 of `--af-drag-tilt`) for a sideways move of `dx` px between two events. */
export function leanOf(dx: number): number {
  return clamp(dx / LEAN_PX, -1, 1);
}

/** A sideways move this fast (px per pointer event) leans the picture fully. */
const LEAN_PX = 24;

export const sameRect = (a: Rect | null, b: Rect | null): boolean =>
  a === b || (!!a && !!b && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/** The pointer position at which the ghost, held at `grab`, covers `rect` exactly. */
export function landPoint(rect: Rect, grab: Grab): { x: number; y: number } {
  return { x: rect.left + grab.u * rect.width, y: rect.top + grab.v * rect.height };
}

/** The ghost's picture for a library image: its thumbnail, average colour and true aspect. */
export function pictureOf(image: { thumb_url: string; avg_color?: string | null; width?: number; height?: number }, fallbackAspect = 3 / 4): DragPicture {
  const aspect = image.width && image.height ? image.width / image.height : fallbackAspect;
  return { src: image.thumb_url, avgColor: image.avg_color ?? null, aspect };
}

/** The box of an element on screen as a plain `Rect`, or null when it is not laid out. */
export function rectOf(el: Element | null | undefined): Rect | null {
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
}

/** Did the pointer move far enough to be a drag (px). */
export const DRAG_SLOP = 6;
/** A finger holds this long before a picture lifts, so a swipe still scrolls the tray (ms). */
export const TOUCH_HOLD = 380;

/** The picture area of a frame (`af-frame`, or an element whose shadow holds one), else the element's box. */
export function pictureRectOf(el: Element | null | undefined): Rect | null {
  if (!el) return null;
  const frame = el.localName === "af-frame" ? el : (el.shadowRoot?.querySelector("af-frame") ?? el.querySelector("af-frame"));
  const inner = frame?.shadowRoot?.querySelector(".mat .layer:not(.incoming), .mat .empty, .mat .skeleton, .screen");
  const r = (inner ?? frame ?? el).getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
}
