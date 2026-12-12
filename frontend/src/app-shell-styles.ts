import { css } from "lit";

/** The panel shell's look: the host box bounded to the viewport, main, the boot screen, the drop card and the toast host. */
export const shellStyles = css`
  :host {
    position: relative;
    display: block;
    /* Home Assistant gives a custom panel no definite height: bound it to the viewport below its
           own top edge (--af-host-top, measured) so main never grows and every page scrolls inside its
           layer (LIVE1, LIVE2, OWN1). A parent with a definite height still wins through max-height. */
    height: calc(100vh - var(--af-host-top, 0px));
    height: calc(100dvh - var(--af-host-top, 0px));
    max-height: 100%;
    min-height: 0;
    overflow: hidden;
    background: var(--af-surface-ground);
    color: var(--af-text);
  }
  .root {
    height: 100%;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  /* main is a non-scrolling frame: each page scrolls in its own layer of the outlet which also carries the side sheet padding and the content column. Wide and medium:
         main ends above the strip the floating delivery dock covers, so the dock never lies over a
         row, at rest or scrolled. Pages that run their ground under the dock (ownsDock: the wall, the
         frame detail whose stage column reaches the bottom edge) keep the full height instead and get
         the strip as --af-dock-h: the outlet layer pads its scroll end by it, the page pulls its ground
         back under the dock with a negative margin and clears it itself. */
  main {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    padding-bottom: var(--af-dock-reserve, 0px);
  }
  main.own-dock {
    --af-dock-h: var(--af-dock-reserve, 0px);
    padding-bottom: 0;
  }
  /* bootstrap states (booting, failed, not set up) live outside the outlet */
  .boot {
    position: absolute;
    inset: 0;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-gutter: stable;
  }
  /* the frames of an earlier bootstrap beside a failure statement: two to a row, one scale */
  .objects {
    display: flex;
    flex-wrap: wrap;
    gap: var(--af-space-4);
    max-width: calc(var(--af-tile-min) * 2 + var(--af-space-4));
  }
  .objects af-frame {
    --af-frame-w: var(--af-tile-min);
  }
  /* the first load: words and one thin line, centred in the free area */
  .column.centre {
    display: grid;
    align-content: center;
    justify-items: center;
  }
  .centre af-skeleton-gate {
    width: min(100%, var(--af-statement-max));
  }
  /* a view's bottom bar (the library selection bar) lifts the dock above itself */
  af-dock {
    margin-bottom: var(--af-selbar-lift, 0px);
    transition: margin-bottom var(--af-dur-base) var(--af-ease-out);
  }
  @media (prefers-reduced-motion: reduce) {
    af-dock {
      transition: none;
    }
  }
  /* whole-panel drop target while files are dragged in */
  .drop {
    position: absolute;
    inset: 0;
    z-index: var(--af-z-dialog);
    display: grid;
    place-items: center;
    padding: var(--af-space-6);
    background: var(--af-scrim-soft);
    pointer-events: none;
    animation: drop-in var(--af-dur-fast) var(--af-ease-out);
  }
  .drop::before {
    content: "";
    position: absolute;
    inset: var(--af-space-4);
    border: var(--af-border-drop);
    border-radius: var(--af-radius-md);
  }
  .drop-card {
    display: grid;
    justify-items: center;
    gap: var(--af-space-2);
    color: var(--af-text);
    text-align: center;
  }
  .drop-card af-icon {
    color: var(--af-accent-text);
  }
  .drop-card strong {
    font: var(--af-type-title);
  }
  .drop-card span {
    color: var(--af-text-2);
    font: var(--af-type-meta);
  }
  @keyframes drop-in {
    from {
      opacity: 0;
    }
  }
  /* the same column as the outlet's layers: one content width, one gutter scale */
  .column {
    box-sizing: border-box;
    max-width: var(--af-content-max);
    margin: 0 auto;
    padding: var(--af-page-top) max(var(--af-gutter), var(--af-safe-right)) var(--af-page-end) max(var(--af-gutter), var(--af-safe-left));
  }
  .column.bleed {
    max-width: none;
    padding: 0;
  }
  /* a full-bleed screen's skeleton fills the content area like the screen will */
  .column.fill {
    height: 100%;
  }
  af-toast-host {
    z-index: var(--af-z-toast);
  }
  a.skip {
    position: absolute;
    left: var(--af-space-2);
    top: var(--af-space-2);
    z-index: var(--af-z-tooltip);
    padding: var(--af-space-2) var(--af-space-3);
    background: var(--af-surface-inverse);
    color: var(--af-text-on-inverse);
    border-radius: var(--af-radius-sm);
    font: var(--af-type-ui);
    transform: translateY(-200%);
  }
  a.skip:focus-visible {
    transform: none;
  }
`;
