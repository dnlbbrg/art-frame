/**
 * Snapping and guides for the wall editor, pure. Frames snap their edges and
 * centres to other frames, the photo's vertical centre and the background's default slots, and to
 * the gap that two other frames already keep between each other. Distances are photo fractions.
 */
import type { Rect } from "./geometry";

export type Guide =
  /** A line at `pos` on `axis` ("x" is a vertical line) from `from` to `to` on the other axis. */
  | { kind: "line"; axis: "x" | "y"; pos: number; from: number; to: number; dashed?: boolean }
  /** An equal-gap marker: a span from `from` to `to` along `axis`, drawn at `at` on the other axis. */
  | { kind: "gap"; axis: "x" | "y"; from: number; to: number; at: number };

export interface SnapContext {
  others: Rect[];
  slots: Rect[];
  /** Snap distance per axis in photo fractions (6 screen pixels). */
  threshold: { x: number; y: number };
}

interface Target {
  pos: number;
  guide: (moving: Rect) => Guide;
  /** Pull towards the moving rect's start edge, centre or end edge. */
  only?: "start" | "mid" | "end";
}

const span = (a: Rect, b: Rect, axis: "x" | "y"): [number, number] =>
  axis === "x"
    ? [Math.min(a.y, b.y), Math.max(a.y + a.h, b.y + b.h)]
    : [Math.min(a.x, b.x), Math.max(a.x + a.w, b.x + b.w)];

function lineTargets(axis: "x" | "y", ctx: SnapContext): Target[] {
  const start = (r: Rect): number => (axis === "x" ? r.x : r.y);
  const size = (r: Rect): number => (axis === "x" ? r.w : r.h);
  const out: Target[] = [];
  const add = (r: Rect, dashed: boolean): void => {
    for (const pos of [start(r), start(r) + size(r) / 2, start(r) + size(r)]) {
      out.push({ pos, guide: (m) => ({ kind: "line", axis, pos, from: span(m, r, axis)[0], to: span(m, r, axis)[1], dashed }) });
    }
  };
  for (const r of ctx.others) add(r, false);
  for (const r of ctx.slots) add(r, true);
  if (axis === "x") out.push({ pos: 0.5, only: "mid", guide: () => ({ kind: "line", axis: "x", pos: 0.5, from: 0, to: 1 }) });
  return out;
}

/** Gaps between neighbouring frames on one axis; the moving frame can repeat any of them. */
function gapTargets(axis: "x" | "y", ctx: SnapContext, moving: Rect): Target[] {
  const start = (r: Rect): number => (axis === "x" ? r.x : r.y);
  const size = (r: Rect): number => (axis === "x" ? r.w : r.h);
  const cross = (r: Rect): [number, number] => (axis === "x" ? [r.y, r.y + r.h] : [r.x, r.x + r.w]);
  const overlap = (a: Rect, b: Rect): boolean => {
    const [a0, a1] = cross(a);
    const [b0, b1] = cross(b);
    return Math.min(a1, b1) - Math.max(a0, b0) > 0;
  };
  const sorted = [...ctx.others].sort((a, b) => start(a) - start(b));
  const gaps: number[] = [];
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i]!;
      const b = sorted[j]!;
      const gap = start(b) - (start(a) + size(a));
      if (gap > 0.004 && overlap(a, b)) gaps.push(gap);
    }
  }
  const out: Target[] = [];
  for (const o of ctx.others) {
    if (!overlap(o, moving)) continue;
    const at = (cross(moving)[0] + cross(moving)[1]) / 2;
    for (const g of gaps) {
      const after = start(o) + size(o) + g;
      out.push({
        pos: after,
        only: "start",
        guide: (m) => ({ kind: "gap", axis, from: start(o) + size(o), to: axis === "x" ? m.x : m.y, at }),
      });
      const before = start(o) - g;
      out.push({
        pos: before,
        only: "end",
        guide: (m) => ({ kind: "gap", axis, from: axis === "x" ? m.x + m.w : m.y + m.h, to: start(o), at }),
      });
    }
  }
  return out;
}

/** Best pull for one axis: the smallest delta within the threshold. */
function pull(axis: "x" | "y", moving: Rect, ctx: SnapContext): { delta: number; target: Target } | null {
  const start = axis === "x" ? moving.x : moving.y;
  const size = axis === "x" ? moving.w : moving.h;
  const features: { pos: number; kind: "start" | "mid" | "end" }[] = [
    { pos: start, kind: "start" },
    { pos: start + size / 2, kind: "mid" },
    { pos: start + size, kind: "end" },
  ];
  let best: { delta: number; target: Target } | null = null;
  for (const target of [...lineTargets(axis, ctx), ...gapTargets(axis, ctx, moving)]) {
    for (const f of features) {
      if (target.only === "start" && f.kind !== "start") continue;
      if (target.only === "end" && f.kind !== "end") continue;
      if (target.only === "mid" && f.kind !== "mid") continue;
      if (target.guide(moving).kind === "gap" && f.kind === "mid") continue;
      const delta = target.pos - f.pos;
      if (Math.abs(delta) > ctx.threshold[axis]) continue;
      if (!best || Math.abs(delta) < Math.abs(best.delta) - 1e-9) best = { delta, target };
    }
  }
  return best;
}

/** Move a frame: pull it onto the nearest guides and report which ones are lit. */
export function snapMove(rect: Rect, ctx: SnapContext): { rect: Rect; guides: Guide[] } {
  const px = pull("x", rect, ctx);
  const moved = px ? { ...rect, x: rect.x + px.delta } : rect;
  const py = pull("y", moved, ctx);
  const result = py ? { ...moved, y: moved.y + py.delta } : moved;
  const guides: Guide[] = [];
  if (px) guides.push(px.target.guide(result));
  if (py) guides.push(py.target.guide(result));
  return { rect: result, guides };
}

/**
 * Resize by a corner with the aspect locked: the dragged corner's x and y edges snap to line
 * targets; the width that results from the nearer snap wins. `anchor` is the opposite corner.
 */
export function snapCorner(
  anchor: { x: number; y: number },
  corner: { x: number; y: number },
  heightPerWidth: number,
  ctx: SnapContext,
): { width: number; guides: Guide[] } {
  const sx = Math.sign(corner.x - anchor.x) || 1;
  const sy = Math.sign(corner.y - anchor.y) || 1;
  let width = Math.abs(corner.x - anchor.x);
  const guides: Guide[] = [];
  const candidates: { delta: number; width: number; target: Target; axis: "x" | "y" }[] = [];
  for (const axis of ["x", "y"] as const) {
    const edge = axis === "x" ? corner.x : corner.y;
    for (const target of lineTargets(axis, ctx)) {
      const delta = target.pos - edge;
      if (Math.abs(delta) > ctx.threshold[axis]) continue;
      const w = axis === "x" ? Math.abs(target.pos - anchor.x) : Math.abs(target.pos - anchor.y) / heightPerWidth;
      candidates.push({ delta: Math.abs(delta), width: w, target, axis });
    }
  }
  candidates.sort((a, b) => a.delta - b.delta);
  const best = candidates[0];
  if (best) {
    width = best.width;
    const box: Rect = {
      x: Math.min(anchor.x, anchor.x + sx * width),
      y: Math.min(anchor.y, anchor.y + sy * width * heightPerWidth),
      w: width,
      h: width * heightPerWidth,
    };
    guides.push(best.target.guide(box));
  }
  return { width, guides };
}
