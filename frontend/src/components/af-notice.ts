import { css, html, nothing, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles, swatchStyles } from "../styles/base";
import { SizeController } from "../data/layout";
import type { HelpKey } from "../data/help";
import "./af-help";

export type NoticeTone = "danger" | "warning" | "neutral" | "ok";

/**
 * Notice (tier notice): a lasting condition beside content. A status square in the tone,
 * the sentence, one detail line, a guide mark (the `help` property) that ends the sentence inline and, in the default slot, one small action (beside the sentence, under it when the
 * sentence would fall below `--af-wrap-basis`, and always on a phone). No fill, no border box. A rejection
 * (`rule`) draws a 2 px danger rule above it. Neither `af-banner` (app wide, a bar with a fill that pushes the
 * page down) nor `af-inline-error` (an error only, always with a retry) says this.
 */
@customElement("af-notice")
export class AfNotice extends AfElement {
  static override styles = [
    baseStyles,
    swatchStyles,
    css`
      :host {
        --tone: var(--af-text-2);
        display: flex;
        align-items: flex-start;
        gap: var(--af-space-3);
        padding: var(--af-space-3) 0;
      }
      :host([tone="danger"]) {
        --tone: var(--af-danger);
      }
      :host([tone="warning"]) {
        --tone: var(--af-warning);
      }
      :host([tone="ok"]) {
        --tone: var(--af-success);
      }
      :host([tone="neutral"]) {
        --tone: var(--af-offline);
      }
      :host([rule]) {
        border-top: var(--af-rule-w) solid var(--af-danger);
        padding-top: var(--af-space-4);
      }
      .swatch {
        --swatch: var(--tone);
        margin-top: var(--af-space-2);
      }
      /* the sentence and its action share a row while the sentence keeps the wrap basis; narrower (a phone),
         the action wraps under the sentence instead of squeezing it into a column */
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
      .sentence {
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
      /* without an action the row takes no room: the slot itself is a child, so :has(*) cannot tell, the slotchange does */
      .action[hidden] {
        display: none;
      }
      /* a phone: the action always takes its own row under the sentence, starting where the sentence starts, so
         the sentence keeps the full width instead of breaking after nearly every word */
      :host([size="narrow"]) .action {
        flex-basis: 100%;
      }
    `,
  ];

  @property({ reflect: true }) tone: NoticeTone = "neutral";
  @property() text = "";
  @property() detail = "";
  /** Guide topic: one help mark inline after the sentence's last word (never a loose item beside an action). */
  @property() help: HelpKey | "" = "";
  /** A rejection: a 2 px danger rule above the notice. */
  @property({ type: Boolean, reflect: true }) rule = false;
  private readonly size = new SizeController(this);
  /** Whether a view slotted an action (text that is only white space does not count). */
  @state() private hasAction = false;

  override render(): TemplateResult {
    this.setAttribute("size", this.size.value);
    return html`<span class="swatch" aria-hidden="true"></span>
      <div class="body">
        <div class="text" role=${this.tone === "danger" ? "alert" : "status"}>
          <div class="sentence">${this.text}${this.help ? html`  <af-help topic=${this.help}></af-help>` : nothing}</div>
          ${this.detail ? html`<div class="detail">${this.detail}</div>` : nothing}
        </div>
        <div class="action" ?hidden=${!this.hasAction}>
          <slot
            @slotchange=${(e: Event) =>
              (this.hasAction = (e.target as HTMLSlotElement).assignedNodes({ flatten: true }).some((n) => n.nodeType === Node.ELEMENT_NODE || (n.textContent ?? "").trim() !== ""))}
          ></slot>
        </div>
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-notice": AfNotice;
  }
}
