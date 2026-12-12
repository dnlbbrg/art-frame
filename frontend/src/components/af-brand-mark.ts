import { css, html, svg, type TemplateResult } from "lit";
import { customElement } from "../define";
import { BRAND_STRIP } from "../brand/mark";
import { AfElement, baseStyles } from "../styles/base";

/**
 * The coloured brand mark (brand/icon.png, dark_icon.png in the dark theme): a bevelled frame, the mat, the picture
 * (mountain, river and sun) and the six ink strip, without the registration cross. Drawn on a 28 unit grid so the
 * frame, mat and strip cells sit on whole pixels at `--af-brand-size`. The frame and mat follow the theme through the
 * `--af-brand-*` tokens; Home Assistant's sidebar keeps the one colour glyph (`BRAND_MARK_PATH`, icons.ts).
 */
@customElement("af-brand-mark")
export class AfBrandMark extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: inline-flex;
        flex: none;
        width: var(--af-brand-size);
        height: var(--af-brand-size);
      }
      svg {
        width: 100%;
        height: 100%;
      }
      .edge {
        fill: var(--af-brand-frame-edge);
      }
      .mitre {
        stroke: var(--af-brand-frame-edge);
      }
      .frame {
        fill: var(--af-brand-frame);
      }
      .mat {
        fill: var(--af-brand-mat);
      }
      .ink {
        fill: var(--af-brand-ink);
      }
    `,
  ];

  override render(): TemplateResult {
    return html`<svg viewBox="0 0 28 28" aria-hidden="true">
      <g shape-rendering="crispEdges">
        <rect class="edge" x="1" y="1" width="26" height="26" />
        <rect class="frame" x="2" y="2" width="24" height="24" />
        <rect class="mat" x="4" y="4" width="20" height="20" />
        <rect class="ink" x="6" y="6" width="16" height="12" />
        <rect class="mat" x="7" y="7" width="14" height="10" />
      </g>
      <path class="mitre" d="M2 2L4 4M26 2L24 4M2 26L4 24M26 26L24 24" stroke-width="0.5" />
      <circle class="ink" cx="18" cy="9.75" r="1.4" />
      <path class="ink" d="M7 17V15.25L11.5 10L13.75 12.5L15 11.5L21 15.75V17Z" />
      <path class="mat" d="M7 16.25Q11.5 15 15.5 17H17.5Q12.5 14.25 7 15.5Z" />
      <rect class="ink" x="9.75" y="19.75" width="12.5" height="2.5" />
      <g class="strip" shape-rendering="crispEdges">
        ${BRAND_STRIP.map((ink, i) => svg`<rect x=${10 + 2 * i} y="20" width="2" height="2" fill=${ink} />`)}
      </g>
    </svg>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-brand-mark": AfBrandMark;
  }
}
