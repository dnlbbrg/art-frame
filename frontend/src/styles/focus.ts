import { css, unsafeCSS, type CSSResult } from "lit";

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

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
  const children: Element[] = root instanceof HTMLSlotElement ? root.assignedElements({ flatten: true }) : Array.from(root.children);
  for (const el of children) {
    if (isFocusable(el)) out.push(el as HTMLElement);
    if (el.shadowRoot) deepFocusables(el.shadowRoot, out);
    if (el instanceof HTMLSlotElement) deepFocusables(el, out);
    else if (!el.shadowRoot) deepFocusables(el, out);
  }
  return out;
}

/** Focus the real button inside an `af-button`: `focus()` on the host reaches nothing. A host that has not rendered yet is focused once it has. */
export function focusButton(host: Element | null | undefined): void {
  const go = (): void => host?.shadowRoot?.querySelector<HTMLElement>("button, a")?.focus();
  const ready = (host as { updateComplete?: Promise<unknown> } | null | undefined)?.updateComplete;
  if (ready && !host?.shadowRoot?.querySelector("button, a")) void ready.then(go);
  else go();
}

/** The focused element, looking through nested shadow roots. */
export function deepActiveElement(): HTMLElement | null {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el as HTMLElement | null;
}

/** Whether the element draws the keyboard focus ring right now (the browser's own rule). */
export function showsFocusRing(el: HTMLElement | null): boolean {
  try {
    return !!el?.matches(":focus-visible");
  } catch {
    return true; // an engine without the selector: a ring too many beats a lost one
  }
}

/**
 * Focus without the ring, for a control the person did not reach by keyboard: after typing in a dialog the
 * browser rings whatever gets the focus next, also for a mouse. The next key or leaving the control ends it.
 */
export function focusQuietly(el: HTMLElement): void {
  const { outline, boxShadow } = el.style;
  el.style.outline = "none";
  el.style.boxShadow = "none";
  const end = (): void => {
    el.style.outline = outline;
    el.style.boxShadow = boxShadow;
    el.removeEventListener("blur", end);
    window.removeEventListener("keydown", end, true);
  };
  el.addEventListener("blur", end);
  window.addEventListener("keydown", end, true);
  el.focus({ preventScroll: true });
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
