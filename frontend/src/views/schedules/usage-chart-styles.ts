import { css } from "lit";
import { baseStyles } from "../../styles/base";

/**
 * The colour of the columns and bars: the chart token of the kind given in `kind` (tokens 8a). The
 * counts per hour and per day carry no kinds, so the charts take the kind with the most calls today.
 */
const kindColour = css`
  :host {
    --kind: var(--af-chart-status);
  }
  :host([kind="confirm"]) {
    --kind: var(--af-chart-confirm);
  }
  :host([kind="command"]) {
    --kind: var(--af-chart-command);
  }
`;

/**
 * The readout line over a chart: what the pointer, the finger or the keyboard points at, in
 * figures; at rest the chart's most useful figure. It keeps room for two lines in a narrow column, so a longer
 * readout never pushes the chart down while the pointer moves.
 */
export const readoutStyles = css`
  .readout {
    margin: 0 0 var(--af-space-2);
    min-height: 1lh;
    font: var(--af-type-meta);
    color: var(--af-text-2);
    font-variant-numeric: tabular-nums;
    text-wrap: pretty;
  }
  .readout.on {
    color: var(--af-text);
  }
  @container (width < 480px) {
    .readout {
      min-height: 2lh;
    }
  }
  /* the chart itself is the keyboard stop: the arrows move the readout along it */
  [role="slider"] {
    touch-action: pan-y;
    cursor: crosshair;
  }
`;

/** The styles of af-day-curve. */
export const dayCurveStyles = [
  baseStyles,
  kindColour,
  readoutStyles,
  css`
    :host {
      display: block;
      --curve-h: var(--af-chart-h);
    }
    .wrap {
      container-type: inline-size;
    }
    /* The share label sits above the share rule, outside the plot, so the cumulative line never runs into it. */
    .plot {
      position: relative;
      height: var(--curve-h);
      margin-top: var(--af-space-5);
      border-bottom: var(--af-border);
    }
    @container (width < 480px) {
      .plot {
        height: calc(var(--af-chart-h) - var(--af-space-8));
      }
    }
    .scale {
      position: absolute;
      left: 0;
      right: 0;
      top: 0;
      border-top: var(--af-line-w) dashed var(--af-line-strong);
    }
    .scale.mid {
      top: 50%;
      border-top-style: dotted;
      border-top-color: var(--af-line);
    }
    /* a mid label that steps aside keeps its box, so it can still be measured against the columns */
    .scale span.off {
      visibility: hidden;
    }
    .scale span {
      position: absolute;
      right: 0;
      bottom: var(--af-space-0);
      font: var(--af-type-tick);
      color: var(--af-text-3);
      background: var(--af-surface-raised);
      padding-left: var(--af-space-1);
      font-variant-numeric: tabular-nums;
    }
    .cols {
      position: absolute;
      inset: 0;
      display: grid;
      grid-template-columns: repeat(24, 1fr);
      gap: var(--af-space-0);
      align-items: end;
    }
    .col {
      position: relative;
      height: 100%;
      display: flex;
      align-items: flex-end;
    }
    .col i {
      display: block;
      width: 100%;
      min-height: var(--af-line-w);
      background: var(--kind);
      transform-origin: bottom;
      transition: opacity var(--af-dur-fast) var(--af-ease-std);
    }
    /* the hour still filling: its kind colour under a live edge in the text colour, so it never reads as a kind of its own */
    .col.now i {
      box-shadow: inset 0 var(--af-rule-w) var(--af-text);
    }
    /* Hours still to come: a hairline stub on the baseline, so the day reads as 24 slots. */
    .col.later i {
      min-height: 0;
      height: var(--af-line-w);
      background: var(--af-line-strong);
    }
    /* until the chart first shows, its columns wait at the baseline for their grow */
    .wait .col i {
      transform: scaleY(0);
    }
    /* While one hour is read out the others step back, so the eye finds the one the readout names. */
    .reading .col:not(.on) i {
      opacity: var(--af-chart-dim);
    }
    /* The crosshair: a hairline through the middle of the hour read out, over the whole plot. */
    .cross {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 0;
      border-left: var(--af-line-w) solid var(--af-text-2);
      pointer-events: none;
    }
    /* The figure of the hour read out, on top of its column; at the plot's ends it stays inside. */
    .flag {
      position: absolute;
      transform: translate(-50%, calc(-1 * var(--af-space-1)));
      padding: 0 var(--af-space-1);
      border-radius: var(--af-radius-xs);
      background: var(--af-surface-inverse);
      color: var(--af-text-on-inverse);
      font: var(--af-type-caption);
      font-weight: var(--af-weight-strong);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      pointer-events: none;
      translate: 0 -100%;
    }
    .flag.start {
      transform: translate(0, calc(-1 * var(--af-space-1)));
    }
    .flag.end {
      transform: translate(-100%, calc(-1 * var(--af-space-1)));
    }
    /* Now: a hairline at the minute, spanning the plot. The layer spans the plot, so its shift is a share of the day. */
    /* the now line layer is the plot's width moved along by a transform; the clip keeps the moved layer from
         widening the page (it reached 567 px on a 390 px screen) */
    .nowclip {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
    }
    .nowline {
      position: absolute;
      inset: 0;
      pointer-events: none;
      transition: transform var(--af-dur-slow) var(--af-ease-out);
    }
    .nowline::before {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      left: 0;
      border-left: var(--af-line-w) dashed var(--af-text);
    }
    .axis {
      position: relative;
      height: var(--af-space-4);
      font: var(--af-type-tick);
      color: var(--af-text-3);
      font-variant-numeric: tabular-nums;
    }
    .axis span {
      position: absolute;
      top: var(--af-space-0);
      white-space: nowrap;
      transform: translateX(-50%);
    }
    .axis span:first-child {
      transform: none;
    }
    .axis span:last-child {
      transform: translateX(-100%);
    }
    @media (prefers-reduced-motion: reduce) {
      .wait .col i {
        transform: none;
      }
      .col i,
      .nowline {
        transition: none;
      }
    }
  `,
];

