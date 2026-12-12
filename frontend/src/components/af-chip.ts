import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles, swatchStyles } from "../styles/base";
import "./af-icon";

/**
 * A state label on a surface or on a picture: square corners, caption type, one
 * line. `mark` puts the status square of the tone before the word ("square plus word", never a pill);
 * `icon` puts a glyph there instead. `on-image` draws it on the picture plate.
 * `<af-chip tone="neutral" icon="lock">Gesperrt</af-chip>`
 */
@customElement("af-chip")
export class AfChip extends AfElement {
  static override styles = [
    baseStyles,
    swatchStyles,
    css`
      :host {
        display: inline-flex;
        align-items: center;
        gap: var(--af-space-1);
        max-width: 100%;
        height: var(--af-chip-height);
        padding: 0 calc(var(--af-space-1) + var(--af-space-0));
        border-radius: var(--af-radius-sm);
        background: var(--af-surface-sunken);
        color: var(--af-text);
        font: var(--af-type-caption);
        white-space: nowrap;
        vertical-align: middle;
      }
      :host([on-image]) {
        background: var(--af-on-image-scrim);
        color: var(--af-on-image);
      }
      :host([tone="success"]) {
        --tone: var(--af-success);
      }
      :host([tone="sending"]) {
        --tone: var(--af-sending);
      }
      :host([tone="warning"]) {
        --tone: var(--af-warning);
      }
      :host([tone="danger"]) {
        --tone: var(--af-danger);
      }
      :host([tone="accent"]) {
        --tone: var(--af-accent);
      }
      .swatch {
        --swatch: var(--tone, var(--af-text-3));
      }
      af-icon {
        --af-icon-px: var(--af-icon-sm);
      }
      .text {
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `,
  ];

  @property({ reflect: true }) tone: "neutral" | "success" | "sending" | "warning" | "danger" | "accent" = "neutral";
  @property({ type: Boolean, reflect: true, attribute: "on-image" }) onImage = false;
  @property() icon = "";
  /** The status square of the tone before the word. */
  @property({ type: Boolean }) mark = false;

  override render(): TemplateResult {
    const lead = this.icon ? html`<af-icon name=${this.icon}></af-icon>` : this.mark ? html`<span class="swatch" aria-hidden="true"></span>` : nothing;
    return html`${lead}<span class="text"><slot></slot></span>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-chip": AfChip;
  }
}
