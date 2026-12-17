import { css, html, nothing, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles } from "../styles/base";
import { SizeController } from "../data/layout";
import { t } from "../i18n";
import "./af-button";
import { emptyStyles } from "./af-empty-styles";

/**
 * Empty state. Tier `page` (default): the whole content area is empty, the statement
 * (headline, lead, text, causes, hint, actions, then `after`) is one group on the page ground, centred in the
 * free area. Real content (pictures, frames with their last image) goes in the `object` slot: from medium up one
 * centred column with the object first (never side by side), narrow headline and text, then the object, then
 * causes and actions (stacked full width). `stack` moves that column near the top at every width. Tier `section`: one sentence in smaller type and
 * at most one small action in the same row. The headline carries `data-headline`. No box, no illustration;
 * the `art` slot takes one quiet glyph and no room while empty.
 */
/** Whether a slot got an element or text that is not blank. */
const filled = (e: Event): boolean => (e.target as HTMLSlotElement).assignedNodes({ flatten: true }).some((n) => n.nodeType === Node.ELEMENT_NODE || (n.textContent ?? "").trim() !== "");

@customElement("af-empty")
export class AfEmpty extends AfElement {
  static override styles = [baseStyles, emptyStyles];

  /** `page`: the whole content area is empty. `section`: one section of a page is empty. */
  @property({ reflect: true }) tier: "page" | "section" = "page";
  @property() headline = "";
  @property() text = "";
  /** A short first line above the text, in the text ink. */
  @property() lead = "";
  /** Object above the statement at every width, centred, near the top of the free area instead of its middle. */
  @property({ type: Boolean, reflect: true }) stack = false;
  /** The state beside other content: statement and actions on the start edge, in the width of the column. */
  @property({ type: Boolean, reflect: true }) start = false;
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
        ${page ? headline : html`<div class="sentence">${headline}${gap}${help}</div>`} ${page && this.lead ? html`<p class="lead">${this.lead}</p>` : nothing}
        ${page ? html`<p class="text" ?hidden=${!this.text && (closing || !this.hasHelp)}>${this.text}${closing ? nothing : html`${gap}${help}`}</p>` : nothing}
        ${
          closing
            ? html`<ol>
                  ${this.causes.map((c) => html`<li>${c}</li>`)}
                </ol>
                <p class="closing" ?hidden=${!this.hasHelp}>${help}</p>`
            : nothing
        }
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
        ${
          this.retryLabel
            ? html`<div class="action">
                <af-button size="sm" icon="rotate" @click=${() => this.dispatchEvent(new CustomEvent("af-retry", { bubbles: true, composed: true }))}>${this.retryLabel}</af-button>
              </div>`
            : nothing
        }
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-empty": AfEmpty;
    "af-inline-error": AfInlineError;
  }
}
