import { css } from "lit";

/** The styles of the onboarding view (af-view-onboarding) (part 1 of 2, in cascade order). */
export const onboardingViewStyles = css`
  :host {
    display: block;
  }
  /* the page fills the content area down to its bottom edge (through the column's page end padding), so an empty
     state centres in it and the footer sits on that edge in every chapter */
  .wrap {
    display: flex;
    flex-direction: column;
    min-height: var(--_fill, 0);
    margin-bottom: calc(-1 * var(--_end));
  }
  .wrap > af-empty {
    flex: 1;
  }
  /* ------------------------------------------------ chapter register */
  /* wide: the register itself shows the progress (a tick per finished chapter, the current one in strong ink),
     so a hairline closes the header the way the footer's opens it. The four part rule belongs to the narrow
     header, where the register gives way to the step line: four equal parts beside labels of unequal width
     would put no label over its own part. */
  header {
    border-bottom: var(--af-border);
  }
  :host([narrow]) header {
    border-bottom: 0;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--af-space-6);
    padding-bottom: var(--af-space-2);
  }
  /* the first step's mark and the quiet edge buttons hang by their own padding, so their ink meets the gutter */
  .head .register {
    margin-inline-start: calc(-1 * var(--af-space-2));
  }
  .head > af-button[variant="quiet"] {
    margin-inline-end: calc(-1 * (var(--af-button-pad-x) + var(--af-line-w)));
  }
  .rule {
    position: relative;
    display: none;
    grid-template-columns: repeat(4, 1fr);
    gap: var(--af-space-1);
  }
  :host([narrow]) .rule {
    display: grid;
  }
  :host([narrow]) .head {
    padding-bottom: 0;
  }
  .rule span {
    position: relative;
    height: var(--af-rule-w);
    overflow: hidden;
    background: var(--af-line);
  }
  .rule span::after {
    content: "";
    position: absolute;
    inset: 0;
    background: var(--af-text);
    transform-origin: left center;
    transform: scaleX(var(--f, 0));
    transition: transform var(--af-dur-slow) var(--af-ease-out);
  }
  .stepline {
    display: none;
    color: var(--af-text-2);
    font: var(--af-type-meta);
  }
  :host([narrow]) .register {
    display: none;
  }
  :host([narrow]) .stepline {
    display: block;
  }
  /* the step line in the header already says where we are */
  :host([narrow]) .intro .label {
    display: none;
  }
  :host([narrow]) .rule {
    margin-top: var(--af-space-2);
  }
  /* ------------------------------------------------ chapter */
  .chapter {
    flex: 1;
    padding: var(--af-space-10) 0 var(--af-space-12);
    touch-action: pan-y;
  }
  :host([narrow]) .chapter {
    padding: var(--af-space-6) 0 var(--af-space-8);
  }
  .chapter:has(> af-empty) {
    display: grid;
  }
  .intro {
    max-width: var(--af-measure);
    margin-bottom: var(--af-space-8);
  }
  :host([narrow]) .intro {
    margin-bottom: var(--af-space-6);
  }
  h1 {
    margin: 0;
    font: var(--af-type-page);
    text-wrap: balance;
  }
  .lead {
    margin: var(--af-space-3) 0 0;
    color: var(--af-text-2);
    font: var(--af-type-body);
    text-wrap: pretty;
  }
  .tips {
    display: grid;
    gap: var(--af-space-3);
    margin: var(--af-space-4) 0 0;
    color: var(--af-text-2);
    font: var(--af-type-meta);
  }
  .tips dt {
    color: var(--af-text);
    font-weight: var(--af-weight-strong);
  }
  .tips dd {
    margin: 0;
    text-wrap: pretty;
  }
  /* a notice between the intro and the chapter's content keeps the intro's measure and its gap */
  .chapter > af-notice.note {
    max-width: var(--af-measure);
    margin-bottom: var(--af-space-6);
  }
  /* a docs link sits a small step under the text it belongs to (af-help text link), the same under the chapter lead
     and under the examples' text */
  af-help.help {
    margin-top: var(--af-space-3);
  }
  .label {
    display: block;
    margin-bottom: var(--af-space-2);
    color: var(--af-text-2);
    font: var(--af-type-meta);
  }
  h2 {
    margin: 0 0 var(--af-space-2);
    font: var(--af-type-section);
  }
  /* ------------------------------------------------ chapter 1 */
  .fact {
    max-width: var(--af-measure);
    margin: calc(var(--af-space-3) * -1) 0 var(--af-space-6);
    color: var(--af-text-2);
    font: var(--af-type-body);
  }
  .floor-section + .floor-section,
  .room + .room {
    margin-top: var(--af-space-8);
  }
  .floor-heading {
    font: var(--af-type-section);
  }
  h3 {
    margin: 0 0 var(--af-space-2);
    font: var(--af-type-sub);
  }
  .cards {
    display: grid;
    /* a card holds the three size choices of a frame on one line */
    grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--af-popover-max)), 1fr));
    gap: var(--af-space-6);
  }
  :host([narrow]) .cards {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--af-space-4);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--af-space-3);
  }
  /* ------------------------------------------------ chapter 2 */
  .walls {
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--af-popover-max);
    gap: var(--af-space-8);
    align-items: start;
  }
  :host([size="medium"]) .walls,
  :host([narrow]) .walls {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--af-space-6);
  }
  .places {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--af-space-2);
    margin-bottom: var(--af-space-4);
  }
  .places af-segmented-nav {
    min-width: 0;
    height: var(--af-target-min);
  }
  af-wall-stage {
    --stage-radius: var(--af-radius-md);
  }
  .stage-hint {
    margin: var(--af-space-3) 0 0;
    color: var(--af-text-2);
    font: var(--af-type-meta);
  }
  .panel {
    display: grid;
    gap: var(--af-space-6);
  }
  .switches {
    display: grid;
    border-top: var(--af-border);
  }
  .switches af-switch {
    border-bottom: var(--af-border);
    padding: var(--af-space-1) 0;
  }
  /* the notice and its one action stacked: the panel column is too narrow to hold them side by side */
  .photo-error {
    display: grid;
    justify-items: start;
    gap: var(--af-space-2);
  }
  .helper {
    margin: var(--af-space-2) 0 0;
    color: var(--af-text-2);
    font: var(--af-type-meta);
  }
  /* the own photo tile: same 3 : 2 thumb and name as the shipped walls, the thumb is a dropzone */
  .own {
    width: 100%;
  }
  /* the name stays at full strength: only the dropzone dims, and not while a photo is arriving */
  .own[disabled] {
    opacity: 1;
  }
  .own[disabled]:not([aria-busy="true"]) .own-zone {
    opacity: var(--af-disabled-opacity);
  }
  .own[aria-busy="true"],
  .upload[aria-busy="true"] {
    opacity: 1;
    cursor: default;
  }
  .own-zone {
    display: grid;
    place-items: center;
    align-content: center;
    gap: var(--af-space-1);
    aspect-ratio: 3 / 2;
    padding: var(--af-space-2);
    border: var(--af-border-dashed);
    border-radius: var(--af-radius-md);
    color: var(--af-text-2);
    font: var(--af-type-meta);
    text-align: center;
    transition: var(--af-state-transition);
  }
  .own-zone small {
    font: var(--af-type-caption);
  }
  @media (hover: hover) {
    /* one hover cue: the layer; a drag over it (.over) also draws the solid ink edge */
    .own:hover:not([disabled]) .own-zone {
      background: var(--af-layer-hover);
    }
  }
  .own.over .own-zone {
    border-style: solid;
    border-color: var(--af-text);
    background: var(--af-layer-hover);
    color: var(--af-text);
  }
  .own:active:not([disabled]) .own-zone {
    background: var(--af-layer-pressed);
  }
  .own-name {
    color: var(--af-text);
    font: var(--af-type-ui);
  }
  .own-zone .progress {
    width: 70%;
  }
  /* ------------------------------------------------ chapter 3 */
  .pick {
    display: grid;
    grid-template-columns: minmax(0, 1fr) var(--af-popover-max);
    gap: var(--af-space-8);
    align-items: start;
  }
  :host([size="medium"]) .pick,
  :host([narrow]) .pick {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--af-space-6);
  }
  .tiles {
    --_gap: var(--af-space-3);
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(var(--af-tile-min), 1fr));
    gap: var(--_gap);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  :host([narrow]) .tiles {
    --_gap: var(--af-space-2);
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  /* the upload tile spans two columns: icon, label and format hint never fit a single square at 390 px */
  .tiles > li.up {
    grid-column: span 2;
    container-type: inline-size;
  }
  .upload {
    display: block;
    height: 100%;
  }
`;
