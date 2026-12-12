import { css, html, type TemplateResult } from "lit";
import { customElement } from "../define";
import { AfElement, baseStyles } from "../styles/base";

/** 14 px spinner: a 2 px ring turning in 700 ms; under reduced motion three dots change opacity. */
@customElement("af-spinner")
export class AfSpinner extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: inline-flex;
        width: var(--af-icon-xs);
        height: var(--af-icon-xs);
        flex: none;
      }
      .ring {
        width: 100%;
        height: 100%;
        border-radius: var(--af-radius-round);
        border: var(--af-rule-w) solid var(--af-spinner-track);
        border-top-color: currentColor;
        animation: spin var(--af-dur-spin) var(--af-ease-linear) infinite;
      }
      .dots {
        display: none;
        align-items: center;
        justify-content: space-between;
        width: 100%;
      }
      .dots i {
        width: var(--af-space-1);
        height: var(--af-space-1);
        background: currentColor;
        opacity: var(--af-disabled-opacity);
        animation: dot var(--af-dur-shimmer) var(--af-ease-linear) infinite;
      }
      .dots i:nth-child(2) {
        animation-delay: calc(var(--af-dur-shimmer) / 7);
      }
      .dots i:nth-child(3) {
        animation-delay: calc(var(--af-dur-shimmer) * 2 / 7);
      }
      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }
      @keyframes dot {
        0%,
        100% {
          opacity: var(--af-disabled-opacity);
        }
        40% {
          opacity: 1;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .ring {
          display: none;
        }
        .dots {
          display: flex;
        }
      }
    `,
  ];

  override render(): TemplateResult {
    return html`<span class="ring"></span><span class="dots"><i></i><i></i><i></i></span>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-spinner": AfSpinner;
  }
}
