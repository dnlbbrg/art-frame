/** The grid layout of af-wall-picker (the narrow picker sheet) and its sheet footer, appended after its own styles. */
import { css } from "lit";

export const wallPickerGridStyles = css`
  /* grid layout: the narrow picker sheet. The sheet lives in the top layer, so the host takes no room. */
  :host([layout="grid"]) {
    display: contents;
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--af-space-2);
    padding-bottom: var(--af-space-3);
  }
  .head .for-line {
    flex: 1;
    min-width: 0;
    font: var(--af-type-meta);
    color: var(--af-text-2);
  }
  .head .for-line strong {
    color: var(--af-text);
    font: var(--af-type-ui-strong);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--af-space-0);
    flex: 1;
    align-content: start;
  }
  .grid .tile {
    width: 100%;
    height: auto;
    aspect-ratio: 3 / 4;
    /* the sheet's grid scrolls up and down under a finger; a hold lifts the picture */
    touch-action: pan-y;
  }
  .grid .sentinel {
    grid-column: 1 / -1;
    height: var(--af-line-w);
    width: auto;
  }
  /* the sheet footer (af-sheet slot, as in the library's send sheet): the reason on its own line,
     Abbrechen and Senden side by side in equal halves */
  .why[slot="footer"],
  af-notice[slot="footer"] {
    flex: 1 1 100%;
    max-width: none;
    text-align: start;
  }
  /* a column host stretches its one child across the half: the split itself, or the tooltip that
     wraps it while the send waits for a reason, so the button is as wide disabled as enabled */
  af-send-button[slot="footer"] {
    flex: 1 1 calc((100% - var(--af-space-3)) / 2);
    flex-direction: column;
    min-width: fit-content;
    max-width: none;
  }
`;
