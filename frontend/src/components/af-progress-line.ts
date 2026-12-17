import { css, html, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles } from "../styles/base";

/**
 * Progress line (tier loading): words and one thin line with a sweep, for a first load.
 * It stands in for grey blocks. Under reduced motion the line is static.
 * With `value` (0 to 1) it is a determinate progress bar: the line fills from the start, no sweep.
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
      .line.determinate::after {
        width: 100%;
        animation: none;
        transform: scaleX(var(--fill));
        transform-origin: left center;
        transition: transform var(--af-dur-state) var(--af-ease-state);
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
        .line.determinate::after {
          transition: none;
        }
      }
    `,
  ];

  /** What is loading, in words. */
  @property() text = "";

  /** How far along, 0 to 1. `null` keeps the sweep of an unknown wait. */
  @property({ type: Number }) value: number | null = null;

  override render(): TemplateResult {
    if (this.value === null) {
      return html`<div role="status">
        <div class="words">${this.text}</div>
        <div class="line" aria-hidden="true"></div>
      </div>`;
    }
    const fill = Math.min(1, Math.max(0, this.value));
    return html`<div role="progressbar" aria-label=${this.text} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(fill * 100)} aria-valuetext=${this.text}>
      <div class="words">${this.text}</div>
      <div class="line determinate" style="--fill: ${fill}" aria-hidden="true"></div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-progress-line": AfProgressLine;
  }
}
