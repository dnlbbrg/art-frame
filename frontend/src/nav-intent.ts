/**
 * Intent prefetch: a pointer resting on a link for --af-nav-dwell, a press
 * or keyboard focus emits `af-prefetch` with the href, and the shell loads that page's chunk, so
 * the page change rarely waits for the network.
 */
import { DUR } from "./styles/motion";

/** Event handlers for a link-like element: spread them onto the element's template. */

/** Emit `af-prefetch` for `href` from `el` at once (pointerdown, focus). */
export function prefetchNow(el: Element, href: string): void {
  el.dispatchEvent(new CustomEvent("af-prefetch", { detail: href, bubbles: true, composed: true }));
}

let dwell = 0;
/** Pointer entered a link: prefetch after the dwell unless it leaves first. */
export function prefetchDwell(el: Element, href: string): void {
  window.clearTimeout(dwell);
  dwell = window.setTimeout(() => prefetchNow(el, href), DUR.dwell);
}
/** Pointer left a link before the dwell ended. */
export function prefetchCancel(): void {
  window.clearTimeout(dwell);
  dwell = 0;
}
