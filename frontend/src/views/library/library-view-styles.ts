import { css } from "lit";

/** The styles of the library view (af-view-library). */
export const libraryViewStyles = css`
  :host {
    display: block;
  }
  /* The viewer and the studio are absolute layers over the scroller (the shell's main), so the host stays static. */
  .list {
    position: relative;
  }
  .list[hidden] {
    display: none;
  }
  /* the shell's content column, kept here because the narrow grid runs edge to edge (bleed) */
  .page {
    box-sizing: border-box;
    padding-block: var(--af-page-top) var(--af-page-end);
    padding-inline: var(--af-edge);
  }
  /* narrow: the title lives in the shell toolbar and the grid runs edge to edge (5.4.1) */
  :host([size="narrow"]) .page {
    padding: 0 0 var(--af-page-end);
  }
  .cols {
    display: grid;
    grid-template-columns: var(--af-rail) minmax(0, 1fr);
    gap: var(--af-space-8);
    align-items: start;
  }
  .cols.single {
    grid-template-columns: minmax(0, 1fr);
  }
  /* the rail hangs by the row inset: its headings and icons meet the page title's edge */
  lib-rail {
    margin-inline-start: calc(-1 * var(--af-row-inset));
    position: sticky;
    top: var(--af-space-4);
    max-height: calc(100dvh - var(--af-toolbar-h) - var(--af-space-8));
    overflow: auto;
  }
  /* stale tiles of the previous scope dim only when loading takes longer than the exit time */
  .main lib-grid {
    transition: opacity var(--af-dur-fast) var(--af-ease-std);
  }
  .main.stale lib-grid {
    opacity: var(--af-dim-stale);
    transition-delay: var(--af-dur-exit);
  }
  .main {
    min-width: 0;
  }
  /* a page tier state sits in the middle of the free area under the toolbar, not at its top */
  .main:has(> .state) {
    min-height: calc(100dvh - var(--af-toolbar-h) - var(--af-page-top) - var(--af-space-16) * 5 - var(--af-space-4));
    display: flex;
    flex-direction: column;
  }
  .main > af-empty.state {
    flex: 1;
  }
  /* a scope switch stacks the leaving page and the new one in one cell while they cross-fade */
  .heads,
  .mains {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
  }
  .heads > .head,
  .mains > .main {
    grid-area: 1 / 1;
  }
  .actions {
    display: flex;
    gap: var(--af-space-2);
  }
  .bar {
    position: sticky;
    top: 0;
    z-index: var(--af-z-local-5);
    display: flex;
    align-items: center;
    gap: var(--af-space-2);
    padding: var(--af-space-2) 0;
    background: var(--af-surface-ground);
    min-height: var(--af-space-12);
  }
  /* the leading quiet album menu lines up its text with the content column (af-button's padding plus its border) */
  .bar > af-menu.scope:first-child {
    margin-inline-start: calc(-1 * (var(--af-button-pad-x) + var(--af-line-w)));
  }
  /* the shared search field: no box, a bottom rule (4.6) */
  .search {
    flex: 1;
    min-width: 0;
    max-width: var(--af-search-max);
  }
  /* narrow: album menu, count and sort in one target high row under the toolbar */
  .top {
    position: sticky;
    top: 0;
    z-index: var(--af-z-local-5);
    background: var(--af-surface-ground);
    border-bottom: var(--af-border);
  }
  .top .row {
    display: flex;
    align-items: center;
    gap: var(--af-space-1);
    min-height: var(--af-target-min);
    /* the album menu's label stands on the page edge like the note under it (the quiet button's padding and border) */
    padding: 0 var(--af-space-1) 0 calc(var(--af-gutter) - var(--af-button-pad-x) - var(--af-line-w));
  }
  /* the filter icon button ends the row: its icon stands on the gutter (44 px target, 4 px inset). Without it the
     count ends the row and keeps the full gutter itself */
  .top .row.text-end {
    padding-inline-end: var(--af-gutter);
  }
  .top .count {
    color: var(--af-text-2);
    font: var(--af-type-meta);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .top .search {
    max-width: none;
    padding: 0 var(--af-space-4) var(--af-space-2);
    animation: fade var(--af-dur-fast) var(--af-ease-out) both;
  }
  .top .note {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--af-space-3);
    padding: 0 var(--af-space-4) var(--af-space-2);
    color: var(--af-text-2);
    font: var(--af-type-meta);
  }
  .grow {
    flex: 1;
  }
  lib-grid {
    margin-top: var(--af-space-3);
  }
  .state {
    padding: var(--af-space-8) 0;
  }
  :host([size="narrow"]) .state {
    padding: var(--af-space-8) var(--af-space-4);
  }
  /* one line above the grid (a section tier state or a notice) */
  .line {
    padding: var(--af-space-3) var(--af-space-4) 0;
  }
  /* wide: the page gutter already insets it, so its rule spans the toolbar; narrow runs edge to edge and insets itself */
  :host([size="narrow"]) .rejected {
    padding: 0 var(--af-space-4);
  }
  .rejected .act,
  .line.stack af-button {
    margin-top: var(--af-space-1);
  }
  .line.stack {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
  }
  /* the library's own pictures and the household's frames stand in the object slot, on the page ground */
  .pics,
  .household {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: center;
    gap: var(--af-space-4);
    max-width: 100%;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--af-space-2);
  }
  :host([size="narrow"]) .filters {
    flex-direction: column;
    align-items: stretch;
  }
  .pics-group {
    display: grid;
    gap: var(--af-space-3);
    justify-items: center;
  }
  .pics-title {
    font: var(--af-type-caption);
    color: var(--af-text-2);
  }
  .pics af-thumb {
    width: var(--af-thumb-lg);
  }
  /* the frames hang on one centre line, their names under them on one common line */
  .household {
    align-items: stretch;
    gap: var(--af-space-8);
  }
  .household .frame-wrap {
    display: grid;
    grid-template-rows: 1fr auto;
    place-items: center;
    gap: var(--af-space-3);
  }
  .household .name {
    width: 0;
    min-width: 100%;
    font: var(--af-type-caption);
    color: var(--af-text-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .household af-frame {
    pointer-events: none;
  }
  /* a file drag: a 2 px outline around the grid area and one line that says what happens, no box over the page */
  .mains.drop {
    outline: var(--af-border-drop);
    outline-offset: calc(-1 * var(--af-rule-w));
  }
  /* the refused drag draws no outline on the tiles: the dimmed grid and the danger notice say it, nothing touches the edge */
  .mains.drop.invalid {
    outline: none;
  }
  .mains.drop.invalid lib-grid {
    opacity: var(--af-disabled-opacity);
  }
  .drop-line {
    padding: var(--af-space-3) var(--af-space-4) 0;
    font: var(--af-type-feature);
  }
  .drop-line small {
    display: block;
    margin-top: var(--af-space-1);
    color: var(--af-text-2);
    font: var(--af-type-ui);
  }
  .layer {
    position: absolute;
    inset: 0;
    z-index: var(--af-z-sheet);
    background: var(--af-surface-ground);
  }
  /* narrow: the viewer covers the shell toolbar and the dock, so its own header is the only header row (5.4.3) */
  :host([size="narrow"]) lib-viewer.layer {
    position: fixed;
  }
  /* wide selection bar (5.4 multi-select): inverse ground, centred over the grid column */
  .selbar {
    position: fixed;
    z-index: var(--af-z-selection-bar);
    left: var(--selbar-x, 50%);
    bottom: var(--af-space-6);
    translate: -50% 0;
    display: flex;
    align-items: center;
    gap: var(--af-space-1);
    height: var(--af-toolbar-h);
    /* grows to its content (a fixed box at left:50% would shrink to half the window); compact labels take over when even this overflows */
    max-width: calc(100vw - 2 * var(--af-space-6));
    width: max-content;
    padding: 0 var(--af-space-2) 0 var(--af-space-5);
    border-radius: var(--af-radius-md);
    background: var(--af-surface-inverse);
    color: var(--af-text-on-inverse);
    box-shadow: var(--af-shadow-float);
    animation: bar-in var(--af-dur-base) var(--af-ease-out) both;
  }
  @keyframes bar-in {
    from {
      opacity: 0;
      transform: translateY(var(--af-shift-toast));
    }
  }
  .selbar .n {
    flex: none;
    display: grid;
    margin-right: var(--af-space-1);
    font: var(--af-type-ui-strong);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  af-icon-button.filter.on {
    box-shadow: var(--af-rule-under);
  }
  .selbar .n small {
    color: var(--af-inverse-quiet);
    font: var(--af-type-meta);
  }
  .selbar af-button {
    flex: none;
  }
  .selbar .sep {
    flex: none;
    width: var(--af-line-w);
    height: var(--af-space-6);
    margin: 0 var(--af-space-2);
    background: var(--af-inverse-rule);
  }
  /* narrow: the bar takes the bottom navigation's place, icon over label (4.3.1) */
  :host([size="narrow"]) .selbar {
    left: 0;
    right: 0;
    bottom: 0;
    translate: none;
    display: block;
    height: auto;
    max-width: none;
    padding: 0;
    border-radius: 0;
    background: var(--af-surface-raised);
    color: var(--af-text);
    box-shadow: none;
    animation-name: bar-up;
  }
  @keyframes bar-up {
    from {
      transform: translateY(100%);
    }
  }
  /* narrow picker: helper or count on the left, the primary add action on the right, same height as the nav */
  :host([size="narrow"]) .selbar.fill {
    display: flex;
    align-items: center;
    gap: var(--af-space-3);
    box-sizing: content-box;
    height: var(--af-bottom-nav-h);
    padding: 0 var(--af-space-4) var(--af-safe-bottom);
  }
  .selbar.fill .n {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--af-text-2);
    font: var(--af-type-ui);
  }
  .selbar.fill af-button {
    flex: none;
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  /* the album rows are list items like "Neues Album" under them, so both line up and take the keyboard */
  .picker {
    display: grid;
    margin: 0 var(--af-space-3);
  }
  .picker .c {
    color: var(--af-text-3);
    font: var(--af-type-meta);
  }
  .new {
    margin: var(--af-space-1) var(--af-space-3) 0;
  }
  .new-album {
    display: flex;
    flex-direction: column;
    gap: var(--af-space-5);
  }
  .sr {
    position: absolute;
    width: var(--af-line-w);
    height: var(--af-line-w);
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  @media (prefers-reduced-motion: reduce) {
    .selbar,
    .top .search {
      animation: none;
    }
  }
`;
