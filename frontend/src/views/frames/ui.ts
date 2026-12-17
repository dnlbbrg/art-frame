/** Small DOM helpers shared by the Frames and Activity elements. */
import { NavigateEvent, type NavMode } from "../../events";

/** Plain left clicks on a link go through the panel router; modified clicks keep the browser's behaviour. */
export function navClick(e: MouseEvent, host: Element, href: string, mode?: NavMode): void {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  host.dispatchEvent(new NavigateEvent(href, mode));
}

/**
 * The scroll container a page fills: the router outlet's layer, or the shell's `main` outside the
 * outlet, found through the shadow roots above `el`.
 */
export function scrollHost(el: Element): HTMLElement | null {
  let node: Element | null = el;
  while (node) {
    const hit = node.closest<HTMLElement>("section.layer[data-key], main");
    if (hit) return hit;
    node = (node.getRootNode() as ShadowRoot).host ?? null;
  }
  return null;
}

/** Copy text to the clipboard; resolves false when the browser refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("pre");
    area.textContent = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    const range = document.createRange();
    range.selectNodeContents(area);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    const ok = document.execCommand("copy");
    selection?.removeAllRanges();
    area.remove();
    return ok;
  }
}
