/** Rulers, cutting mat and tile widths of the editor stage, split from engine.ts (re-exported there). */
import type { Rect } from "./geometry";

/**
 * The rulers, true to the frame: figures every 5 cm measured from the screen's top left
 * corner, set on the frame's outer edge with a hairline tick each (top row above it, left column
 * beside it), one shared origin and one unit mark in the corner where both meet.
 */
export function rulerHtml(scr: Rect, rim: { x: number; y: number }, ppc: number, cmW: number, cmH: number): string {
  const top = scr.y - rim.y;
  const left = scr.x - rim.x;
  let h = `<span class="ru" style="left:${left}px;top:${top}px">cm</span>`;
  for (let c = 0; c <= cmW + 0.01; c += 5) h += `<span class="rx" style="left:${scr.x + c * ppc}px;top:${top}px">${c}</span>`;
  for (let c = 5; c <= cmH + 0.01; c += 5) h += `<span class="ry" style="left:${left}px;top:${scr.y + c * ppc}px">${c}</span>`;
  return h;
}

/** Line spacing in CSS px below which a set of mat lines is gone and above which it shows in full (moiré guard). */
export const MAT_FADE = { gone: 5, full: 10 } as const;

/** How strongly a set of mat lines shows at a given spacing in CSS px: 0 below MAT_FADE.gone, 1 from MAT_FADE.full. */
export function matLineAlpha(spacing: number): number {
  return Math.min(1, Math.max(0, (spacing - MAT_FADE.gone) / (MAT_FADE.full - MAT_FADE.gone)));
}

/**
 * The cutting mat under the photo: one hairline every cm and a stronger one every 5 cm, at the
 * rulers' scale (1 cm = ppc) and with their origin (the screen's top left corner), over a ground of w × h.
 * Each line is its own box, so the browser snaps it to a device pixel and it stays crisp at any scale; the
 * cm lines fade out as they close up and leave the 5 cm lines.
 */
export function matGridHtml(origin: { x: number; y: number }, ppc: number, w: number, h: number): string {
  const minor = matLineAlpha(ppc);
  const major = matLineAlpha(5 * ppc);
  if (!(major > 0)) return "";
  let mn = "";
  let mj = "";
  const axis = (o: number, len: number, cls: string, prop: string): void => {
    for (let c = Math.ceil(-o / ppc); o + c * ppc <= len; c++) {
      const line = `<i class="${cls}" style="${prop}:${(o + c * ppc).toFixed(2)}px"></i>`;
      if (c % 5 === 0) mj += major ? line : "";
      else mn += minor ? line : "";
    }
  };
  axis(origin.x, w, "v", "left");
  axis(origin.y, h, "h", "top");
  return `<div class="cm" style="--_a:${minor.toFixed(2)}">${mn}</div><div class="cm5" style="--_a:${major.toFixed(2)}">${mj}</div>`;
}

/**
 * Tile widths for a tool row that scrolls: every tile grows by the same small amount so the tiles that
 * fit show whole and the next one shows half, so the cut tile always reads as "more this way" and
 * never as a clipped word. Null when the row fits (tiles keep their own widths).
 */
export function tileWidths(visible: number, widths: readonly number[], gap: number): number[] | null {
  if (widths.reduce((a, w) => a + w, 0) + gap * (widths.length - 1) <= visible + 1) return null;
  let start = 0;
  let k = 0;
  /* k whole tiles fit when the next one's half still fits after them */
  while (k < widths.length - 1 && start + widths[k]! + gap + widths[k + 1]! / 2 <= visible) start += widths[k++]! + gap;
  const grow = Math.max(0, (visible - start - widths[k]! / 2) / (k + 0.5));
  return widths.map((w) => w + grow);
}

/**
 * Where the tool row scrolls so the open tile keeps `clear` px from both edges. The row snaps each tile's start
 * (less its scroll padding), so a plain target was pulled to the nearest snap point and could leave the tile under
 * the 32 px fade; this picks the snap point itself: the nearest one in the scroll direction that still keeps the
 * clear, or the row's end. Null when the row need not move.
 */
export function revealScroll(tile: { left: number; right: number }, scroll: number, view: number, max: number, snaps: readonly number[], clear: number): number | null {
  const points = [...new Set([0, ...snaps.map((p) => Math.min(max, Math.max(0, p))), max])].sort((a, b) => a - b);
  if (tile.left - clear < scroll) return points.filter((p) => p <= tile.left - clear).pop() ?? 0;
  if (tile.right + clear > scroll + view) return points.find((p) => p >= tile.right + clear - view) ?? max;
  return null;
}
