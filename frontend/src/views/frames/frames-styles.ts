/** Shared styles of the Frames screens: the content column inset and the status square. */
import { css } from "lit";

export const frameTokens = css`
  :host {
    /* the content column's edge (OWN2): the wall is full bleed, its content lines up with every other view */
    --fr-inline: max(var(--af-gutter), calc((100% - var(--af-content-max)) / 2 + var(--af-gutter)));
  }
  /* one page surface under the frames and their sections, as on every other view: the list, the
     detail's stage and the sections beside or under it share the page ground and are set apart by
     spacing and a hairline, never by a second, darker grey */
  .surround {
    background-color: var(--af-surface-ground);
  }
  .sq {
    display: inline-block;
    flex: none;
    width: var(--af-mark);
    height: var(--af-mark);
    background: var(--swatch, var(--af-idle));
  }
`;
