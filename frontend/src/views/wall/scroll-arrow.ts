import { css, html, type TemplateResult } from "lit";
import { t } from "../../i18n";

/** The styles of the tray's scroll arrows: hidden until the pointer is over the strip or a key reaches one. */
export const scrollArrowStyles = css`
  .chev {
    position: absolute;
    top: 50%;
    z-index: var(--af-z-local-2);
    transform: translateY(-50%);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--af-dur-fast) var(--af-ease-std);
  }
  .chev.back {
    left: 0;
  }
  .chev.fwd {
    right: 0;
  }
  .strip-wrap:hover .chev.on,
  .chev.on:focus-within {
    opacity: 1;
    pointer-events: auto;
  }
  @media (hover: none) {
    .chev {
      display: none;
    }
  }
`;

/** A scroll arrow at one end of the strip. While it is not shown it is inert, so Tab never lands on an invisible control. */
export function scrollArrow(dir: "back" | "fwd", off: boolean, page: (step: 1 | -1) => void): TemplateResult {
  const back = dir === "back";
  return html`<af-icon-button
    class="chev ${dir} ${off ? "" : "on"}"
    ?inert=${off}
    icon=${back ? "previous" : "next"}
    size="sm"
    tone="on-image"
    label=${t(back ? "wall.scrollBack" : "wall.scrollForward")}
    @click=${() => page(back ? -1 : 1)}
  ></af-icon-button>`;
}
