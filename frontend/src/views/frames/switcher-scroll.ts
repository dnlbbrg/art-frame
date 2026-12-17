/**
 * The switcher's fade marks the edge that has more frames to scroll to.
 * shortcut: set on scroll and when a frame opens, not on a resize; observe the strip if a resized window shows a stale fade.
 */
export function fadeEdges(strip: HTMLElement): void {
  strip.classList.toggle("fade-start", strip.scrollLeft > 0);
  strip.classList.toggle("fade-end", strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1);
}

/** Scroll the switcher so the open frame's mini is in view, then set the fades. */
export function showCurrent(strip: HTMLElement): void {
  const current = strip.querySelector<HTMLElement>("[aria-current=page]");
  if (current) {
    const s = strip.getBoundingClientRect();
    const c = current.getBoundingClientRect();
    if (c.left < s.left) strip.scrollLeft += c.left - s.left;
    else if (c.right > s.right) strip.scrollLeft += c.right - s.right;
  }
  fadeEdges(strip);
}
