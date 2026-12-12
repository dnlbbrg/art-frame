import { css, unsafeCSS, type CSSResult } from "lit";

const FOCUSABLE =
  'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

function isFocusable(el: Element): boolean {
  if (!el.matches(FOCUSABLE)) return false;
  if ((el as HTMLButtonElement).disabled) return false;
  if (el.getAttribute("aria-disabled") === "true" && el.tagName !== "BUTTON") return false;
  if ((el as HTMLElement).hidden || el.closest("[hidden]")) return false;
  const style = getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none";
}

/** All keyboard focusable elements below `root`, in tab order, crossing shadow roots and slots. */
export function deepFocusables(root: ParentNode, out: HTMLElement[] = []): HTMLElement[] {
  const children: Element[] =
    root instanceof HTMLSlotElement ? root.assignedElements({ flatten: true }) : Array.from(root.children);
  for (const el of children) {
    if (isFocusable(el)) out.push(el as HTMLElement);
    if (el.shadowRoot) deepFocusables(el.shadowRoot, out);
    if (el instanceof HTMLSlotElement) deepFocusables(el, out);
    else if (!el.shadowRoot) deepFocusables(el, out);
  }
  return out;
}

/** The focused element, looking through nested shadow roots. */
export function deepActiveElement(): HTMLElement | null {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el as HTMLElement | null;
}

/**
 * Focus on a picture (tile, cover, thumbnail): the neutral ring of
 * `--af-picture-focus-ring` on a gap in the surface colour, never the red accent, so a red next to
 * the picture does not bias how its reds and skin read. `selector` is the focusable element, as in
 * `pictureFocus(".tile")`, or `pictureFocus(":host")` when the host itself is the tile. The transparent
 * outline is what forced colours mode draws instead of the shadow.
 */
export function pictureFocus(selector: string): CSSResult {
  const focused = selector === ":host" ? ":host(:focus-visible)" : `${selector}:focus-visible`;
  return css`
    ${unsafeCSS(focused)} {
      outline: var(--af-rule-w) solid transparent;
      outline-offset: var(--af-focus-offset);
      box-shadow: var(--af-picture-focus-ring);
    }
  `;
}
