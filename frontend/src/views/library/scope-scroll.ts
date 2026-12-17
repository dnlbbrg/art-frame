/**
 * Scroll position for a scope that comes back: where it was, but never inside the page header
 * (a half cut title), which snaps to the top.
 */
export function clampScopeScroll(saved: number, headerEnd: number): number {
  const top = Math.max(0, Math.round(saved));
  return top > 0 && top < headerEnd ? 0 : top;
}
