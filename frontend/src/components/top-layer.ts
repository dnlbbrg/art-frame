/**
 * Layers that must never be trapped by a page: sheets, dialogs and the toasts above them. A page may
 * set `container-type`, a transform or containment on any ancestor, and each of those turns into the
 * containing block of a `position: fixed` child (the frame detail did: its picker scrim covered only
 * the detail's own box). The browser's top layer (popover API) has no such ancestor, so these layers
 * live there and place themselves over the panel's own box.
 */

/** Fired on window when a layer entered the top layer; layers that must stay above it raise themselves again. */
export const TOP_LAYER_EVENT = "af-top-layer";

/** Sheet layers in the top layer right now. */
export const topLayers = new Set<HTMLElement>();

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** The popover API is there (every browser Home Assistant supports; not the test DOM). */
export function hasTopLayer(el: HTMLElement): boolean {
  return typeof el.showPopover === "function";
}

/** The outermost shadow host above `el` (the panel element), or null when `el` sits in the document itself. */
export function panelHost(el: Node): Element | null {
  let host: Element | null = null;
  for (let root = el.getRootNode(); root instanceof ShadowRoot; root = root.host.getRootNode()) host = root.host;
  return host;
}

/** The box the panel covers in the viewport; the whole viewport without a panel (or before layout). */
export function panelBox(el: Node): Box {
  const r = panelHost(el)?.getBoundingClientRect();
  if (r && r.width > 0 && r.height > 0) {
    // the part of the panel inside the viewport: a page that scrolls the panel never moves a layer off screen
    const top = Math.max(0, r.top);
    const left = Math.max(0, r.left);
    return { top, left, width: Math.min(r.right, innerWidth) - left, height: Math.min(r.bottom, innerHeight) - top };
  }
  return { top: 0, left: 0, width: innerWidth, height: innerHeight };
}

/** Put `el` (a `popover="manual"` element) on top of everything in the top layer, also when it is already there. */
export function raise(el: HTMLElement): void {
  if (!hasTopLayer(el) || !el.isConnected) return;
  if (el.matches(":popover-open")) el.hidePopover();
  el.showPopover();
}
