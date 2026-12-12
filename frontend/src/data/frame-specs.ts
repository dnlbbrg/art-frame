/**
 * The real frames in millimetres (pure, no DOM). Sources: vendor support articles, product pages and press. Long side first (landscape W x H), as the vendor
 * lists them. Mirrored by custom_components/artframe_studio/frame_specs.py.
 */
import type { FrameColor, FrameInfo, SizeClass } from "../api/contract";

/**
 * FrameColor: the frame around the panel. `black` (Gen 1) and `walnut` (Gen 2) are the factory frames, the
 * only colours either generation is sold in. `other` is a swapped frame (a Gen 1 in a RÖDALM, a printed Gen 2
 * frame): its colour and size are unknown, so it is drawn as an outline around the picture.
 */
export type { FrameColor, SizeClass };
export type FrameGen = 1 | 2;
export type Orientation = "portrait" | "landscape";

interface Spec {
  /** Outer frame, mm. */
  outer: [number, number];
  /** What you see of the picture: Gen 1 the mat opening (vendor "screen size"), Gen 2 the display area. */
  window: [number, number];
  /** Visible frame profile per side, mm. */
  face: number;
  /** The face width is measured on vendor renders, not published. */
  faceEstimated: boolean;
}

export const FRAME_SPECS: Record<FrameGen, Partial<Record<SizeClass, Spec>>> = {
  // shortcut: face width estimated from vendor renders, replace with a measured value
  1: {
    "7.3": { outer: [250, 200], window: [154, 90], face: 14, faceEstimated: true },
    "13.3": { outer: [410, 310], window: [266, 198], face: 14, faceEstimated: true },
    "31.5": { outer: [910, 610], window: [690, 385], face: 12, faceEstimated: true },
  },
  // face = (outer - display area) / 2, 33 mm on both axes of every size
  2: {
    "7.1": { outer: [208, 172], window: [142, 106], face: 33, faceEstimated: false },
    "13.3": { outer: [335, 267], window: [269, 201], face: 33, faceEstimated: false },
    "31.5": { outer: [761, 456], window: [695, 390], face: 33, faceEstimated: false },
  },
};

export const SIZE_CLASSES: Record<FrameGen, SizeClass[]> = { 1: ["7.3", "13.3", "31.5"], 2: ["7.1", "13.3", "31.5"] };
export const FACTORY_COLOR: Record<FrameGen, FrameColor> = { 1: "black", 2: "walnut" };
export const DEFAULT_SIZE: SizeClass = "13.3";
/** Every 13.3 in and 7.1 in panel takes the 3 : 4 upload the integration sends; the others are native 5 : 3 and 16 : 9. */
const THREE_BY_FOUR: SizeClass[] = ["7.1", "13.3"];

/** The frames a generation can wear: its factory frame, or another one of unknown colour. */
export function colorsFor(gen: FrameGen): FrameColor[] {
  return [FACTORY_COLOR[gen], "other"];
}

/** The panel takes the 3 : 4 picture the integration sends (false: how it crops one is not verified). */
export function takesUpload(size: SizeClass): boolean {
  return THREE_BY_FOUR.includes(size);
}

export interface FrameGeometry {
  /** Outer width and height as it hangs, mm. */
  w: number;
  h: number;
  /** The visible picture as it hangs, mm, centred in the outer frame. */
  windowW: number;
  windowH: number;
  /** Frame profile per side, mm. */
  face: number;
  faceEstimated: boolean;
  /** Gen 1 in its factory frame: a white mat board fills the space between the frame and the window. A swapped
   * frame (`other`) is an outline only, its board is not drawn. */
  board: boolean;
  /** Gen 2: the stepped bevel profile; every other frame is a flat moulding. */
  stepped: boolean;
}

/**
 * Falls back to the factory size when a size does not exist for the generation. A swapped frame (`other`) is
 * drawn as an outline right around the picture: its outer size, face and mat are
 * unknown, so the outer box is the window and the face is 0.
 * shortcut: a swapped frame shows the factory window of its size; give it its own millimetres once one is measured.
 */
export function frameGeometry(gen: FrameGen, size: SizeClass, orientation: Orientation, color: FrameColor = FACTORY_COLOR[gen]): FrameGeometry {
  const spec = FRAME_SPECS[gen][size] ?? (FRAME_SPECS[gen][DEFAULT_SIZE] as Spec);
  const portrait = orientation === "portrait";
  const [windowW, windowH] = portrait ? [spec.window[1], spec.window[0]] : spec.window;
  if (color === "other") return { w: windowW, h: windowH, windowW, windowH, face: 0, faceEstimated: false, board: false, stepped: false };
  const [w, h] = portrait ? [spec.outer[1], spec.outer[0]] : spec.outer;
  return { w, h, windowW, windowH, face: spec.face, faceEstimated: spec.faceEstimated, board: gen === 1, stepped: gen === 2 };
}

