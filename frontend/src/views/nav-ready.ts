/**
 * Helpers for views that live in a layer of `af-router-outlet`.
 */

/** The outlet layer a view sits in (its scroller); null outside the outlet. */
export function layerOf(el: Element): HTMLElement | null {
  return el.closest<HTMLElement>("section.layer");
}

/**
 * Find an element of the shell (for example `af-dock`) from inside a view: walks out through the
 * shadow roots until one of them contains a match.
 */
export function shellQuery<T extends Element = Element>(el: Element, selector: string): T | null {
  let root: Node = el.getRootNode();
  for (let i = 0; i < 8 && root; i += 1) {
    const hit = (root as ParentNode).querySelector?.<T & Element>(selector);
    if (hit) return hit as T;
    const host = (root as ShadowRoot).host;
    if (!host) return null;
    root = host.getRootNode();
  }
  return null;
}
