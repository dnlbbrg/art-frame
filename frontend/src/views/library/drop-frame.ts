import { css } from "lit";

/**
 * The frame around the picture area while files are dragged over the library or an open album: ink for the library,
 * the accent for an album ("into this album"). It is an overlay in the area's one grid cell, above the sticky search
 * bar (an outline sits under it and breaks at the toolbar). The scroller cuts a tall area at its bottom, so a second
 * line sticks to the visible edge. The frame stands a space outside the area, so the tiles, the captions and the
 * search field never touch it. A refused drag draws none: the dimmed grid and the danger notice say it.
 */
export const dropFrameStyles = css`
  .mains.drop::after,
  .mains.drop::before {
    content: "";
    grid-area: 1 / 1;
    margin: calc(-1 * var(--af-space-3));
    z-index: var(--af-z-local-6);
    pointer-events: none;
  }
  .mains.drop::after {
    border: var(--af-border-drop);
  }
  .mains.drop::before {
    position: sticky;
    bottom: 0; /* sticky measures the line's border box, the negative margin does not move it: it meets the visible edge */
    align-self: end;
    height: var(--af-rule-w);
    background: var(--af-text);
  }
  .mains.drop.album::after {
    border: var(--af-border-drop-album);
  }
  .mains.drop.album::before {
    background: var(--af-accent);
  }
  .mains.drop.invalid::after,
  .mains.drop.invalid::before {
    display: none;
  }
  /* narrow: the grid runs edge to edge, the frame stays on the area's edge */
  :host([size="narrow"]) .mains.drop::after,
  :host([size="narrow"]) .mains.drop::before {
    margin: 0;
  }
`;