/** What af-frame needs to draw a frame from its record: generation, size class, colour and orientation. */
export interface FrameLook {
  gen: FrameGen;
  size: SizeClass;
  color: FrameColor;
  orientation: Orientation;
  /** The size has not been set yet: 13.3 in is assumed. */
  sizeAssumed: boolean;
}

export function frameLook(info: Pick<FrameInfo, "generation" | "mounting"> & Partial<Pick<FrameInfo, "size_class" | "size_class_set" | "frame_color">>): FrameLook {
  // an unknown model is drawn as the current generation
  const gen: FrameGen = info.generation === 1 ? 1 : 2;
  const size = info.size_class && SIZE_CLASSES[gen].includes(info.size_class) ? info.size_class : DEFAULT_SIZE;
  const color = info.frame_color && colorsFor(gen).includes(info.frame_color) ? info.frame_color : FACTORY_COLOR[gen];
  const orientation: Orientation = ((info.mounting % 180) + 180) % 180 === 0 ? "portrait" : "landscape";
  return { gen, size, color, orientation, sizeAssumed: !info.size_class_set };
}

export const geometryOf = (look: FrameLook): FrameGeometry => frameGeometry(look.gen, look.size, look.orientation, look.color);

/** Longest outer side among the given frames, mm: the one scale of a view is slotPx / longestSide(frames). */
export function longestSide(frames: readonly FrameLook[]): number {
  // landscape geometry: the long side is the width
  if (frames.length === 0) return frameGeometry(2, DEFAULT_SIZE, "landscape").w;
  return Math.max(...frames.map((f) => frameGeometry(f.gen, f.size, "landscape", f.color).w));
}

/** The one scale of a view in px per mm: the longest frame of the home fills `slotPx`. */
export function viewScale(slotPx: number, frames: readonly FrameLook[]): number {
  return slotPx / longestSide(frames);
}

/**
 * The readable minimum of a switcher, a list card and the detail stage: a 7.1 in next
 * to a 31.5 in never shrinks to a dot. A frame whose long side is at least TRUE_SCALE_FROM of the home's longest is
 * drawn at the one scale. A smaller one is drawn at a share that falls in a straight line from TRUE_SCALE_FROM down
 * to MIN_SLOT_SHARE at no size at all: it depends on the long side only, so the drawn sizes keep the order of the
 * real ones (a 7.3 in is never drawn larger than a 31.5 in, wider mat or not). True scale for all stays on the wall
 * photo; the list and the detail say so when a frame is drawn larger (scaleRaised).
 */
export const TRUE_SCALE_FROM = 0.8;
export const MIN_SLOT_SHARE = 0.5;

/** Share of the slot the long side of a frame takes, from its share of the home's longest frame. */
function slotShare(share: number): number {
  return share >= TRUE_SCALE_FROM ? share : MIN_SLOT_SHARE + ((TRUE_SCALE_FROM - MIN_SLOT_SHARE) * share) / TRUE_SCALE_FROM;
}

/** Px (or any unit) per mm of a frame in a switcher or list slot of `slot`: the one scale, with the readable minimum. */
export function slotScale(look: FrameLook, slot: number, longest: number): number {
  const g = geometryOf(look);
  const long = Math.max(g.w, g.h);
  return (slot * Math.min(1, slotShare(long / longest))) / long;
}

/** The frame is drawn larger than the one scale of its home (slotScale's readable minimum lifts it). */
export function scaleRaised(look: FrameLook, longest: number): boolean {
  const g = geometryOf(look);
  return Math.max(g.w, g.h) / longest < TRUE_SCALE_FROM;
}

/** The longest outer side among a home's frames, from their records. */
export function homeLongest(entries: readonly { info: FrameInfo }[]): number {
  return longestSide(entries.map((e) => frameLook(e.info)));
}

/** Outer millimetres of a frame as it hangs at `mounting` (default: its saved mounting), for the wall geometry. */
export function shapeOf(info: FrameInfo, mounting: number = info.mounting): { w: number; h: number } {
  const g = geometryOf(frameLook({ ...info, mounting }));
  return { w: g.w, h: g.h };
}
