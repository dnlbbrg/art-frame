import { css } from "lit";

/** The router outlet's look: the host box, the layer stack with its states and the error column. */
export const outletStyles = css`
  /* the page ground belongs to the outlet, not to a page: a page change fades content only */
  :host {
    display: block;
    position: relative;
    height: 100%;
    min-height: 0;
    background: var(--af-surface-ground);
  }
  .stack {
    position: relative;
    height: 100%;
  }
  .layer {
    position: absolute;
    inset: 0 0 var(--af-dock-reserve, 0px);
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    /* a page swaps parts of itself in place (library scopes): scroll anchoring would chase a node of
           the swapped content and jump the layer by hundreds of pixels */
    overflow-anchor: none;
    scrollbar-gutter: stable;
    outline: none;
    /* the docked side sheet and the collapsed dock bar never cover a page */
    padding-right: var(--af-dock-inset, 0px);
    padding-bottom: var(--af-dock-h, 0px);
  }
  /* a bottom bar (the library's selection bar) lifts the dock, so the page in view ends above the lifted dock too.
     Without a dock the strip is 0 and stays 0: the bar alone floats over the page. Only the page in view is resized */
  .layer[data-state="active"]:not(.own-dock) {
    bottom: min(99 * var(--af-dock-reserve, 0px), var(--af-dock-reserve, 0px) + var(--af-selbar-lift, 0px));
  }
  /* a page that runs under the dock (ownsDock) keeps the full height and clears the strip itself */
  .layer.own-dock {
    bottom: 0;
    --af-dock-h: var(--af-dock-reserve, 0px);
  }
  /* a page that slides or fades over another one still showing covers it (outlet-engine.ts solid) */
  .layer[data-solid] {
    background: var(--af-surface-ground);
  }
  /* a page at rest skips its rendering */
  .layer[data-state="hidden"]:not([data-warm]) {
    visibility: hidden;
    content-visibility: hidden;
  }
  /* a pre-rendered neighbour stays laid out and painted on its own compositor layer at opacity
         0, so its visit changes one opacity: on a phone, recalculating and painting the whole page
         in the commit frame cost 40 ms at 4x CPU. Only properties that are not inherited change
         here and for an outgoing layer (pointer-events or visibility would recalculate every element
         of the page); inert keeps the hits off them. */
  .layer[data-state="hidden"][data-warm] {
    opacity: 0;
    will-change: opacity;
  }
  .layer[data-state="preparing"] {
    opacity: 0;
    pointer-events: none;
    contain: layout paint;
  }
  /* the stacking order of a running transition (outlet-engine plan.z, 2 to 5), set as data-z by setState */
  .layer[data-z="2"] {
    z-index: var(--af-z-local-2);
  }
  .layer[data-z="3"] {
    z-index: var(--af-z-local-3);
  }
  .layer[data-z="4"] {
    z-index: var(--af-z-local-4);
  }
  .layer[data-z="5"] {
    z-index: var(--af-z-local-5);
  }
  /* takes the taps of the commit frame, before the layers turn inert (shield()) */
  .shield {
    position: absolute;
    inset: 0;
    z-index: var(--af-z-sticky);
    pointer-events: none;
  }
  .shield[data-on] {
    pointer-events: auto;
  }
  .layer:focus-visible {
    box-shadow: none;
  }
  :host([locked]) .layer[data-state="active"] {
    overflow: hidden;
  }
  /* One left and one right edge for every screen, the app bar's (--af-edge): the page uses the full width. */
  .column {
    box-sizing: border-box;
    min-height: 100%;
    padding-block: var(--af-page-top) var(--af-page-end);
    padding-inline: var(--af-edge);
    /* the column already carries the gutter: a page empty state inside it adds none of its own */
    --af-empty-inline: 0px;
  }
  /* Full bleed is the documented exception (wall, library): the screen owns its edges. A page empty state there
         brings the gutter itself, unless its host pads and sets --af-empty-inline: 0px. */
  .column.bleed {
    padding: 0;
    --af-empty-inline: initial;
  }
  .column > * {
    display: block;
  }
`;
