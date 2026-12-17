import { css } from "lit";

/** The second half of the styles of af-view-settings; it follows the first in the cascade. */
export const settingsViewStylesMore = [
  css`
    .register li,
    .register li .swatch {
      transition:
        color var(--af-dur-fast) var(--af-ease-std),
        opacity var(--af-dur-fast) var(--af-ease-std);
    }
    /* One part read out (its row or its meter segment under the pointer, the finger or the keyboard): the other rows step back.
         Their swatch fades and their words rest in the quiet text colour, which stays readable. */
    .register.reading li:not(.on) {
      color: var(--af-text-3);
    }
    .register.reading li:not(.on) .swatch {
      opacity: var(--af-chart-dim);
    }
    .register li.apart {
      color: var(--af-text-2);
    }
    .block {
      margin-top: var(--af-space-6);
      padding-top: var(--af-space-4);
      border-top: var(--af-border);
    }
    .block h3 {
      margin: 0 0 var(--af-space-3);
      font: var(--af-type-sub);
    }
    .takt p {
      margin: 0 0 var(--af-space-2);
      font: var(--af-type-ui);
    }
    .tiers {
      display: flex;
      flex-wrap: wrap;
      gap: var(--af-space-1) var(--af-space-4);
      font: var(--af-type-meta);
      color: var(--af-text-3);
    }
    .tiers .on {
      color: var(--af-text);
      font-weight: var(--af-weight-strong);
    }
    .pf {
      display: grid;
      grid-template-columns: var(--af-icon-lg) minmax(0, var(--af-frame-mini)) minmax(0, 1fr) var(--af-thumb-md);
      align-items: center;
      gap: var(--af-space-3);
      padding-block: var(--af-space-2);
      min-height: var(--af-thumb-sm);
      font: var(--af-type-ui);
    }
    .pf .name {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .pf .bar {
      height: var(--af-space-1);
      background: var(--af-line);
      overflow: hidden;
    }
    .pf .bar i {
      display: block;
      height: 100%;
      background: var(--kind);
      transform-origin: left center;
      transition: transform var(--af-dur-slow) var(--af-ease-out);
    }
    .pf .n {
      text-align: right;
      font: var(--af-type-meta);
      color: var(--af-text-2);
      font-variant-numeric: tabular-nums;
    }
    .pfs .pf,
    .pfs .pf .bar {
      transition:
        color var(--af-dur-fast) var(--af-ease-std),
        opacity var(--af-dur-fast) var(--af-ease-std);
    }
    .pfs.reading .pf:not(.on) {
      color: var(--af-text-3);
    }
    .pfs.reading .pf:not(.on) .bar {
      opacity: var(--af-chart-dim);
    }
    .pfs.wait .bar i {
      transform: scaleX(0) !important;
      transition: none;
    }
    /* ------------------------------------------------------------ storage */
    .store {
      padding: var(--af-space-4);
      border-bottom: var(--af-border);
    }
    .store-head {
      display: flex;
      align-items: baseline;
      gap: var(--af-space-2);
      margin-bottom: var(--af-space-3);
    }
    .store-head b {
      font: var(--af-type-figure);
      font-variant-numeric: tabular-nums;
      letter-spacing: var(--af-track-figure);
    }
    .store-head span {
      font: var(--af-type-meta);
      color: var(--af-text-2);
    }
    /* The parts as a register: label left, figure right. No proportion bar: without the free disk
         space a full-width bar of the parts always reads full, whatever the total (honest numbers only). */
    .store-backup {
      margin: var(--af-space-3) 0 0;
      font: var(--af-type-meta);
      color: var(--af-text-2);
    }
    /* the download links close the card as a plain sibling of the rows: they take the card's inner inset */
    .group > .store-backup {
      margin: 0;
      padding: var(--af-space-3) var(--af-space-4) var(--af-space-4);
    }
    .free {
      display: inline-flex;
      align-items: center;
      gap: var(--af-space-2);
      font-variant-numeric: tabular-nums;
    }
    .swatch.low {
      --swatch: var(--af-warning);
    }
    .store-legend {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
      font: var(--af-type-ui);
      color: var(--af-text-2);
    }
    .store-legend li {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--af-space-4);
      padding: var(--af-space-1) 0;
    }
    .store-legend b {
      color: var(--af-text);
      font-weight: var(--af-weight-strong);
      font-variant-numeric: tabular-nums;
    }
    .store-legend li,
    .store-legend b {
      transition: color var(--af-dur-fast) var(--af-ease-std);
    }
    .store-legend.reading li:not(.on),
    .store-legend.reading li:not(.on) b {
      color: var(--af-text-3);
    }
    /* the meter's readout sits between the scale and the register */
    .meter-read {
      margin: var(--af-space-3) 0 0;
    }
    .store .readout {
      margin: var(--af-space-2) 0 0;
    }
    /* the exhausted budget's sentence is spaced by the section flow like any block: right under the heading, one flow step above the instrument */
    .budget af-empty[tier="section"] {
      padding-block: 0;
      margin-bottom: var(--af-info-flow);
    }
    /* a frame's facts and its last answer: two lines of the row's meta, so no width decides where "Akku 52 %" breaks
         and every row of the list has the same height */
    .frame-row [slot="meta"] {
      font-variant-numeric: tabular-nums;
    }
    .frame-row [slot="meta"] > span {
      display: block;
    }
    /* When label and path do not fit on one line the path moves under the label; a long path breaks, never truncates. */
    .rowx.pathrow {
      flex-wrap: wrap;
      row-gap: 0;
    }
    .path {
      display: flex;
      align-items: center;
      gap: var(--af-space-2);
      min-width: 0;
      margin-left: auto;
    }
    /* the copy button ends the row: its glyph meets the page's right edge */
    .path > af-icon-button:last-child {
      margin-inline-end: calc((var(--af-icon-size) - var(--af-control-h-sm)) / 2);
    }
    .path code {
      min-width: 0;
      font: var(--af-type-meta);
      color: var(--af-text-2);
      overflow-wrap: anywhere;
    }
    af-menu {
      display: block;
    }
    /* the frames keep their true size relation; a fixed column (FRAME_ROW_SLOT_PX) keeps the names aligned */
    .group > af-list-item + af-list-item,
    .group > af-menu + af-list-item {
      border-top: var(--af-border);
    }
    .mini {
      display: grid;
      /* the drawn frame stands on the row's left edge, wherever its size leaves room */
      place-items: center start;
      width: var(--af-thumb-sm);
    }
    /* ------------------------------------------------------------ about */
    .version {
      margin: calc(-1 * var(--af-space-2)) 0 var(--af-space-3);
      font: var(--af-type-meta);
      color: var(--af-text-2);
      font-variant-numeric: tabular-nums;
    }
    .links {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    /* The rows reach one row padding past the column on both sides, so hover, pressed and focus layers frame the text
         evenly; the links draw the same row as the list item beside them. */
    .links a,
    .links af-list-item {
      margin: 0 calc(-1 * var(--af-space-4));
    }
    .links a {
      display: flex;
      align-items: center;
      gap: var(--af-space-3);
      min-height: var(--af-row-h);
      padding: var(--af-row-pad-y) var(--af-space-4);
      color: var(--af-text);
      font: var(--af-type-ui);
      text-decoration: none;
      transition: var(--af-state-transition);
    }
    @media (hover: hover) {
      .links a:hover {
        background: var(--af-layer-hover);
      }
    }
    .links a:active {
      background: var(--af-layer-pressed);
    }
    .links a af-icon {
      color: var(--af-text-2);
    }
    .links a span {
      flex: 1;
    }
    .links .muted {
      min-height: var(--af-target-min);
      display: flex;
      align-items: center;
      font: var(--af-type-meta);
      color: var(--af-text-2);
    }
    @media (prefers-reduced-motion: reduce) {
      .pf .bar i,
      .pfs .pf,
      .register li,
      .store-legend li {
        transition: none;
      }
      .pfs.wait .bar i {
        transform: none;
      }
    }
  `,
];
