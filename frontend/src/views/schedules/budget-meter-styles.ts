import { css } from "lit";
import { baseStyles } from "../../styles/base";

/** The styles of af-budget-meter, split out to keep the component file small. */
export const budgetMeterStyles = [
  baseStyles,
  css`
    :host {
      display: block;
      --meter-h: var(--af-mark-lg);
    }
    :host([compact]) {
      --meter-h: var(--af-mark);
    }
    .meter {
      position: relative;
    }
    .top {
      position: relative;
      display: flex;
      height: var(--af-space-6);
    }
    .rule {
      position: relative;
      height: var(--meter-h);
      background: var(--af-line);
    }
    .fills {
      position: absolute;
      inset: 0;
      display: flex;
      overflow: hidden;
      pointer-events: none;
      transform-origin: left center;
      transition: opacity var(--af-dur-base) var(--af-ease-std);
    }
    :host([stale]) .fills {
      opacity: var(--af-dim-stale);
    }
    .seg {
      flex: none;
      display: block;
      height: 100%;
      pointer-events: auto;
      outline-offset: var(--af-space-0);
      transition:
        width var(--af-dur-slow) var(--af-ease-out),
        background-color var(--af-dur-color) var(--af-ease-std);
    }
    .seg > span {
      display: block;
      width: 100%;
      height: 100%;
    }
    /* Each kind of call has its chart colour (tokens 8a), the same as its legend swatch. A thin cut in
         the card colour ends every used segment, so two kinds never run into one another. */
    .seg.used > span {
      background: var(--af-chart-status);
    }
    .seg.confirm > span {
      background: var(--af-chart-confirm);
    }
    .seg.command > span {
      background: var(--af-chart-command);
    }
    .seg.used > span,
    .seg.confirm > span,
    .seg.command > span {
      box-shadow: inset calc(-1 * var(--af-line-w)) 0 var(--af-surface-raised);
    }
    .seg.others > span {
      background: var(--af-line-strong);
    }
    .seg.mine > span {
      background: var(--af-sending);
    }
    /* Segments keep their kind colours, so the legend always matches them; the level rings the rule
         instead, 2 px so the yellow of a tight day reads beside the kind colours. */
    .rule {
      outline: var(--af-rule-w) solid transparent;
      outline-offset: var(--af-space-0);
      transition: outline-color var(--af-dur-color) var(--af-ease-std);
    }
    :host([level="tight"]) .rule {
      outline-color: var(--af-warning);
    }
    :host([level="over"]) .rule {
      outline-color: var(--af-danger);
    }
    .reserve {
      position: absolute;
      top: 0;
      bottom: 0;
      right: 0;
      /* Flat, no hatching (Look v3): a tint of the command colour, its start edge and outline in the full
           command colour, as its legend swatch: the reserve belongs to the commands. */
      background: var(--af-chart-reserve);
      box-shadow:
        inset var(--af-rule-w) 0 var(--af-chart-command),
        inset 0 0 0 var(--af-line-w) var(--af-chart-command);
      transition:
        width var(--af-dur-slow) var(--af-ease-out),
        opacity var(--af-dur-fast) var(--af-ease-std);
    }
    .reserve > af-tooltip,
    .reserve > .part {
      display: flex;
      width: 100%;
      height: 100%;
    }
    .reserve span {
      flex: 1;
    }
    /* One part read out (its segment or its register row under the pointer, the finger or the keyboard): the
         other parts step back, so the segment and its row point at each other. */
    .seg > span {
      transition: opacity var(--af-dur-fast) var(--af-ease-std);
    }
    :host([highlight]) .seg > span,
    :host([highlight]) .reserve {
      opacity: var(--af-chart-dim);
    }
    :host([highlight="used"]) .seg.used > span,
    :host([highlight="confirm"]) .seg.confirm > span,
    :host([highlight="command"]) .seg.command > span,
    :host([highlight="reserve"]) .reserve {
      opacity: 1;
    }
    /* Keyboard focus on a part: the bar clips an outside ring, and an ink part (the confirmations, white in dark)
         hides an ink ring. The ring sits inside the part with a gap in the card colour under it, so it shows on
         every part colour and against its dimmed neighbours. */
    .seg > span:focus-visible,
    .reserve span:focus-visible {
      outline-offset: calc(-1 * var(--af-rule-w));
      box-shadow: inset 0 0 0 calc(2 * var(--af-rule-w)) var(--af-surface-raised);
    }
    .mark {
      position: absolute;
      top: var(--af-space-4);
      bottom: calc(-1 * var(--af-space-1));
      width: 0;
      border-left: var(--af-line-w) dashed var(--af-text);
      pointer-events: none;
      transition: left var(--af-dur-slow) var(--af-ease-out);
    }
    :host([compact]) .mark {
      top: calc(-1 * var(--af-space-1));
    }
    /* Past the share the compact marker would sit on the ring at the end: a solid red bar that crosses the ring stays visible. */
    :host([compact]) .mark.over {
      top: calc(-1 * var(--af-space-2));
      bottom: calc(-1 * var(--af-space-2));
      width: var(--af-rule-w);
      margin-left: calc(-1 * var(--af-rule-w));
      border-left: 0;
      background: var(--af-danger);
    }
    .mark.over {
      border-left-color: var(--af-danger);
    }
    /*
       * The label hangs on the marker. Two spacers share the room left beside it in the ratio p : 1 - p,
       * so the label starts at p * (meter - label): flex never shrinks a spacer below zero, so the label
       * cannot leave the meter on either side, whatever its width or the font.
       */
    .top > i {
      flex: 0 1 calc(var(--p) * 100%);
      min-width: 0;
      transition: flex-basis var(--af-dur-slow) var(--af-ease-out);
    }
    .top > i + .plabel + i {
      flex-basis: calc((1 - var(--p)) * 100%);
    }
    .plabel {
      flex: none;
      padding: 0 var(--af-space-1);
      font: var(--af-type-tick);
      color: var(--af-text);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      transition: color var(--af-dur-color) var(--af-ease-std);
    }
    .plabel.over {
      color: var(--af-danger-text);
      font-weight: var(--af-weight-strong);
    }
    .tick {
      position: absolute;
      top: 0;
      width: var(--af-space-4);
      height: 100%;
      margin-left: calc(-1 * var(--af-space-4));
      background: linear-gradient(90deg, transparent, var(--af-surface-raised));
      opacity: 0;
      pointer-events: none;
    }
    .batch {
      position: absolute;
      bottom: calc(100% + var(--af-space-0));
      transform: translateX(-50%);
      padding: 0 var(--af-space-1);
      border-radius: var(--af-radius-xs);
      background: var(--af-surface-raised);
      color: var(--af-text);
      font: var(--af-type-tick);
      font-weight: var(--af-weight-strong);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      opacity: 0;
      pointer-events: none;
    }
    .scale {
      position: relative;
      height: var(--af-space-6);
      margin-top: var(--af-space-1);
      font: var(--af-type-tick);
      color: var(--af-text-3);
      font-variant-numeric: tabular-nums;
    }
    .scale i {
      position: absolute;
      top: 0;
      width: var(--af-line-w);
      height: var(--af-space-1);
      background: var(--af-line-strong);
      transition: left var(--af-dur-slow) var(--af-ease-out);
    }
    .scale i.major {
      height: var(--af-space-2);
    }
    .scale span {
      position: absolute;
      top: var(--af-space-2);
      transform: translateX(-50%);
      white-space: nowrap;
      transition: left var(--af-dur-slow) var(--af-ease-out);
    }
    .scale span.first {
      transform: none;
    }
    .scale span.last {
      transform: translateX(-100%);
    }
    @media (prefers-reduced-motion: reduce) {
      .seg,
      .seg > span,
      .rule,
      .mark,
      .plabel,
      .top > i,
      .reserve,
      .scale i,
      .scale span {
        transition: none;
      }
    }
  `,
];
