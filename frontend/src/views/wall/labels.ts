/**
 * Wall label placement and tone, pure except `wallGrid`.
 *
 * A label hangs flush against its frame like a gallery label and never covers a picture: eight candidate spots in
 * a fixed order, the first one inside the photo that meets no obstacle wins. Its ink follows the wall under it.
 */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The side of the frame the label hangs on; the entry offset of its motion points from there to the frame. */
export type LabelSide = "below" | "above" | "right" | "left";

export interface LabelPlacement {
  x: number;
  y: number;
  side: LabelSide;
}

export interface PlaceOptions {
  /** Label to bezel, `--af-wall-label-gap`. */
  gap: number;
  /** How far inside the photo's edge a label must stay: 8 px, 4 px narrow. */
  inset: number;
}

/** Step of the slide along a side when no canonical spot is free. */
const SLIDE_STEP = 8;

const overlap = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const area = (b: Box): number => b.w * b.h;

/** Grow a box by `by` on every side (the padding of an obstacle). */
export const pad = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + 2 * by, h: b.h + 2 * by });

/**
 * Where a label of `size` goes next to `frame` inside `bounds`. Candidates in order: below left aligned, below right
 * aligned, above left, above right, right top aligned, right bottom, left top, left bottom. The first one inside the
 * photo (inset by `opts.inset`) that overlaps no obstacle wins; otherwise the one with the smallest
 * `outsideArea * 10 + overlapArea * 4` slides along its side back into the photo. The own frame is always an obstacle.
 */
export function placeWallLabel(frame: Box, size: { w: number; h: number }, bounds: Box, obstacles: readonly Box[], opts: PlaceOptions): LabelPlacement {
  const { w, h } = size;
  const { gap, inset } = opts;
  const inner: Box = { x: bounds.x + inset, y: bounds.y + inset, w: bounds.w - 2 * inset, h: bounds.h - 2 * inset };
  const all = [...obstacles, frame];
  const right = frame.x + frame.w;
  const bottom = frame.y + frame.h;
  const spots: LabelPlacement[] = [
    { side: "below", x: frame.x, y: bottom + gap },
    { side: "below", x: right - w, y: bottom + gap },
    { side: "above", x: frame.x, y: frame.y - gap - h },
    { side: "above", x: right - w, y: frame.y - gap - h },
    { side: "right", x: right + gap, y: frame.y },
    { side: "right", x: right + gap, y: bottom - h },
    { side: "left", x: frame.x - gap - w, y: frame.y },
    { side: "left", x: frame.x - gap - w, y: bottom - h },
  ];
  const box = (s: LabelPlacement): Box => ({ x: s.x, y: s.y, w, h });
  const outside = (s: LabelPlacement): number => area(box(s)) - overlap(box(s), inner);
  const hits = (s: LabelPlacement): number => all.reduce((n, o) => n + overlap(box(s), o), 0);
  const free = (s: LabelPlacement): boolean => outside(s) === 0 && hits(s) === 0;
  const first = spots.find(free);
  if (first) return first;
  // slide along each side in 8 px steps (still against the own frame, over at least half of the narrower edge)
  const lo = (v: number): number => Math.max(v, 0);
  for (const side of ["below", "above", "right", "left"] as const) {
    const along = side === "below" || side === "above";
    const start = along ? inner.x : inner.y;
    const end = along ? inner.x + inner.w - w : inner.y + inner.h - h;
    for (let v = start; v <= end; v += SLIDE_STEP) {
      const spot: LabelPlacement = along
        ? { side, x: v, y: side === "below" ? bottom + gap : frame.y - gap - h }
        : { side, y: v, x: side === "right" ? right + gap : frame.x - gap - w };
      const shared = along ? Math.min(v + w, right) - Math.max(v, frame.x) : Math.min(v + h, bottom) - Math.max(v, frame.y);
      if (lo(shared) >= Math.min(along ? w : h, along ? frame.w : frame.h) / 2 && free(spot)) return spot;
    }
  }
  const best = spots.reduce((a, b) => (outside(b) * 10 + hits(b) * 4 < outside(a) * 10 + hits(a) * 4 ? b : a));
  // slide along the side the candidate hangs on, back into the photo
  const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), Math.max(lo, hi));
  return { ...best, x: clamp(best.x, inner.x, inner.x + inner.w - w), y: clamp(best.y, inner.y, inner.y + inner.h - h) };
}

/** The entry offset of a label: it starts `by` further out on its side and moves towards the frame. */
export function entryOffset(side: LabelSide, by: number): { dx: number; dy: number } {
  if (side === "below") return { dx: 0, dy: by };
  if (side === "above") return { dx: 0, dy: -by };
  if (side === "right") return { dx: by, dy: 0 };
  return { dx: -by, dy: 0 };
}

/* ---------------------------------------------------------------- tone */

/** Relative luminance of the wall photo in cells, row by row. */
export interface WallGrid {
  w: number;
  h: number;
  lum: number[];
}

/** Above this luminance black has more contrast to the wall than white. */
export const WALL_SPLIT = 0.179;
/** A label sits on a mixed wall when this share of its cells lies on the other side of the split. */
export const MIXED_SHARE = 0.15;

export interface WallTone {
  tone: "ink" | "paper";
  mixed: boolean;
}

/**
 * Tone of a label over the wall: the mean luminance of the cells the box (plus 4 px) covers decides, `mixed` when
 * 15 % or more of the cells lie on the other side of the split. `bounds` is the size the grid is mapped onto.
 */
export function sampleWall(grid: WallGrid, box: Box, bounds: { w: number; h: number }): WallTone {
  const x0 = Math.max(0, Math.floor(((box.x - 4) / bounds.w) * grid.w));
  const x1 = Math.min(grid.w, Math.ceil(((box.x + box.w + 4) / bounds.w) * grid.w));
  const y0 = Math.max(0, Math.floor(((box.y - 4) / bounds.h) * grid.h));
  const y1 = Math.min(grid.h, Math.ceil(((box.y + box.h + 4) / bounds.h) * grid.h));
  const cells: number[] = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) cells.push(grid.lum[y * grid.w + x] ?? 0);
  if (!cells.length) return { tone: "ink", mixed: false };
  const mean = cells.reduce((a, b) => a + b, 0) / cells.length;
  const tone = mean > WALL_SPLIT ? "ink" : "paper";
  const other = cells.filter((l) => (l > WALL_SPLIT) !== (tone === "ink")).length;
  return { tone, mixed: other / cells.length >= MIXED_SHARE };
}

const GRID_W = 48;
const GRID_H = 32;
const linear = (c: number): number => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** Relative luminance of an sRGB colour, 0 to 1. */
export const relLuminance = (r: number, g: number, b: number): number => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/**
 * The luminance grid of a decoded wall photo, or null when the canvas cannot be read (a tainted canvas throws a
 * SecurityError, no 2d context): the caller then falls back to the plain wall rule.
 */
export function wallGrid(img: CanvasImageSource): WallGrid | null {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = GRID_W;
    canvas.height = GRID_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, GRID_W, GRID_H);
    const data = ctx.getImageData(0, 0, GRID_W, GRID_H).data;
    const lum: number[] = [];
    for (let i = 0; i < data.length; i += 4) lum.push(relLuminance(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0));
    return { w: GRID_W, h: GRID_H, lum };
  } catch {
    return null;
  }
}
