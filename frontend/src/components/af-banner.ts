import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles, swatchStyles } from "../styles/base";
import "./af-icon";

/** Fired on window when an open banner appeared, moved, resized or went away. */
export const BANNER_EVENT = "af-banner-change";

const shown = new Set<AfBanner>();

/**
 * The lowest bottom edge (viewport px) of the open banners, 0 without one. Sheets and dialogs keep
 * their panel below it, and their scrim leaves it undimmed: a connection state is always read in
 * full ("Verbindung zu Home Assistant unterbrochen. Neuer Versuch läuft.").
 */
export function bannerBottom(): number {
  let bottom = 0;
  for (const b of shown) bottom = Math.max(bottom, b.getBoundingClientRect().bottom);
  return bottom;
}

/** Whether `b` is what a person sees at its centre (no full-screen view painted over it). */
function inSight(b: AfBanner): boolean {
  const r = b.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const first = typeof document.elementFromPoint === "function" ? document.elementFromPoint(x, y) : null;
  // no hit test (test DOM) or nothing there: count the banner as seen
  if (!first) return true;
  let hit: Element = first;
  // down through the shadow roots to the element actually painted there
  for (;;) {
    const root: ShadowRoot | null = hit.shadowRoot;
    const inner: Element | null = root && typeof root.elementFromPoint === "function" ? root.elementFromPoint(x, y) : null;
    if (!inner || inner === hit) break;
    hit = inner;
  }
  for (let n: Node | null = hit; n; n = (n as Element).assignedSlot ?? n.parentNode ?? (n as ShadowRoot).host ?? null) if (n === b) return true;
  return false;
}

/**
 * The highest top edge (viewport px) of the open banners a person can see, null when none is in
 * sight (none open, or a full-screen view such as the library viewer lies over it). The caller
 * takes its own layers out of the hit test first.
 */
export function bannerTopInSight(): number | null {
  let top = Infinity;
  for (const b of shown) if (inSight(b)) top = Math.min(top, b.getBoundingClientRect().top);
  return Number.isFinite(top) ? top : null;
}

/**
 * Global banner: 40 px minimum, the 8 px state swatch before the text as on
 * every status line, one text, one optional action in the `action` slot. Height disclosure through
 * grid rows (never animating height itself).
 */
@customElement("af-banner")
export class AfBanner extends AfElement {
  static override styles = [
    baseStyles,
    swatchStyles,
    css`
      :host {
        display: grid;
        grid-template-rows: 0fr;
        transition: grid-template-rows var(--af-dur-base) var(--af-ease-out);
      }
      :host([open]) {
        grid-template-rows: 1fr;
      }
      /* reduced motion: the transforms jump, colour and opacity still ease */
      @media (prefers-reduced-motion: reduce) {
        :host {
          transition: none;
        }
      }
      .clip {
        overflow: hidden;
        min-height: 0;
      }
      .bar {
        display: flex;
        align-items: center;
        gap: var(--af-space-4);
        min-height: var(--af-field-h);
        padding: var(--af-space-2) var(--af-gutter);
        background: var(--af-surface-raised);
        border-bottom: var(--af-border);
        font: var(--af-type-ui);
      }
      .swatch {
        --swatch: var(--tone);
        margin-right: var(--af-space-2);
      }
      .text {
        flex: 1;
        min-width: 0;
        text-wrap: pretty;
      }
      :host([tone="red"]) {
        --tone: var(--af-danger);
      }
      :host([tone="yellow"]) {
        --tone: var(--af-warning);
      }
      :host([tone="accent"]) {
        --tone: var(--af-accent);
      }
      /* inline: in the flow of the page, no bar, a leading icon in the tone colour (Look v3: no blue info) */
      :host([variant="inline"]) {
        display: block;
      }
      :host([variant="inline"]) .bar {
        min-height: 0;
        padding: var(--af-space-2) 0;
        background: none;
        border: 0;
        gap: var(--af-space-2);
        color: var(--af-text-2);
        font: var(--af-type-meta);
      }
      :host([variant="inline"]) af-icon {
        --af-icon-px: var(--af-icon-sm);
        flex: none;
        color: var(--tone);
      }
      :host([tone="neutral"]) {
        --tone: var(--af-text-2);
      }
      /* the help icon at the end of the action hangs by its inset: its glyph meets the page's right edge, below the
         page header's help icon */
      ::slotted(af-help) {
        margin-inline-end: var(--af-help-hang);
      }
      /* narrow: the sentence takes the first row, the action and its help icon share the next one, the icon at its end
         (where the help of a narrow page sits); the action stands with its box on the edge */
      :host([size="narrow"]) .bar {
        flex-wrap: wrap;
        gap: var(--af-space-2);
      }
      :host([size="narrow"]) ::slotted(af-help) {
        margin-inline-start: auto;
      }
      :host([size="narrow"]) .text {
        flex: 1 0 100%;
      }
    `,
  ];

  @property({ type: Boolean, reflect: true }) open = false;
  @property({ reflect: true }) tone: "yellow" | "red" | "accent" | "neutral" = "yellow";
  /** `inline` sits in the flow of the page without a bar and shows `icon` instead of the state square. */
  @property({ reflect: true }) variant: "global" | "inline" = "global";
  @property() icon = "";
  @property() text = "";
  @property({ type: Boolean }) assertive = false;
  private observer?: ResizeObserver;

  private track(): void {
    const on = this.open && this.isConnected;
    if (on === shown.has(this)) return;
    if (on) {
      shown.add(this);
      if (typeof ResizeObserver === "function") {
        this.observer = new ResizeObserver(() => window.dispatchEvent(new Event(BANNER_EVENT)));
        this.observer.observe(this);
      }
    } else {
      shown.delete(this);
      this.observer?.disconnect();
      this.observer = undefined;
    }
    window.dispatchEvent(new Event(BANNER_EVENT));
  }

  protected override updated(): void {
    this.track();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.track();
  }

  override render(): TemplateResult {
    return html`<div class="clip">
      ${
        this.open || this.text
          ? html`<div class="bar" role=${this.tone === "red" || this.assertive ? "alert" : "status"}>
              ${this.variant === "inline" && this.icon ? html`<af-icon name=${this.icon}></af-icon>` : nothing}
              <span class="text">${this.variant === "inline" ? nothing : html`<span class="swatch" aria-hidden="true"></span>`}${this.text}</span><slot name="action"></slot>
            </div>`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-banner": AfBanner;
  }
}
