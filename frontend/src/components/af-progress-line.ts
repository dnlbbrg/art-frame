import { css, html, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles } from "../styles/base";

/**
 * Progress line (tier loading): words and one thin line with a sweep, for a first load.
 * It stands in for grey blocks. Under reduced motion the line is static.
 */
@customElement("af-progress-line")
export class AfProgressLine extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
      }
      .words {
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      .line {
        position: relative;
        height: var(--af-rule-w);
        margin-top: var(--af-space-2);
        overflow: hidden;
        background: var(--af-line);
      }
      .line::after {
        content: "";
        position: absolute;
        inset: 0 auto 0 0;
        width: 40%;
        background: var(--af-line-strong);
        animation: sweep var(--af-dur-shimmer) var(--af-ease-linear) infinite;
      }
      @keyframes sweep {
        from {
          transform: translateX(-100%);
        }
        to {
          transform: translateX(250%);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .line::after {
          width: 100%;
          animation: none;
        }
      }
    `,
  ];

  /** What is loading, in words. */
  @property() text = "";

  override render(): TemplateResult {
    return html`<div role="status"><div class="words">${this.text}</div><div class="line" aria-hidden="true"></div></div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-progress-line": AfProgressLine;
  }
}
