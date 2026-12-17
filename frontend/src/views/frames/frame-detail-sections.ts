/** The frame detail's sections on the page ground (af-frame-detail, appended after its own styles). */
import { css } from "lit";

export const frameDetailSectionStyles = css`
  /* ------------------------------------------------------------ sections on the page ground */
  /* the rhythm of the sections is sectionStyles; nothing here adds a margin to them */
  /* one column: the battery sits outside .body, so it brings the page gutter itself (as a margin, so its
     hairline runs in the column like the others) */
  .one section.battery {
    margin-inline: var(--fr-inline);
  }
  .bat-figure {
    display: flex;
    flex-direction: column;
    gap: var(--af-info-sub-gap);
    max-width: var(--af-measure);
  }
  .bat-pct {
    display: inline-flex;
    align-items: center;
    gap: var(--af-space-2);
    font: var(--af-type-figure);
    font-variant-numeric: tabular-nums;
  }
  .bat-pct.warn {
    color: var(--af-warning-text);
  }
  .bat-pct.low {
    color: var(--af-danger-text);
  }
  .bat-head {
    margin: 0;
    font: var(--af-type-body);
    text-wrap: pretty;
  }
  .bat-small {
    margin: 0;
    font: var(--af-type-meta);
    color: var(--af-text-2);
    text-wrap: pretty;
  }
  .bat-small a {
    color: var(--af-accent-text);
  }
  .bat-more {
    display: flex;
    flex-direction: column;
    gap: var(--af-info-sub-gap);
    max-width: var(--af-measure);
  }
  .sq.soon {
    --swatch: var(--af-warning);
    outline: var(--af-line-w) solid var(--af-warning-edge);
  }
  /* the forecast's warning line is a status square and its text, as in a notice: the square beside the first line, the text apart from it */
  .bat-head.soon {
    display: flex;
    align-items: flex-start;
    gap: var(--af-space-3);
  }
  .bat-head .sq.soon {
    margin-top: calc((1lh - var(--af-mark)) / 2);
  }
  .row-chev {
    color: var(--af-text-2);
  }
  /* a text action under its text: a block of its own width, its label on the
     text's left edge (a link has no padding or border), the text action gap above it */
  p + .more-link,
  dl + .more-link {
    display: flex;
    width: fit-content;
    margin-top: var(--af-text-action-gap);
  }
  /* the device data links: one row each, a full touch target tall, so none overlaps the hit area of the next */
  .data-links {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--af-text-action-gap);
    margin-top: var(--af-text-action-gap);
  }
  .data-links > * {
    display: inline-flex;
    align-items: center;
    min-height: var(--af-target-min);
    font: var(--af-type-ui);
  }
  .rows {
    display: block;
  }
  /* the control, then its caption under it, on every width */
  .orient-row {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--af-space-3);
  }
  .orient-row af-segmented {
    flex: 0 0 auto;
    min-width: var(--af-toolbar-field-w);
  }
  .orient-help {
    margin: 0;
    font: var(--af-type-meta);
    color: var(--af-text-2);
    text-wrap: pretty;
  }
  dl {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: var(--af-space-2) var(--af-space-6);
    margin: var(--af-info-head-gap) 0 0;
    font: var(--af-type-ui);
    font-weight: var(--af-weight-regular);
  }
  dt {
    color: var(--af-text-2);
  }
  dd {
    display: flex;
    align-items: center;
    gap: var(--af-space-2);
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
    font-variant-numeric: tabular-nums;
  }
  dd.id {
    font: var(--af-type-code);
  }
  .doomed {
    display: flex;
    align-items: center;
    gap: var(--af-space-3);
    margin-top: var(--af-space-4);
    padding: var(--af-space-3);
    background: var(--af-surface-sunken);
    border-radius: var(--af-radius-sm);
  }
  .doomed af-image {
    flex: none;
    width: var(--af-thumb-short);
    height: var(--af-thumb-long);
    border-radius: var(--af-radius-xs);
  }
  .doomed-text {
    min-width: 0;
  }
  .doomed-title {
    font: var(--af-type-picture);
    overflow-wrap: anywhere;
  }
  .doomed-saved {
    display: flex;
    align-items: center;
    gap: var(--af-space-1);
    margin-top: var(--af-space-1);
    color: var(--af-success-text);
    font: var(--af-type-meta);
  }
  @media (prefers-reduced-motion: reduce) {
    .back af-icon {
      transition: none;
    }
  }
`;
