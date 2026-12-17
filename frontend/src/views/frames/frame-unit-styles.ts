/** Styles of the state word and the fact lines of a frame item (the runtime line, the next change, the battery fact). */
import { css } from "lit";

export const unitFactStyles = css`
  /* the state word is never cut: square, then word */
  .state {
    display: inline-flex;
    align-items: baseline;
    gap: var(--af-space-2);
    flex: none;
    font: var(--af-type-meta);
    font-weight: var(--af-weight-medium);
    color: var(--state-color, var(--af-text-2));
  }
  .state > .sq,
  .state > af-icon {
    flex: none;
    align-self: center;
  }
  .state.offline {
    color: var(--af-danger-text);
  }
  .state.waiting .sq {
    background: none;
    outline: var(--af-line-w) solid var(--af-line-strong);
    outline-offset: calc(-1 * var(--af-line-w));
  }
  .fact.battery {
    color: var(--af-warning-text);
    font-weight: var(--af-weight-strong);
  }
  .fact.battery af-icon {
    color: var(--af-warning-edge);
  }
  /* the runtime line: the percent, then how long it lasts; a cautious end under a week warns with the square */
  .line.runtime {
    flex-wrap: nowrap;
  }
  /* every icon line (next change, battery, runtime): one 16 px icon column and one gap, so the text of all lines
     starts at the same x */
  .line.fact,
  .line.runtime {
    column-gap: var(--af-space-2);
  }
  .line.fact > af-icon,
  .line.runtime > af-icon {
    flex: none;
  }
  .line.runtime.warn {
    color: var(--af-warning-text);
    font-weight: var(--af-weight-strong);
  }
  .line.runtime.low {
    color: var(--af-danger-text);
    font-weight: var(--af-weight-strong);
  }
  /* the runtime line's place while the forecast is read */
  .line.runtime.pending {
    visibility: hidden;
  }
  /* a mark with a word beside it, not part of the word: the same gap as the caption's square in the battery overview */
  .line.runtime .sq {
    --swatch: var(--af-warning);
    outline: var(--af-line-w) solid var(--af-warning-edge);
    margin-inline: var(--af-space-1);
    vertical-align: baseline;
  }
  .fact.next {
    flex-wrap: nowrap;
    align-items: flex-start;
  }
  .fact.next af-icon {
    margin-top: calc((1lh - var(--af-icon-sm)) / 2);
  }
  /* the next change wraps beside the clock, never under it; the schedule's name follows it */
  .fact.next > span {
    flex: 1;
  }
  .fact.next b {
    color: var(--af-text);
    font-weight: var(--af-weight-strong);
  }
`;
