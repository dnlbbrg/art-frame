import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { SizeController } from "../data/layout";
import { AfElement, baseStyles } from "../styles/base";

/**
 * Page header: the page title on the left, one fact line under it
 * only when it carries information, actions right-aligned on the title's baseline, then the one help mark (slot `help`) at the very end. On narrow the
 * title lives in the toolbar: the heading stays for screen readers and the fact line shows only
 * when it reports a problem (`problem`).
 */
@customElement("af-page-header")
export class AfPageHeader extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: var(--af-space-6);
        margin-bottom: var(--af-head-gap);
      }
      h1 {
        margin: 0;
        font: var(--af-type-page);
        text-wrap: balance;
      }
      .fact {
        margin-top: var(--af-space-1);
        color: var(--af-text-2);
        font: var(--af-type-body);
        text-wrap: balance;
      }
      .actions {
        display: flex;
        flex: none;
        align-items: center;
        gap: var(--af-space-2);
      }
      /* the help mark has one place on every page: the end of the title row, after the actions */
      .end {
        display: flex;
        flex: none;
        align-items: center;
        gap: var(--af-space-2);
      }
      /* the last icon hangs by its inset: its glyph meets the page's right edge, like the app bar's last icon */
      ::slotted(af-help) {
        margin-inline-end: var(--af-help-hang);
      }
      ::slotted(af-icon-button:last-child) {
        margin-inline-end: var(--af-glyph-hang);
      }
      :host([narrow]) {
        margin-bottom: var(--af-space-4);
      }
      :host([narrow]) h1 {
        position: absolute;
        width: var(--af-line-w);
        height: var(--af-line-w);
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    `,
  ];

  @property() heading = "";
  @property() fact = "";
  /** The fact reports a problem: shown on narrow too. */
  @property({ type: Boolean }) problem = false;
  private readonly size = new SizeController(this);

  override render(): TemplateResult | typeof nothing {
    const narrow = this.size.value === "narrow";
    this.toggleAttribute("narrow", narrow);
    const showFact = this.fact && (!narrow || this.problem);
    if (narrow && !showFact) {
      return html`<h1>${this.heading}</h1>`;
    }
    return html`<div>
        <h1>${this.heading}</h1>
        ${showFact ? html`<div class="fact">${this.fact}</div>` : nothing}
      </div>
      <div class="end">
        <div class="actions"><slot></slot></div>
        <slot name="help"></slot>
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-page-header": AfPageHeader;
  }
}
