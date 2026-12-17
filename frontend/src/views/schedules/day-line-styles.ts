import { css } from "lit";
import { baseStyles } from "../../styles/base";

/** The styles of af-sleep-day-line, split out to keep the component file small. */
export const sleepDayLineStyles = [
  baseStyles,
  css`
    :host {
      display: block;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: var(--af-space-1) var(--af-space-4);
      margin-bottom: var(--af-space-4);
    }
    h2 {
      margin: 0;
      font: var(--af-type-section);
    }
    .date {
      font: var(--af-type-meta);
      color: var(--af-text-2);
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: var(--af-space-1) var(--af-space-4);
      margin: 0 0 0 auto;
      padding: 0;
      list-style: none;
      font: var(--af-type-meta);
      color: var(--af-text-2);
    }
    .legend li {
      display: flex;
      align-items: center;
      gap: var(--af-space-2);
    }
    .key {
      display: block;
      flex: none;
      width: var(--af-space-6);
    }
    .key.rest {
      height: var(--af-tl-rest);
      border-radius: var(--af-radius-xs);
      background: var(--af-text);
    }
    .key.run {
      height: var(--af-tl-run);
      background: var(--af-line-strong);
    }
    .key.change {
      width: var(--af-rule-w);
      height: var(--af-tl-tick);
      background: var(--af-text);
    }
    .empty {
      margin: 0;
      max-width: var(--af-measure);
      font: var(--af-type-body);
      color: var(--af-text-2);
    }
    .grid {
      display: grid;
      grid-template-columns: var(--af-tl-name) minmax(0, 1fr);
      column-gap: var(--af-space-4);
      border-bottom: var(--af-border);
    }
    .grid.fig {
      grid-template-columns: var(--af-tl-name) minmax(0, 1fr) var(--af-tl-fig);
    }
    .row {
      display: contents;
    }
    .name {
      align-self: center;
      min-width: 0;
      font: var(--af-type-ui-strong);
      overflow-wrap: anywhere;
    }
    .axis {
      position: relative;
      height: var(--af-space-6);
      font: var(--af-type-meta);
      color: var(--af-text-2);
    }
    .axis span {
      position: absolute;
      top: 0;
      white-space: nowrap;
      transform: translateX(-50%);
    }
    .axis span[data-h="0"] {
      transform: none;
    }
    .axis span[data-h="24"] {
      transform: translateX(-100%);
    }
    .axis span[hidden] {
      display: none;
    }
    /* the current time shares the hour labels' size and line, so every label of the axis sits on one baseline; weight and ink set it apart */
    .axis .now {
      color: var(--af-text);
      font: var(--af-type-meta);
      font-weight: var(--af-weight-strong);
    }
    .figure {
      align-self: center;
      text-align: right;
      font: var(--af-type-ui);
      color: var(--af-text);
    }
    .figure.axis-head {
      align-self: end;
      font: var(--af-type-meta);
      color: var(--af-text-2);
      text-wrap: balance;
    }
    .figure b {
      font: var(--af-type-ui-strong);
      font-variant-numeric: tabular-nums;
    }
    .figure.quiet {
      color: var(--af-text-2);
    }
    .track {
      position: relative;
      height: var(--af-tl-row);
      border-top: var(--af-border);
    }
    /* scoped to the track: the legend keys carry the same class names and must stay in the flow */
    .track .rest,
    .track .run,
    .track .tick,
    .track .nowline {
      position: absolute;
    }
    .track .rest {
      top: 50%;
      height: var(--af-tl-rest);
      margin-top: calc(var(--af-tl-rest) / -2);
      border-radius: var(--af-radius-xs);
      background: var(--af-text);
    }
    .track .run {
      top: 50%;
      height: var(--af-tl-run);
      margin-top: calc(var(--af-tl-run) / -2);
      background: var(--af-line-strong);
    }
    .track .tick {
      top: 50%;
      width: var(--af-rule-w);
      height: var(--af-tl-tick);
      margin: calc(var(--af-tl-tick) / -2) 0 0 calc(var(--af-rule-w) / -2);
      background: var(--af-text);
    }
    .rest-name {
      position: absolute;
      top: 50%;
      margin-top: calc(-1 * var(--af-tl-rest) / 2 - var(--af-space-6));
      font: var(--af-type-meta);
      color: var(--af-text-2);
      white-space: nowrap;
      overflow: hidden;
    }
    .rest-name.after-now {
      padding-left: var(--af-space-1);
    }
    .rest-name[hidden] {
      display: none;
    }
    .track .nowline {
      top: 0;
      bottom: 0;
      width: var(--af-line-w);
      margin-left: calc(var(--af-line-w) / -2);
      background: var(--af-text); /* one text-ink line through every row, full track height so it is told apart from the 12 px change ticks */
    }
    .notes {
      margin-top: var(--af-space-4);
    }
    .summary {
      margin: var(--af-space-4) 0 var(--af-space-2);
      max-width: var(--af-measure);
      font: var(--af-type-ui);
    }
    .battery {
      display: grid;
      grid-template-columns: var(--af-tl-name) minmax(0, 1fr);
      column-gap: var(--af-space-4);
      margin: 0;
      font: var(--af-type-meta);
      row-gap: var(--af-space-2);
    }
    .battery dt {
      margin: 0;
      color: var(--af-text);
    }
    .battery dd {
      margin: 0;
      max-width: var(--af-measure);
      color: var(--af-text-2);
    }
    .notes af-disclosure {
      margin-top: var(--af-space-3);
    }
    .notes p {
      margin: 0 0 var(--af-space-2);
      font: var(--af-type-meta);
      color: var(--af-text-2);
      max-width: var(--af-measure);
    }
    /* narrow: one block per frame, its name and figure on one line, the whole day under it at full width */
    :host([narrow]) .grid,
    :host([narrow]) .grid.fig {
      display: block;
    }
    :host([narrow]) .row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      column-gap: var(--af-space-3);
      padding-top: var(--af-space-2);
    }
    :host([narrow]) .row .track {
      grid-column: 1 / -1;
    }
    :host([narrow]) .axis-row {
      display: grid;
      grid-template-columns: 1fr;
    }
    :host([narrow]) .axis-row .figure {
      text-align: right;
    }
    :host([narrow]) .battery {
      display: block;
    }
    :host([narrow]) .battery dd {
      margin-bottom: var(--af-space-3);
    }
  `,
];
