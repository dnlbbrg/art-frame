import { css } from "lit";

/**
 * The caption under a picker tile: one band of the same height under every tile, so the rows keep one rhythm whether
 * a title wraps or not. The title takes two lines, the state line one, empty or not; a longer text ends on its last
 * whole word plus an ellipsis (fitTitles), never cut by CSS.
 */
export const pickerCaptionStyles = css`
  .cap {
    display: grid;
    gap: var(--af-space-0);
    min-width: 0;
  }
  .cap .picture-title {
    display: block;
    height: 2lh;
    overflow: hidden;
    overflow-wrap: normal;
    hyphens: auto;
    hyphenate-limit-chars: 14 4 4; /* a shorter word moves to the next line whole */
    font: var(--af-type-ui);
    color: var(--af-text);
  }
  .cap .state {
    display: block;
    height: 1lh;
    overflow: hidden;
    overflow-wrap: normal;
    color: var(--af-text-2);
    font: var(--af-type-meta);
  }
`;
