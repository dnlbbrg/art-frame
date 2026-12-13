import { css, html, nothing, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles } from "../styles/base";
import { SizeController } from "../data/layout";
import { t } from "../i18n";
import "./af-button";

/**
 * Empty state. Tier `page` (default): the whole content area is empty, the statement
 * (headline, lead, text, causes, hint, actions, then `after`) is one group on the page ground, centred in the
 * free area. Real content (pictures, frames with their last image) goes in the `object` slot: wide side by
 * side with the statement, medium one centred column with the object first, narrow headline and text, then
 * the object, then causes and actions (stacked full width). `stack` puts the object on top at every width. Tier `section`: one sentence in smaller type and
 * at most one small action in the same row. The headline carries `data-headline`. No box, no illustration;
 * the `art` slot takes one quiet glyph and no room while empty.
 */
/** Whether a slot got an element or text that is not blank. */
const filled = (e: Event): boolean =>
  (e.target as HTMLSlotElement).assignedNodes({ flatten: true }).some((n) => n.nodeType === Node.ELEMENT_NODE || (n.textContent ?? "").trim() !== "");

@customElement("af-empty")
export class AfEmpty extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: grid;
        min-height: 100%;
        /* a page state on the screen edge brings its own gutter (attribute edge: its parent has no inline padding, as in the
           editor, the engine or an unknown frame), so its headline and button never touch the edge; one inside a
           padded parent adds none. --af-empty-inline overrides both (the outlet's padded column and a sheet body: 0) */
        padding: var(--af-space-8) var(--af-empty-inline, 0px);
        grid-template-columns: minmax(0, max-content);
        align-content: safe center;
        justify-content: safe center;
        animation: fade var(--af-dur-fast) var(--af-ease-out) both;
      }
      :host([edge]) {
        padding-inline: var(--af-empty-inline, var(--af-gutter));
      }
      :host([tier="section"]) {
        display: block;
        min-height: 0;
        padding: var(--af-space-4) 0;
      }
      .group {
        display: flex;
        align-items: center;
        gap: var(--af-object-gap);
        min-width: 0;
      }
      .object {
        flex: none;
      }
      .object:not(.has) {
        display: none;
      }
      .statement {
        display: flex;
        flex-direction: column;
        /* a fixed width, not the text's own: every page state starts on the same x, whatever the length of its
           text (the grid column below shrinks it when the area is narrower) */
        flex: 0 1 auto;
        width: var(--af-statement-max);
        min-width: 0;
        max-width: var(--af-statement-max);
      }
      .art {
        margin-bottom: var(--af-space-4);
        color: var(--af-text-3);
      }
      .art[hidden] {
        display: none;
      }
      h2 {
        margin: 0 0 var(--af-space-2);
        font: var(--af-type-feature);
        text-wrap: balance;
      }
      p {
        margin: 0;
        font: var(--af-type-body);
        color: var(--af-text-2);
        text-wrap: pretty;
      }
      p.lead {
        color: var(--af-text);
        margin-bottom: var(--af-space-2);
      }
      p.closing {
        margin-top: var(--af-space-3);
      }
      ol {
        margin: var(--af-space-4) 0 0;
        padding-left: var(--af-space-6);
        font: var(--af-type-body);
        color: var(--af-text-2);
      }
      li + li {
        margin-top: var(--af-space-1);
      }
      .hint {
        margin-top: var(--af-space-3);
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--af-space-2);
        margin-top: var(--af-space-6);
      }
      .after {
        margin-top: var(--af-space-8);
      }
      /* medium: one centred column, the object first */
      :host([size="medium"]) .group,
      :host([size="narrow"]) .group {
        flex-direction: column;
        align-items: stretch;
      }
      /* medium: the statement keeps its own height, so a short state does not stretch into empty area */
      :host([size="medium"]) .statement {
        flex: 0 1 auto;
      }
      :host([size="medium"]) .object {
        align-self: center;
      }
      /* narrow: the statement's children join the group in the reading order headline, text, object, causes, actions */
      :host([size="narrow"]) .group {
        gap: 0;
      }
      :host([size="narrow"]) .statement {
        display: contents;
      }
      :host([size="narrow"]) h2,
      :host([size="narrow"]) .lead,
      :host([size="narrow"]) .text {
        order: 1;
      }
      :host([size="narrow"]) .object {
        order: 2;
        align-self: center;
        margin-block: var(--af-object-gap);
      }
      :host([size="narrow"]) ol,
      :host([size="narrow"]) .closing,
      :host([size="narrow"]) .hint {
        order: 3;
      }
      :host([size="narrow"]) .actions {
        order: 4;
        flex-direction: column;
        align-items: stretch;
      }
      :host([size="narrow"]) .after {
        order: 5;
      }
      :host([size="narrow"]) .actions ::slotted(*) {
        display: flex;
        width: 100%;
        min-height: var(--af-target-min);
      }
      /* stack: the object above the statement at every width, one centred column near the top of the free area */
      :host([stack]) {
        align-content: start;
        padding-top: var(--af-space-16);
      }
      :host([stack][size="narrow"]) {
        padding-top: var(--af-space-6);
      }
      :host([stack]) .group {
        flex-direction: column;
        align-items: stretch;
        gap: 0;
        text-align: center;
      }
      :host([stack]) .statement {
        flex: none;
        align-self: center;
      }
      :host([stack]) .object {
        order: 0;
        align-self: center;
        margin: 0 0 var(--af-space-10);
      }
      :host([stack]) p {
        text-wrap: balance;
      }
      :host([stack]) .actions {
        justify-content: center;
      }
      :host([stack]) .after {
        margin-top: var(--af-space-4);
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      /* section: one sentence and its actions in the same row; actions that do not fit move under the sentence, never past the edge */
      :host([tier="section"]) .group {
        flex-direction: row;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-start;
        gap: var(--af-space-4);
      }
      /* section at narrow: the sentence, then the full width actions below it (a row would push 44 px buttons off the edge) */
      :host([tier="section"][size="narrow"]) .group {
        flex-direction: column;
        align-items: stretch;
        gap: var(--af-space-3);
      }
      :host([tier="section"]) .statement {
        display: contents;
      }
      /* the sentence and its guide link share one block that carries the type; the heading holds only the headline */
      :host([tier="section"]) .sentence {
        font: var(--af-type-ui);
        color: var(--af-text-2);
      }
      :host([tier="section"]) h2 {
        display: inline;
        margin: 0;
        font: inherit;
        color: inherit;
      }
      :host([tier="section"]) .actions {
        margin-top: 0;
        flex: 0 1 auto;
        min-width: 0;
      }
      @keyframes fade {
        from {
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        :host {
          animation-duration: var(--af-dur-base);
        }
      }
    `,
  ];

  /** `page`: the whole content area is empty. `section`: one section of a page is empty. */
  @property({ reflect: true }) tier: "page" | "section" = "page";
  @property() headline = "";
  @property() text = "";
  /** A short first line above the text, in the text ink. */
  @property() lead = "";
  /** Object above the statement at every width, centred, near the top of the free area instead of its middle. */
  @property({ type: Boolean, reflect: true }) stack = false;
  /** Likely causes, an ordered list after the text. */
  @property({ attribute: false }) causes: string[] = [];
  /** One meta line under the causes. */
  @property() hint = "";
  /** Whether a view slotted a glyph into `art`. */
  @state() private hasArt = false;
  /** Whether real content stands in the `object` slot. */
  @state() private hasObject = false;
  /** Whether a view slotted actions, an `after` part or a guide link: an empty row would still add its gap and margin (`:has(*)` cannot tell, the slot is a child). */
  @state() private hasActions = false;
  @state() private hasAfter = false;
  @state() private hasHelp = false;
  private readonly size = new SizeController(this);

  /** Whether the parent leaves the inline gutter to this state (no inline padding of its own); after every render, as a size change renders. */
  override updated(): void {
    const parent = this.parentElement ?? ((this.getRootNode() as ShadowRoot).host as HTMLElement | undefined);
    let edge = false;
    if (this.tier !== "section" && parent) {
      const cs = getComputedStyle(parent);
      edge = (parseFloat(cs.paddingLeft) || 0) === 0 && (parseFloat(cs.paddingRight) || 0) === 0;
    }
    this.toggleAttribute("edge", edge);
  }

  private onArt(e: Event): void {
    this.hasArt = (e.target as HTMLSlotElement).assignedElements().length > 0;
  }

  private onObject(e: Event): void {
    this.hasObject = (e.target as HTMLSlotElement).assignedElements().length > 0;
  }

  override render(): TemplateResult {
    this.setAttribute("size", this.size.value);
    const page = this.tier !== "section";
    // a guide link (af-help text, slot="help") follows the sentence inline and inherits its type: one rule for every empty state
    const help = html`<slot name="help" @slotchange=${(e: Event) => (this.hasHelp = filled(e))}></slot>`;
    const gap = this.hasHelp ? " " : nothing;
    // a lead-in that ends in a colon must not be interrupted: with causes the link follows the list, as its own closing line
    const closing = page && this.causes.length > 0;
    const headline = html`<h2 data-headline>${this.headline || t("empty.default")}</h2>`;
    return html`<div class="group">
      <div class="object ${this.hasObject ? "has" : ""}"><slot name="object" @slotchange=${this.onObject}></slot></div>
      <div class="statement">
        <div class="art" ?hidden=${!this.hasArt}><slot name="art" @slotchange=${this.onArt}></slot></div>
        ${page ? headline : html`<div class="sentence">${headline}${gap}${help}</div>`}
        ${page && this.lead ? html`<p class="lead">${this.lead}</p>` : nothing}
        ${page ? html`<p class="text" ?hidden=${!this.text && (closing || !this.hasHelp)}>${this.text}${closing ? nothing : html`${gap}${help}`}</p>` : nothing}
        ${closing ? html`<ol>${this.causes.map((c) => html`<li>${c}</li>`)}</ol><p class="closing" ?hidden=${!this.hasHelp}>${help}</p>` : nothing}
        ${page && this.hint ? html`<div class="hint">${this.hint}</div>` : nothing}
        <div class="actions" ?hidden=${!this.hasActions}><slot @slotchange=${(e: Event) => (this.hasActions = filled(e))}></slot></div>
        <div class="after" ?hidden=${!this.hasAfter}><slot name="after" @slotchange=${(e: Event) => (this.hasAfter = filled(e))}></slot></div>
      </div>
    </div>`;
  }
}

/**
 * Inline error: swatch, optional headline, message, detail and a retry action. Never a red box.
 * The same layout as `af-notice`: the retry sits beside the text while the text keeps `--af-wrap-basis`, under it
 * otherwise and always on a phone, starting where the text starts.
 */
@customElement("af-inline-error")
export class AfInlineError extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: flex;
        align-items: flex-start;
        gap: var(--af-space-3);
        padding: var(--af-space-3) 0;
      }
      .swatch {
        flex: none;
        width: var(--af-mark);
        height: var(--af-mark);
        margin-top: var(--af-space-2);
        background: var(--af-danger);
      }
      .body {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: var(--af-space-2) var(--af-space-3);
      }
      .text {
        flex: 1 1 var(--af-wrap-basis);
        min-width: 0;
      }
      .headline {
        font: var(--af-type-ui-strong);
      }
      .message {
        font: var(--af-type-ui);
        text-wrap: pretty;
      }
      .detail {
        margin-top: var(--af-space-1);
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      .action {
        flex: none;
      }
      :host([size="narrow"]) .action {
        flex-basis: 100%;
      }
    `,
  ];

  /** Optional line above the message. */
  @property() headline = "";
  @property() message = "";
  @property() detail = "";
  /** Label of the retry action; empty hides it. */
  @property({ attribute: "retry-label" }) retryLabel = t("action.retry");
  private readonly size = new SizeController(this);

  override render(): TemplateResult {
    this.setAttribute("size", this.size.value);
    return html`<span class="swatch" aria-hidden="true"></span>
      <div class="body">
        <div class="text" role="alert">
          ${this.headline ? html`<div class="headline">${this.headline}</div>` : nothing}
          <div class="message">${this.message || t("error.inline")}</div>
          ${this.detail ? html`<div class="detail">${this.detail}</div>` : nothing}
        </div>
        ${this.retryLabel
          ? html`<div class="action">
              <af-button size="sm" icon="rotate" @click=${() => this.dispatchEvent(new CustomEvent("af-retry", { bubbles: true, composed: true }))}
                >${this.retryLabel}</af-button
              >
            </div>`
          : nothing}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-empty": AfEmpty;
    "af-inline-error": AfInlineError;
  }
}
