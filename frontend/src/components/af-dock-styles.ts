import { css } from "lit";

/** The delivery dock's look: the collapsed bar, the popover with its tickets and the progress line. */
export const dockStyles = css`
  :host {
    display: block;
  }
  :host(:not([narrow])) {
    position: absolute;
    /* the bar's right side stands on the page edge (--af-edge), like the content under it */
    right: calc(var(--af-dock-inset, 0px) + var(--af-edge));
    bottom: var(--af-space-6);
    z-index: var(--af-z-dock);
    max-width: calc(100% - 2 * var(--af-edge));
    transition: right var(--af-dur-slow) var(--af-ease-out);
  }
  .summary {
    position: relative;
    display: flex;
    overflow: hidden;
    align-items: center;
    gap: var(--af-space-3);
    min-width: var(--af-dock-min);
    max-width: var(--af-dialog-sm);
    height: var(--af-space-12);
    margin-left: auto;
    padding: 0 var(--af-space-3) 0 var(--af-space-3);
    border: 0;
    border-radius: var(--af-radius-md);
    background: var(--af-surface-raised);
    box-shadow: var(--af-shadow-float);
    color: inherit;
    font: var(--af-type-ui);
    text-align: left;
    cursor: pointer;
    transition: var(--af-state-transition);
  }
  @media (hover: hover) {
    .summary:hover {
      background-color: var(--af-hover);
    }
  }
  .summary:active {
    background-color: var(--af-pressed);
    transform: translateY(var(--af-press-shift));
  }
  /* the lead delivery's progress as a thin line along the bar's bottom edge: it grows over the four
         phases and, while confirming, creeps but never reaches the end before "shown"; the state colour is the
         marker's (overdue warning, failed danger, arrived success) */
  .line {
    position: absolute;
    inset: auto 0 0 0;
    height: var(--af-space-1);
    pointer-events: none;
  }
  .line::before {
    content: "";
    position: absolute;
    inset: 0;
    background: var(--af-in-flight);
    transform-origin: left center;
    transform: scaleX(var(--p, 0));
    transition: transform var(--af-dur-slow) var(--af-ease-linear);
  }
  .line.stuck::before {
    background: var(--af-warning-edge); /* the warning fill is 1.4:1 on the white bar; its edge ink reads on both themes */
  }
  .line.alert::before {
    background: var(--af-danger);
  }
  .line.unconfirmed::before {
    background: var(--af-line-strong);
  }
  .line.done::before {
    background: var(--af-success);
  }
  .thumbs {
    display: flex;
    flex: none;
  }
  .thumbs af-image {
    width: var(--af-space-6);
    height: var(--af-thumb-xs);
    border-radius: var(--af-radius-xs);
    box-shadow: 0 0 0 var(--af-rule-w) var(--af-surface-raised);
  }
  .thumbs af-image + af-image {
    margin-left: calc(-1 * var(--af-space-2));
  }
  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .summary .title {
    overflow: hidden;
    font: var(--af-type-ui-strong);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .summary .phase {
    overflow: hidden;
    min-width: 0;
    color: var(--af-text-2);
    font: var(--af-type-meta);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* a job that needs a look reads in the text ink with its state colour as the 8 px marker before
         it: yellow text on white is not readable, the square carries the colour */
  .phase.alert,
  .phase.unconfirmed,
  .phase.stuck {
    color: var(--af-text);
  }
  .phase .swatch {
    margin-right: var(--af-space-2);
  }
  .phase.alert .swatch {
    --swatch: var(--af-danger);
  }
  .phase.unconfirmed .swatch {
    --swatch: var(--af-line-strong);
  }
  .phase.stuck .swatch {
    --swatch: var(--af-warning);
    box-shadow: inset 0 0 0 var(--af-line-w) var(--af-warning-edge);
  }
  .title-row {
    display: flex;
    align-items: baseline;
    gap: var(--af-space-2);
    min-width: 0;
  }
  .more {
    flex: none;
    color: var(--af-text-2);
    font: var(--af-type-meta);
    font-variant-numeric: tabular-nums;
  }
  .time {
    flex: none;
    min-width: var(--af-dock-time-w);
    font: var(--af-type-ui-strong);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .chevron {
    flex: none;
    color: var(--af-text-2);
    transition: transform var(--af-dur-base) var(--af-ease-inout);
  }
  .summary[aria-expanded="true"] .chevron {
    transform: rotate(180deg);
  }
  .pop {
    position: absolute;
    right: 0;
    bottom: calc(100% + var(--af-space-2));
    width: calc(var(--af-ticket-w) + 2 * var(--af-space-2));
    max-width: calc(100vw - 2 * var(--af-space-6));
    max-height: min(var(--af-dock-max), calc(100vh - var(--af-toolbar-h) - var(--af-space-12) - 3 * var(--af-space-6)));
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: var(--af-space-2);
    border-radius: var(--af-radius-md);
    background: var(--af-surface-raised);
    box-shadow: var(--af-shadow-float);
    transform-origin: bottom right;
  }
  .pop[hidden] {
    display: none;
  }
  .pop-list {
    display: flex;
    flex-direction: column;
  }
  .pop-list af-ticket + af-ticket {
    border-top: var(--af-border);
  }
  /* reduced motion: the chevron does not turn and the line steps with the phase instead of creeping; the state
         colour switches without a transition (only transform, opacity and filter may animate) */
  @media (prefers-reduced-motion: reduce) {
    .chevron {
      transition: none;
    }
    .line::before {
      transition: none;
    }
  }
  :host([narrow]) {
    flex: none;
    z-index: var(--af-z-dock);
  }
  .bar {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--af-space-3);
    width: 100%;
    height: var(--af-dock-bar-narrow-h);
    padding: 0 var(--af-space-4);
    border: 0;
    border-top: var(--af-border);
    background: var(--af-surface-raised);
    color: inherit;
    font: var(--af-type-ui);
    text-align: left;
    cursor: pointer;
    transition: var(--af-state-transition);
  }
  /* the same states as the wide summary: a hover layer, a pressed layer and the shared focus ring of base styles; it
         moves nothing, so reduced motion keeps its colour ease through the shared state transition */
  @media (hover: hover) {
    .bar:hover {
      background-color: var(--af-hover);
    }
  }
  .bar:active {
    background-color: var(--af-pressed);
  }
  .bar af-image {
    flex: none;
    width: var(--af-dock-thumb-narrow-w);
    height: var(--af-dock-thumb-narrow-h);
    border-radius: var(--af-radius-xs);
  }
  .bar .title {
    min-width: 0;
    overflow: hidden;
    font: var(--af-type-picture);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* title over phase, like the wide summary: a long timer ("seit 2 Std. 19 Min.") never squeezes the title to a stub */
  .bar .phase {
    overflow: hidden;
    color: var(--af-text-2);
    font: var(--af-type-meta);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* the timer is a quiet fact of the bar (meta, no "seit"): the picture's name stays the one strong text */
  .bar .time {
    min-width: var(--af-dock-time-w-bar);
    color: var(--af-text-2);
    font: var(--af-type-meta);
  }
  .sheet-list {
    display: flex;
    flex-direction: column;
    gap: var(--af-space-3);
  }
`;
