/** The frame detail on a low viewport (a phone on its side): picture and control bar left, facts right (appended after its own styles). */
import { css } from "lit";

export const frameDetailLowStyles = css`
  /* a low viewport: the stage column is as tall as the screen allows, the back link and the strip go to the facts */
  .low .stage-col {
    min-height: 0;
    padding: var(--af-space-3) var(--af-space-4) var(--af-space-3) var(--fr-inline);
  }
  /* the bar has to fit the narrow column from 700 px: the position takes only the width of its words, and the bar
     starts on the picture's left edge like the rest of the column */
  .low .pos {
    min-width: 0;
  }
  .low .control-dock {
    justify-content: flex-start;
  }
  /* the caption stands beside the frame, so the frame gets the column's whole height */
  .low .stage {
    flex-direction: row;
    gap: var(--af-space-6);
    margin-bottom: var(--af-space-2);
  }
  .low .caption {
    flex: 1 1 0;
    min-width: 0;
    padding-block: 0;
    text-align: start;
  }
  .low .picture {
    font: var(--af-type-picture);
  }
  /* the question over its action, whatever the width */
  .low .flip {
    flex-direction: column;
    align-items: flex-start;
  }
  .low .side {
    padding-top: var(--af-space-3);
  }
`;
