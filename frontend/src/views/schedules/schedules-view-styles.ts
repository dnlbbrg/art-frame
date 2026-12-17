import { css } from "lit";
import { baseStyles, swatchStyles } from "../../styles/base";

/** Styles split out of schedules-view.ts to keep the component file small. */
export const schedulesViewStyles = [
  baseStyles,
  swatchStyles,
  css`
    :host {
      display: block;
    }
    section {
      margin-top: var(--af-section-gap);
    }
    .sub-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--af-space-4);
      margin-bottom: var(--af-space-2);
    }
    h2 {
      margin: 0;
      font: var(--af-type-section);
    }
    /* A statement stands on the ground at the reading edge, not centred in the width, and draws no rule of its own:
         the empty Diashows section reads like the empty Ruhezeiten section, its heading then one sentence. */
    af-empty {
      min-height: 0;
      padding-block: var(--af-space-4);
      justify-content: start;
    }
    /* a text action keeps its own width on a phone as well: stretched by the narrow slot, the part right of its label
         would take taps and hovers and answer neither */
    af-empty af-button[variant="link"] {
      width: auto;
      align-self: flex-start;
    }
    /* the suggestion's buttons and notes sit on the ground under the preview, at the reading edge */
    af-schedule-suggestion {
      margin-top: 0;
    }
    .sug-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--af-space-3);
      margin-top: var(--af-space-6);
    }
    .sug-actions af-button[block] {
      flex: 1 1 100%;
    }
    .sug-album {
      display: flex;
      max-width: var(--af-statement-max);
      margin-bottom: 0;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--af-space-2);
      margin-top: var(--af-space-6);
      font: var(--af-type-ui);
    }
    p.sug-album {
      font: var(--af-type-body);
    }
    .sug-album + .sug-actions {
      margin-top: var(--af-space-3);
    }
    .sug-note {
      max-width: var(--af-statement-max);
      margin: var(--af-space-3) 0 0;
      font: var(--af-type-meta);
      color: var(--af-text-2);
    }
    .list {
      container-type: inline-size;
      border-top: var(--af-border);
    }
    .row {
      position: relative;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto auto auto;
      align-items: center;
      column-gap: var(--af-space-4);
      min-height: var(--af-space-16);
      border-bottom: var(--af-border);
      --_hover: var(--af-layer-hover);
    }
    /* the row hangs by its inset: its picture and words start on the page edge, the divider stays on it and the
         hover fill reaches past it (the activity list does the same). One hover layer for the whole row (words, status,
         switch and menu), drawn by the list item over the row, never one under the text column alone; the item's own
         fill is switched off so it paints no second cue */
    .row > .main {
      margin-inline-start: calc(-1 * var(--af-row-inset));
      --af-layer-hover: transparent;
    }
    .row > .main::after {
      content: "";
      position: absolute;
      inset: 0 0 0 calc(-1 * var(--af-row-inset));
      pointer-events: none;
      transition: var(--af-state-transition);
    }
    @media (hover: hover) {
      .row:hover > .main::after {
        background-color: var(--_hover);
      }
    }
    /* The selected row is marked by the list item's own rule, never by a fill behind it. */
    /* a paused row dims its picture only: the title stays readable in the quiet ink (4.5:1 on both grounds) */
    .row.off .cover {
      opacity: var(--af-dim-stale);
    }
    .row.off .main b {
      color: var(--af-text-2);
    }
    .cover {
      flex: none;
      width: var(--af-thumb-sm);
      aspect-ratio: 1;
      border-radius: var(--af-radius-xs);
      background: var(--af-pressed);
      outline: var(--af-line-w) solid var(--af-line-on-text);
      outline-offset: calc(-1 * var(--af-line-w));
    }
    /* an album without a picture (empty or gone) shows its glyph on the ground, never a grey square */
    .cover.bare {
      display: grid;
      place-items: center;
      background: none;
      outline: none;
      color: var(--af-text-3);
    }
    .main {
      transition: opacity var(--af-dur-base) var(--af-ease-std);
    }
    .main b {
      font: var(--af-type-ui-strong);
    }
    .main .lines {
      display: flex;
      flex-direction: column;
      text-wrap: pretty;
    }
    .notes {
      grid-column: 1 / -1;
      display: flex;
      flex-direction: column;
      gap: var(--af-space-0);
      margin-top: calc(-1 * var(--af-space-2));
      padding: 0 0 var(--af-space-3) calc(var(--af-thumb-sm) + var(--af-lead-gap));
    }
    .note-action {
      padding-bottom: var(--af-space-3);
    }
    .note {
      font: var(--af-type-meta);
      color: var(--af-text-2);
    }
    /* the right column says what comes next or why it waits: it wraps to two or three short lines instead of pushing the row wide */
    .run {
      font: var(--af-type-ui);
      font-variant-numeric: tabular-nums;
      text-align: right;
      max-inline-size: var(--af-measure-when);
      text-wrap: balance;
      min-width: var(--af-thumb-md);
    }
    .run.paused {
      color: var(--af-text-2);
    }
    .run.spent,
    .run.broken,
    .run-inline.spent,
    .run-inline.broken {
      color: var(--af-danger-text);
    }
    .run-inline {
      display: none;
    }
    @container (width <= 640px) {
      .row {
        grid-template-columns: minmax(0, 1fr) auto auto;
        column-gap: var(--af-space-3);
      }
      .row > .run {
        display: none;
      }
      /* notice and button take the page's whole width, from the picture's left edge to the menu's right one */
      .notes {
        padding-inline: 0;
      }
      /* the status is its own line under the place, never glued on with a colon */
      .run-inline {
        display: block;
      }
      /* a phone: the summary takes the row's whole width under the title, the switch and the menu sit in the title line */
      .row > .main {
        grid-column: 1 / -1;
        grid-row: 1;
      }
      /* only the title keeps clear of the switch and the menu, the lines under it use the full width */
      .row > .main b {
        display: block;
        padding-inline-end: calc(var(--af-control-h) + var(--af-target-min) + var(--af-space-4));
      }
      /* the controls centre on the title's first line: row padding plus half the difference of line and control */
      .row > af-switch,
      .row > af-menu {
        grid-row: 1;
        align-self: start;
        font: var(--af-type-ui-strong);
        margin-top: calc(var(--af-row-pad-y) + (1lh - var(--af-control-h)) / 2);
        position: relative;
      }
      @media (pointer: coarse) {
        .row > af-switch,
        .row > af-menu {
          margin-top: calc(var(--af-row-pad-y) + (1lh - var(--af-target-min)) / 2);
        }
      }
      .row > af-switch {
        grid-column: 2;
      }
      .row > af-menu {
        grid-column: 3;
      }
    }
    .skel-row {
      display: grid;
      grid-template-columns: var(--af-thumb-sm) 1fr var(--af-thumb-md);
      gap: var(--af-space-4);
      align-items: center;
      padding: var(--af-space-3) var(--af-space-2);
      border-bottom: var(--af-border);
      --af-skeleton-h: var(--af-skeleton-line);
    }
    .skel-row af-skeleton:first-child {
      --af-skeleton-h: var(--af-skeleton-thumb-h);
    }
    .skel-card {
      border: var(--af-border);
      border-radius: var(--af-radius-md);
      background: var(--af-surface-raised);
      padding: var(--af-space-4);
      display: grid;
      gap: var(--af-space-4);
      --af-skeleton-h: var(--af-control-h-sm);
    }
  `,
];
