/** Editor easing curves and durations, split from controls.ts (re-exported there). */

/** Cubic bezier easing like CSS `cubic-bezier()`. */
function bez(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const X = (u: number): number => ((ax * u + bx) * u + cx) * u;
  const Y = (u: number): number => ((ay * u + by) * u + cy) * u;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let lo = 0;
    let hi = 1;
    let u = t;
    for (let i = 0; i < 22; i += 1) {
      u = (lo + hi) / 2;
      if (X(u) < t) lo = u;
      else hi = u;
    }
    return Y(u);
  };
}
export const EASE = { out: bez(0.16, 1, 0.3, 1), std: bez(0.25, 1, 0.5, 1), inout: bez(0.65, 0, 0.35, 1) };
export const DUR = { press: 90, fast: 140, base: 200, slow: 280, image: 320, grid: 400, tau: 325, glideMax: 600 };