/** The styles of af-week-strip. */
export const weekStripStyles = [
  baseStyles,
  kindColour,
  readoutStyles,
  css`
    :host {
      display: block;
    }
    .wrap {
      container-type: inline-size;
    }
    .days {
      display: grid;
      /* one column per day shown: the last day ends on the card's right edge, even before the week is full */
      grid-auto-flow: column;
      grid-auto-columns: minmax(0, 1fr);
      gap: var(--af-space-2);
    }
    .d {
      display: flex;
      flex-direction: column;
      gap: var(--af-space-1);
      min-width: 0;
      font: var(--af-type-meta);
      color: var(--af-text-2);
      font-variant-numeric: tabular-nums;
      transition: color var(--af-dur-fast) var(--af-ease-std);
    }
    .d.today {
      color: var(--af-text);
      font-weight: var(--af-weight-strong);
    }
    /* While one day is read out the others step back: their bar fades and their words rest in the quiet text colour, which stays readable. */
    .reading .d:not(.on) {
      color: var(--af-text-3);
    }
    .reading .d:not(.on) .bar {
      opacity: var(--af-chart-dim);
    }
    .d.on {
      color: var(--af-text);
    }
    .bar {
      height: var(--af-mark);
      background: var(--af-line);
      overflow: hidden;
      transition: opacity var(--af-dur-fast) var(--af-ease-std);
    }
    .bar i {
      display: block;
      height: 100%;
      background: var(--kind);
      transform-origin: left;
      transition: transform var(--af-dur-slow) var(--af-ease-out);
    }
    .wait .bar i {
      transform: scaleX(0) !important;
      transition: none;
    }
    .today .bar i {
      background: var(--af-text);
    }
    .d.tight .bar i {
      background: var(--af-warning);
    }
    .d.over .bar i {
      background: var(--af-danger);
    }
    .n {
      white-space: nowrap;
      font: var(--af-type-tick);
    }
    .today .n {
      color: var(--af-text);
    }
    .d.tight .n {
      color: var(--af-warning-text);
    }
    .d.over .n {
      color: var(--af-danger-text);
    }
    @media (prefers-reduced-motion: reduce) {
      .bar i,
      .d {
        transition: none;
      }
      .wait .bar i {
        transform: none;
      }
    }
  `,
];
