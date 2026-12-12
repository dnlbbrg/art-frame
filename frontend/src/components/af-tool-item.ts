import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles } from "../styles/base";

/**
 * A tool of the editor's second console level: an icon (the `icon` slot) over a one-line
 * label. The host is the tab: it carries `role="tab"`, `aria-selected` follows `selected`, Enter and Space click it.
 * The open tool is ink and bold with the ink mark under the word only (no box behind it); `changed` draws a small
 * dot on the icon's corner that takes no width; `warn` tints the icon. The mark's width scales with
 * `--af-tool-mark-scale` (0 folds it away while the control below is folded); `--af-tool-min-w` and
 * `--af-tool-pad` let a narrow row take narrower tiles. The host sets `aria-label` (the label plus the value).
 */
@customElement("af-tool-item")
export class AfToolItem extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        position: relative;
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: var(--af-space-1);
        min-width: var(--af-tool-min-w, calc(var(--af-space-10) * 2));
        height: var(--af-row-h);
        padding: 0 var(--af-tool-pad, var(--af-space-2));
        border-radius: var(--af-radius-sm);
        color: var(--af-text-2);
        white-space: nowrap;
        cursor: pointer;
        scroll-snap-align: start;
        transition: color var(--af-dur-fast);
        -webkit-tap-highlight-color: transparent;
      }
      @media (hover: hover) {
        :host(:hover) {
          color: var(--af-text);
        }
      }
      :host([selected]) {
        color: var(--af-text);
      }
      :host([warn]) .glyph {
        color: var(--af-warning-text);
      }
      /* a clear inset ring: the row clips anything outside */
      :host(:focus-visible) {
        outline: var(--af-rule-w) solid var(--af-focus);
        outline-offset: calc(-1 * var(--af-space-1));
      }
      .glyph {
        display: inline-flex;
      }
      .lbl {
        position: relative;
        font: var(--af-type-meta);
        font-weight: var(--af-weight-medium);
      }
      :host([selected]) .lbl {
        font-weight: var(--af-weight-strong);
      }
      .lbl::after {
        content: "";
        position: absolute;
        inset: auto 0 calc(-1 * var(--af-space-1)) 0;
        height: var(--af-rule-w);
        background: var(--af-selected-rule);
        transform: scaleX(0);
        transform-origin: left;
        transition: transform var(--af-dur-base) var(--af-ease-inout);
      }
      :host([selected]) .lbl::after {
        transform: scaleX(var(--af-tool-mark-scale, 1));
      }
      /* reduced motion: the transforms jump, colour and opacity still ease */
      @media (prefers-reduced-motion: reduce) {
        .lbl::after {
          transition: none;
        }
      }
      .dot {
        position: absolute;
        top: var(--af-space-1);
        left: calc(50% + var(--af-space-2));
        width: var(--af-space-2);
        height: var(--af-space-2);
        border-radius: var(--af-radius-round);
        background: var(--af-text-2);
        pointer-events: none;
      }
    `,
  ];

  @property() label = "";
  @property({ type: Boolean, reflect: true }) selected = false;
  @property({ type: Boolean, reflect: true }) changed = false;
  @property({ type: Boolean, reflect: true }) warn = false;

  override connectedCallback(): void {
    super.connectedCallback();
    this.setAttribute("role", "tab");
    this.addEventListener("keydown", this.onKey);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("keydown", this.onKey);
  }

  private onKey = (e: KeyboardEvent): void => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    this.click();
  };

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("selected")) this.setAttribute("aria-selected", String(this.selected));
  }

  override render(): TemplateResult {
    return html`<span class="glyph"><slot name="icon"></slot></span>${this.changed ? html`<i class="dot" aria-hidden="true"></i>` : nothing}<span class="lbl">${this.label}</span>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-tool-item": AfToolItem;
  }
}
