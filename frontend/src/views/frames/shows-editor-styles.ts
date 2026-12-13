/** Styles of the shows editor sheet (what a frame shows). */
import { css } from "lit";

export const showsEditorStyles = css`
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--af-space-6);
    padding: var(--af-space-1) 0 var(--af-space-4);
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--af-space-2);
    font: var(--af-type-ui-strong);
  }
  .live {
    margin: 0;
    max-width: var(--af-measure);
    font: var(--af-type-body);
    color: var(--af-text);
    text-wrap: pretty;
  }
  .helper {
    margin-top: var(--af-space-2);
    font: var(--af-type-meta);
    color: var(--af-text-2);
  }
  .helper.warn {
    color: var(--af-warning-text);
  }
  .helper.err {
    color: var(--af-danger-text);
  }
  .group {
    border: var(--af-border);
    border-radius: var(--af-radius-md);
    overflow: hidden;
  }
  .group > af-list-item {
    border-bottom: var(--af-border);
  }
  .group > af-list-item:last-child {
    border-bottom: 0;
  }
  /* the empty state of the chosen Alben option: its text starts where the option's own text starts */
  .group > .albums-empty {
    padding-inline: calc(var(--af-row-inset) + var(--af-lead-w) + var(--af-lead-gap)) var(--af-row-inset);
    border-bottom: var(--af-border);
  }
  .group af-disclosure {
    border-top: 0;
  }
  /* the album list sits inside the source group: one frame, so the inner group draws no border of its own */
  .group af-disclosure .group {
    border: 0;
    border-radius: 0;
  }
  .group af-disclosure .group > af-list-item:last-child {
    border-bottom: 0;
  }
  .cover {
    flex: none;
    width: var(--af-thumb-xs);
    aspect-ratio: 3 / 4;
    border-radius: var(--af-radius-xs);
    background: var(--af-pressed);
    outline: var(--af-line-w) solid var(--af-line-on-text);
    outline-offset: calc(-1 * var(--af-line-w));
  }
  .picture {
    flex: none;
    width: var(--af-thumb-xs);
    aspect-ratio: 3 / 4;
    border-radius: var(--af-radius-xs);
    overflow: hidden;
  }
  .order {
    min-width: var(--af-space-4);
    text-align: end;
    font: var(--af-type-meta);
    font-variant-numeric: tabular-nums;
    color: var(--af-text-2);
  }
  .range {
    font: var(--af-type-meta);
    font-variant-numeric: tabular-nums;
    color: var(--af-text-2);
  }
  .empty {
    color: var(--af-warning-text);
  }
  .stale {
    opacity: var(--af-dim-stale);
  }
  .meta-sk {
    display: block;
    --af-skeleton-w: 70%;
  }
  .row2 {
    display: flex;
    flex-wrap: wrap;
    gap: var(--af-space-3);
    align-items: center;
    padding: var(--af-space-2) var(--af-row-inset) var(--af-space-3);
  }
  .row2 af-segmented {
    flex: 0 1 var(--af-tile-min);
  }
  .interval {
    flex: none;
  }
  .span {
    display: flex;
    flex-direction: column;
    gap: var(--af-space-3);
  }
  .times {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--af-space-3);
  }
  .send {
    margin-top: var(--af-space-3);
  }
  .link-row {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--af-space-3);
  }
  .link-row p {
    margin: 0;
    font: var(--af-type-body);
    color: var(--af-text);
  }
  .back .helper {
    max-width: var(--af-measure);
  }
  .footer {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--af-space-2);
    padding-bottom: var(--af-space-3);
  }
  .cost {
    margin: 0;
    max-width: var(--af-measure);
    font: var(--af-type-meta);
    color: var(--af-text-2);
    transition: opacity var(--af-dur-base) var(--af-ease-std);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--af-space-3);
  }
  .costs {
    display: flex;
    flex-direction: column;
    gap: var(--af-space-2);
  }
  .actions .spacer {
    flex: 1;
  }
  .err {
    margin: 0;
    font: var(--af-type-meta);
    color: var(--af-danger-text);
  }
`;
