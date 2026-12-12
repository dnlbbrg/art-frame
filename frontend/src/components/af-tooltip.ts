import { computePosition, flip, offset, shift } from "@floating-ui/dom";
import { css, html, nothing, type TemplateResult } from "lit";
import { property, query, state } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles } from "../styles/base";
import { hasTopLayer, panelHost } from "./top-layer";

let lastHidden = 0;
/** True while a navigation key (Tab, arrows, Home, End) moves focus: the focus event follows the keydown in the same task. */
let keyNav = false;
if (typeof document !== "undefined") {
  document.addEventListener(
    "keydown",
    (e) => {
      keyNav = e.key === "Tab" || e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End";
      if (keyNav) setTimeout(() => (keyNav = false), 0);
    },
    true,
  );
}

/** Bottom edge (viewport px) of the shell's top bar above `el`, 0 without one (focus mode, outside a panel). */
export function chromeBottom(el: Element): number {
  const bar = panelHost(el)?.shadowRoot?.querySelector("af-toolbar");
  return bar ? Math.max(0, bar.getBoundingClientRect().bottom) : 0;
}
const finePointer = (): boolean => typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;

/**
 * Tooltip: desktop only, opacity only, 500 ms hover delay (none when moving
 * between tooltipped items within 300 ms). Wrap the trigger in the default slot. It only repeats
 * what the trigger already says through aria-label.
 */
@customElement("af-tooltip")
export class AfTooltip extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: inline-flex;
      }
      /* the tip lives in the browser's top layer (a manual popover): a page's stacking context or
         the shell's toolbar never hides it; the popover defaults (centred, bordered) are reset here */
      .tip {
        position: fixed;
        z-index: var(--af-z-tooltip);
        inset: 0 auto auto 0;
        margin: 0;
        max-width: var(--af-tooltip-max);
        overflow: visible;
        padding: var(--af-space-1) var(--af-space-2);
        border: 0;
        border-radius: var(--af-radius-sm);
        background: var(--af-surface-inverse);
        color: var(--af-text-on-inverse);
        font: var(--af-type-meta);
        box-shadow: var(--af-shadow-float);
        pointer-events: none;
        opacity: 0;
        transition: opacity var(--af-dur-fast) var(--af-ease-out);
      }
      .tip.on {
        opacity: 1;
      }
      kbd {
        margin-left: var(--af-space-2);
        font: inherit;
        opacity: var(--af-dim-stale);
      }
    `,
  ];

  @property() text = "";
  @property() shortcut = "";
  @state() private shown = false;
  @query(".tip") private tip?: HTMLElement;
  private timer = 0;

  private show = (immediate = false): void => {
    if (!this.text || !finePointer()) return;
    window.clearTimeout(this.timer);
    const wait = immediate || Date.now() - lastHidden < 300 ? 0 : 500;
    this.timer = window.setTimeout(async () => {
      this.shown = true;
      await this.updateComplete;
      const tip = this.tip;
      if (!tip) return;
      if (hasTopLayer(tip) && !tip.matches(":popover-open")) tip.showPopover();
      const { x, y } = await computePosition(this, tip, {
        strategy: "fixed",
        placement: "top",
        // above its trigger unless that would lie over the shell's top bar: then below it
        middleware: [offset(8), flip({ padding: { top: chromeBottom(this) + 8 } }), shift({ padding: 8 })],
      });
      tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      tip.classList.add("on");
    }, wait);
  };

  private hide = (): void => {
    window.clearTimeout(this.timer);
    if (this.shown) lastHidden = Date.now();
    this.shown = false;
  };

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("pointerenter", this.onEnter);
    this.addEventListener("pointerleave", this.hide);
    this.addEventListener("pointerdown", this.hide);
    this.addEventListener("focusin", this.onFocus);
    this.addEventListener("focusout", this.hide);
    this.addEventListener("keydown", this.onKey);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearTimeout(this.timer);
    this.removeEventListener("pointerenter", this.onEnter);
    this.removeEventListener("pointerleave", this.hide);
    this.removeEventListener("pointerdown", this.hide);
    this.removeEventListener("focusin", this.onFocus);
    this.removeEventListener("focusout", this.hide);
    this.removeEventListener("keydown", this.onKey);
  }
  private onEnter = (e: PointerEvent): void => {
    if (e.pointerType === "mouse") this.show();
  };
  private onFocus = (e: FocusEvent): void => {
    // keyboard focus only: never after a mouse press and never for focus a script moves (a dialog's first control)
    const target = e.composedPath()[0];
    if (keyNav && target instanceof Element && target.matches(":focus-visible")) this.show(true);
  };
  private onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape") this.hide();
  };

  override render(): TemplateResult {
    return html`<slot></slot>${this.shown
        ? html`<span class="tip" popover="manual" role="presentation">${this.text}${this.shortcut ? html`<kbd>${this.shortcut}</kbd>` : nothing}</span>`
        : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-tooltip": AfTooltip;
  }
}
