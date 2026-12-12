/** Pure swipe logic of the wall and the onboarding: settling and rubber band. No DOM, no Lit. */

/* ------------------------------------------------------------------ swipe */

/** Which neighbour a horizontal swipe settles on: `-1` previous, `0` stay, `1` next. */
export function swipeDirection(dx: number, velocity: number, width: number): -1 | 0 | 1 {
  if (width <= 0) return 0;
  const fast = Math.abs(velocity) > 0.45;
  const far = Math.abs(dx) > width * 0.33;
  if (!fast && !far) return 0;
  if (fast && Math.abs(dx) < 12) return 0;
  return dx < 0 ? 1 : -1;
}

/** Rubber band at the ends: the stage follows the finger at 30 % when there is no neighbour. */
export function dragOffset(dx: number, hasPrev: boolean, hasNext: boolean): number {
  if ((dx > 0 && !hasPrev) || (dx < 0 && !hasNext)) return dx * 0.3;
  return dx;
}

/** Index after a swipe, clamped to the list. */
export function stepIndex(index: number, dir: -1 | 0 | 1, count: number): number {
  return Math.min(count - 1, Math.max(0, index + dir));
}
