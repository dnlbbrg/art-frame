/** The frame detail's header: back link, frame switcher with its minis, name and where the frame hangs (appended after its own styles). */
import { css } from "lit";

export const frameDetailHeaderStyles = css`
  /* ------------------------------------------------------------ header */
  .nav-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--af-space-3);
    min-height: var(--af-target-min);
  }
  .back {
    display: inline-flex;
    align-items: center;
    gap: var(--af-space-1);
    min-height: var(--af-target-min);
    /* the same inset on both sides of the fill; it hangs by that inset, so the chevron's stroke still meets the page edge */
    margin-inline-start: calc(-1 * var(--af-space-3));
    padding: 0 var(--af-space-3);
    border-radius: var(--af-radius-sm);
    font: var(--af-type-ui);
    color: var(--af-text-2);
    text-decoration: none;
    transition:
      color var(--af-dur-fast) var(--af-ease-std),
      background-color var(--af-dur-fast) var(--af-ease-std);
  }
  /* one hover cue: the fill, the label keeps its grey */
  @media (hover: hover) {
    .back:hover {
      background: var(--af-hover);
    }
  }
  .back:active {
    background: var(--af-pressed);
  }
  .back af-icon {
    /* the chevron draws only the middle of its box: it hangs by the blank, so its stroke meets the page edge */
    margin-inline-start: calc(-1 * var(--af-chevron-blank) * var(--af-icon-px, var(--af-icon-size)));
    transition: transform var(--af-dur-fast) var(--af-ease-out);
  }
  .back:hover af-icon {
    transform: translateX(calc(-1 * var(--af-space-0)));
  }
  /* a home with more frames than the row holds scrolls the strip in place, never the page (qa frames) */
  .switcher {
    display: flex;
    align-items: center;
    gap: var(--af-space-1);
    min-width: 0;
    margin-left: auto;
    overflow-x: auto;
    overflow-y: hidden;
    --af-focus-offset: calc(-1 * var(--af-rule-w));
  }
  .switcher > af-tooltip {
    flex: none;
  }
  /* one column: the strip starts at the left edge, no empty space before it */
  .one .switcher {
    justify-content: flex-start;
    margin-left: 0;
  }
  .mini {
    position: relative;
    display: grid;
    place-items: center;
    width: var(--af-target-min);
    height: var(--af-target-min);
    border-radius: var(--af-radius-sm);
    transition: background-color var(--af-dur-fast) var(--af-ease-std);
  }
  .mini:hover {
    background: var(--af-hover);
  }
  .mini:active {
    background: var(--af-pressed);
  }
  .mini af-frame {
    pointer-events: none;
  }
  .mini[aria-current="page"]::after {
    content: "";
    position: absolute;
    left: var(--af-space-2);
    right: var(--af-space-2);
    bottom: var(--af-line-w);
    height: var(--af-rule-w);
    background: var(--af-selected-rule);
  }
  /* one column: the minis stand on the page's left edge, each drawn frame at the start of its box */
  .one .mini {
    place-items: center start;
  }
  /* the picture stands at the start: its mark does too */
  .one .mini .mark {
    right: auto;
    left: var(--af-space-1);
  }
  .mini .mark {
    position: absolute;
    top: var(--af-space-1);
    /* inside the box's corner, one inset from both edges, so it sits on its picture and never floats beside it */
    right: var(--af-space-1);
    width: var(--af-mark);
    height: var(--af-mark);
    background: var(--swatch);
    box-shadow: 0 0 0 var(--af-rule-w) var(--af-surface-ground);
  }
  .dev {
    padding-top: var(--af-space-4);
  }
  .one .dev {
    padding-top: var(--af-space-2);
  }
`;
