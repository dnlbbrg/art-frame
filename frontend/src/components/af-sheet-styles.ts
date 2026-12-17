import { css } from "lit";

/** The sheet's look in every mode: side, docked, bottom and dialog, with the scrim and the grab handle. */
export const sheetStyles = css`
  :host {
    display: contents;
  }
  /* The layer lives in the top layer (popover API, see top-layer.ts) and covers the panel's box,
         set inline from panelBox(): the scrim dims the whole panel, whatever page opened the sheet.
         The UA popover box is reset. --_top keeps the panel below an open banner. */
  .layer {
    position: fixed;
    inset: 0;
    z-index: var(--af-z-sheet);
    display: flex;
    box-sizing: border-box;
    width: auto;
    height: auto;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: var(--_top, 0px) 0 0;
    border: 0;
    overflow: visible;
    background: transparent;
    color: inherit;
    pointer-events: none;
    --_gap: var(--af-space-6);
  }
  .layer[style] {
    inset: auto;
  }
  /* the same breathing space on every side of a desktop sheet or dialog */
  .layer.mode-side,
  .layer.mode-dialog {
    padding: calc(var(--_top, 0px) + var(--_gap)) var(--_gap) var(--_gap);
  }
  .layer.mode-dialog {
    z-index: var(--af-z-dialog);
    align-items: center;
    justify-content: center;
  }
  .layer.mode-side {
    justify-content: flex-end;
  }
  /* Docked (wide): beside the page, below the toolbar and an open banner, the same gap and
         corners as the overlay sheet; the page makes room for its width plus one gap. */
  .layer.mode-docked {
    justify-content: flex-end;
    padding: calc(max(var(--af-toolbar-h), var(--_top, 0px)) + var(--_gap)) var(--_gap) var(--_gap);
  }
  .layer.mode-bottom {
    align-items: flex-end;
  }
  /* The scrim catches every click outside the panel; its dimming leaves out the band of a banner
         in sight (--_bt to --_top), so a lost connection stays readable at full contrast while a
         sheet is open. The banner stays out of the sheet's focus trap. --_hit takes the scrim out of
         the hit test that looks for the banner. */
  .scrim {
    position: absolute;
    inset: 0;
    pointer-events: var(--_hit, auto);
  }
  .scrim::before {
    content: "";
    position: absolute;
    inset: 0;
    background: var(--af-scrim);
    clip-path: polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, 0 var(--_bt, 0px), 100% var(--_bt, 0px), 100% var(--_top, 0px), 0 var(--_top, 0px), 0 var(--_bt, 0px));
  }
  .panel {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--af-surface-raised);
    color: var(--af-text);
    box-shadow: var(--af-shadow-overlay);
    pointer-events: auto;
    will-change: transform;
    /* one content inset per panel: the title, the body and the footer's actions start and end on it, and slotted
       content that pads itself (a framed body has no inset of its own) reads it too */
    --af-sheet-inset: var(--af-space-5);
  }
  .mode-side .panel,
  .mode-docked .panel {
    width: min(var(--af-side-sheet), 100%);
    height: 100%;
    border-radius: var(--af-radius-md);
    overflow: hidden;
  }
  .mode-docked .panel {
    width: min(var(--af-side-sheet), 100%);
    height: 100%;
  }
  .mode-docked .panel {
    border: var(--af-border);
    box-shadow: var(--af-shadow-rest);
  }
  .mode-dialog .panel {
    width: min(var(--af-measure), 100%);
    max-height: 100%;
    border-radius: var(--af-radius-md);
    padding: var(--af-space-6);
    --af-sheet-inset: var(--af-space-6);
  }
  /* One top inset for every bottom sheet (at least 64 px, more below a notch): no sheet ever
         reaches up to the top edge, its content scrolls inside instead. */
  .mode-bottom .panel {
    --_inset: max(var(--af-space-16), calc(var(--af-safe-top) + var(--af-space-12)));
    width: 100%;
    max-height: 50%;
    border-radius: var(--af-radius-lg) var(--af-radius-lg) 0 0;
    padding-bottom: var(--af-safe-bottom);
    overflow: hidden;
    --af-sheet-inset: var(--af-space-4);
  }
  /* every bottom sheet without a peek detent takes the height its content needs (up to full):
         its options and the card it confirms are never cut while half the screen stays empty */
  .mode-bottom .panel.fit {
    max-height: calc(100% - var(--_inset));
  }
  .mode-bottom .panel.full {
    max-height: calc(100% - var(--_inset));
    height: calc(100% - var(--_inset));
  }
  /* A picture carried out of the sheet onto the page under it (aside): the panel slides down out of sight and
         the scrim clears, so the frames below take the drop. Only the individual translate moves, so a grip drag's
         inline transform and the open and close animations stay untouched. */
  .panel {
    transition:
      translate var(--af-dur-slow) var(--af-ease-out),
      opacity var(--af-dur-fast) var(--af-ease-std);
  }
  /* the dimming fades, not the scrim: a grip drag sets the scrim's own opacity as it follows the finger */
  .scrim::before {
    transition: opacity var(--af-dur-slow) var(--af-ease-out);
  }
  :host([aside]) .layer.mode-bottom .panel {
    translate: 0 100%;
  }
  :host([aside]) .layer:not(.mode-bottom) .panel {
    opacity: 0;
  }
  :host([aside]) .scrim {
    pointer-events: none;
  }
  :host([aside]) .scrim::before {
    opacity: 0;
  }
  @media (prefers-reduced-motion: reduce) {
    :host([aside]) .layer.mode-bottom .panel {
      translate: none;
      opacity: 0;
    }
  }
  .grip {
    flex: none;
    touch-action: none;
    cursor: grab;
  }
  .handle {
    display: none;
    width: var(--af-space-8);
    height: var(--af-space-1);
    margin: var(--af-space-2) auto 0;
    background: var(--af-line-strong);
    border-radius: var(--af-radius-xs);
  }
  .mode-bottom .handle {
    display: block;
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--af-space-1);
    min-height: var(--af-toolbar-h);
    padding: 0 var(--af-sheet-inset);
    border-bottom: var(--af-border);
  }
  /* the close button hangs by its glyph's inset: the x ends on the content edge like the footer's actions */
  .close {
    margin-inline-end: calc((var(--af-icon-size) - var(--af-control-h)) / 2);
  }
  .mode-dialog header {
    min-height: 0;
    padding: 0 0 var(--af-space-3);
    border: 0;
  }
  .mode-dialog .close,
  .mode-dialog ::slotted([slot="header-actions"]) {
    display: none;
  }
  h2 {
    flex: 1;
    min-width: 0;
    margin: 0;
    font: var(--af-type-title);
    letter-spacing: var(--af-track-title);
    padding-block: var(--af-space-2);
    overflow-wrap: anywhere;
    text-wrap: balance;
  }
  /* the title is a focus target for screen readers, not a control: no ring */
  h2:focus-visible {
    outline: none;
    box-shadow: none;
  }
  .body {
    flex: 1;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    padding: var(--af-sheet-inset);
    /* a view that scrolls something into view here says how far from the edges it stops (the body is the scroller, a slotted child cannot set it) */
    scroll-padding-block: var(--af-sheet-scroll-pad-start, 0) var(--af-sheet-scroll-pad-end, 0);
    font: var(--af-type-body);
    /* the body pads: an empty state in a sheet adds no gutter of its own */
    --af-empty-inline: 0px;
  }
  .mode-dialog .body {
    padding: 0;
  }
  /* list rows slotted into a padded body hang by their row inset: their words start on the content edge and their
     hover fill reaches into the padding */
  .layer:not(.framed) .body ::slotted(af-list-item) {
    margin-inline: calc(-1 * var(--af-row-inset));
  }
  .skeleton-body {
    display: contents;
  }
  footer {
    flex: none;
    display: flex;
    justify-content: flex-end;
    gap: var(--af-space-2);
    padding: var(--af-space-4) var(--af-sheet-inset);
    border-top: var(--af-border);
  }
  .mode-dialog footer {
    padding: var(--af-space-6) 0 0;
    border: 0;
  }
  footer[hidden] {
    display: none;
  }
  :host([narrow]) .mode-dialog footer {
    flex-direction: column-reverse;
  }
  /* on a phone every option row in the sheet is a full touch target (filter register list) */
  .mode-bottom .body {
    padding: var(--af-sheet-inset);
    --af-register-row: var(--af-target-min);
  }
  /* the title stands on the body's left edge */
  .mode-bottom:not(.framed) header {
    padding-inline-start: var(--af-sheet-inset);
  }

  /* Sized dialogs (size="sm|md|lg|xl"): a framed panel with title, sub line and close in a
         header row, a body that scrolls between fades and a ruled footer. Replaces the per-view
         wide dialogs. */
  .framed.mode-dialog .panel {
    width: min(var(--_w), 100%);
    max-height: min(var(--_h), 100%);
    padding: 0;
    overflow: hidden;
    --af-sheet-inset: var(--af-space-6);
  }
  :host([size="sm"]) .framed {
    --_w: var(--af-dialog-sm);
    --_h: calc(var(--af-measure) + 2 * var(--af-space-10));
  }
  :host([size="md"]) .framed {
    --_w: var(--af-measure);
    --_h: var(--af-dialog-lg);
  }
  :host([size="lg"]) .framed {
    --_w: var(--af-dialog-lg);
    --_h: calc(var(--af-dialog-lg) + 2 * var(--af-space-10));
  }
  :host([size="xl"]) .framed {
    --_w: var(--af-dialog-xl);
    --_h: var(--af-dialog-lg);
  }
  :host([size="xl"]) .framed.mode-dialog .panel {
    height: min(var(--_h), 100%);
  }
  .framed.mode-dialog header {
    align-items: flex-start;
    padding: var(--af-space-5) var(--af-sheet-inset) var(--af-space-3);
  }
  .framed.mode-dialog .close {
    display: inline-flex;
  }
  /* a sized dialog keeps its guide mark, as the phone sheet does: on the close button's line */
  .framed.mode-dialog ::slotted([slot="header-actions"]) {
    display: inline-flex;
    align-items: center;
    height: var(--af-control-h);
  }
  .titles {
    flex: 1;
    min-width: 0;
  }
  /* the meta line wraps: a long frame name is never cut */
  .sub {
    margin-top: var(--af-space-0);
    color: var(--af-text-2);
    font: var(--af-type-meta);
    overflow-wrap: anywhere;
    text-wrap: pretty;
  }
  .well {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  .framed .body {
    padding: 0 0 var(--af-space-4);
  }
  /* fades hint at content that scrolls out of view above or below */
  .fade {
    position: absolute;
    left: 0;
    right: 0;
    height: var(--af-scroll-fade-h);
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--af-dur-fast) var(--af-ease-std);
  }
  .fade.top {
    top: 0;
    background: linear-gradient(var(--af-surface-raised), transparent);
    border-top: var(--af-border);
  }
  .fade.bottom {
    bottom: 0;
    background: linear-gradient(transparent, var(--af-surface-raised));
  }
  .fade.on {
    opacity: 1;
  }
  .framed.mode-dialog footer {
    flex-wrap: wrap;
    align-items: center;
    gap: var(--af-space-3);
    padding: var(--af-space-4) var(--af-sheet-inset);
    border-top: var(--af-border);
  }
  /* the meta line keeps the framed dialog header's bottom space instead of touching the rule */
  .mode-bottom .titles {
    padding-bottom: var(--af-space-3);
  }
  /* One footer for every sheet on a phone: the actions side by side in equal halves, Abbrechen
         bordered on the left, the action on the right. A label that does not fit its half wraps both
         onto their own full-width rows (never an ellipsis); a lone action and any line of text take
         the whole row. Quiet buttons get their line here (--af-button-quiet-line), so a cancel never
         floats as bare text next to a filled button. */
  .mode-bottom footer,
  .framed.mode-bottom footer {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--af-space-3);
    padding: var(--af-space-3) var(--af-sheet-inset);
    --af-button-quiet-line: var(--af-line-strong);
  }
  .mode-bottom footer ::slotted(*) {
    flex: 1 1 100%;
    min-width: 0;
  }
  .mode-bottom footer ::slotted(af-button) {
    flex: 1 1 calc((100% - var(--af-space-3)) / 2);
    min-width: fit-content;
  }
`;
