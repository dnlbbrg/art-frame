import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../../define";
import { formatPercent, t } from "../../i18n";
import { AfElement, baseStyles } from "../../styles/base";
import { batteryIcon } from "../../components/af-icon";
import "../../components/af-help";
import "../../components/af-icon";
import "../../components/af-list-item";
import { AXIS_TICKS, axisX, caption, headline, isSoon, rowLabel, sortKey, summary, vendorDays, type BatteryRow } from "./battery";
import { frameTokens } from "./frames-styles";
import { batteryLevel } from "./logic";
import { navClick } from "./ui";
import "./strings";

/**
 * The "Akkus" section of the frames page: one sentence that names the frame to charge next, then a row
 * per frame on a compressed axis from today to three years. The solid line runs to the cautious end, the dotted part
 * is the range, a tick the most likely day and a cap mark the vendor figure. A row opens the frame.
 */
@customElement("af-battery-overview")
export class AfBatteryOverview extends AfElement {
  static override styles = [
    baseStyles,
    frameTokens,
    css`
      :host {
        display: block;
        min-width: 0;
        container-type: inline-size;
      }
      section {
        margin-top: var(--af-space-10);
      }
      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--af-space-1) var(--af-space-6);
        margin: 0 0 var(--af-space-3);
        padding-bottom: var(--af-space-2);
        border-bottom: var(--af-border);
      }
      h2 {
        margin: 0;
        font: var(--af-type-section);
      }
      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: var(--af-space-1) var(--af-space-4);
        margin: 0;
        font: var(--af-type-caption);
        color: var(--af-text-2);
      }
      .legend span {
        display: inline-flex;
        align-items: center;
        gap: var(--af-space-2);
      }
      .legend i {
        display: inline-block;
        width: var(--af-space-6);
        border-top: var(--af-space-1) solid var(--af-text);
      }
      .legend i.dot {
        border-top: var(--af-rule-w) dotted var(--af-text-2);
      }
      .legend i.tk,
      .legend i.cm {
        width: 0;
        height: var(--af-space-3);
        border-top: 0;
        border-left: var(--af-rule-w) solid var(--af-text);
      }
      .legend i.cm {
        border-left-color: var(--af-text-2);
      }
      .summary {
        display: flex;
        align-items: flex-start;
        gap: var(--af-space-1);
        max-width: var(--af-measure);
        margin: 0 0 var(--af-space-4);
        font: var(--af-type-body);
        text-wrap: pretty;
      }
      .sq.soon {
        --swatch: var(--af-warning);
        outline: var(--af-line-w) solid var(--af-warning-edge);
        /* beside the first line, and in the hang: the text starts on the rows' left edge, the square stands left of it */
        margin-top: calc((1lh - var(--af-mark)) / 2);
        margin-inline-start: calc(-1 * (var(--af-mark) + var(--af-space-1)));
      }
      /* the row: name, percent and the track side by side, the caption under the track; stacked on a phone */
      .row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) var(--af-space-16) minmax(0, 2fr);
        grid-template-areas:
          "name pct track"
          ". . cap";
        align-items: center;
        gap: var(--af-space-1) var(--af-space-4);
        padding: var(--af-space-1) 0;
      }
      /* no forecast drawn yet: no track column, the percent ends on the right edge */
      .row.bare {
        grid-template-columns: minmax(0, 1fr) auto;
        grid-template-areas:
          "name pct"
          "cap cap";
      }
      @container (width < 600px) {
        .row {
          grid-template-columns: minmax(0, 1fr) auto;
          grid-template-areas:
            "name pct"
            "track track"
            "cap cap";
        }
      }
      .nm {
        grid-area: name;
        display: flex;
        flex-direction: column;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .nm b {
        font: var(--af-type-ui-strong);
      }
      .nm span {
        font: var(--af-type-meta);
        color: var(--af-text-3);
      }
      .pc {
        grid-area: pct;
        display: inline-flex;
        align-items: center;
        gap: var(--af-space-1);
        font: var(--af-type-ui-strong);
        font-variant-numeric: tabular-nums;
      }
      .pc.warn {
        color: var(--af-warning-text);
      }
      .pc.low {
        color: var(--af-danger-text);
      }
      .cap {
        grid-area: cap;
        margin: 0;
        font: var(--af-type-meta);
        color: var(--af-text-2);
        text-wrap: pretty;
      }
      .cap.soon {
        color: var(--af-warning-text);
      }
      .cap .sq {
        --swatch: var(--af-warning);
        outline: var(--af-line-w) solid var(--af-warning-edge);
        margin-right: var(--af-space-1);
        vertical-align: baseline;
      }
      /* the compressed axis: every mark sits at --_x of the track's width */
      .track {
        grid-area: track;
        position: relative;
        height: var(--af-space-6);
        min-width: 0;
      }
      .track > * {
        position: absolute;
        left: calc(var(--_x, 0) * 100%);
      }
      .base {
        left: 0;
        right: 0;
        top: 50%;
        border-top: var(--af-border);
      }
      .gl {
        top: 0;
        bottom: 0;
        border-left: var(--af-border);
      }
      .solid {
        left: 0;
        top: calc(50% - var(--af-space-0));
        width: calc(var(--_x) * 100%);
        height: var(--af-space-1);
        background: var(--af-text);
      }
      .solid.held {
        background: var(--af-text-3);
      }
      .range {
        top: 50%;
        width: calc(var(--_w) * 100%);
        border-top: var(--af-rule-w) dotted var(--af-text-2);
      }
      .tick {
        top: calc(50% - var(--af-space-2));
        height: var(--af-space-4);
        border-left: var(--af-rule-w) solid var(--af-text);
      }
      .capmark {
        top: calc(50% - var(--af-space-2));
        height: var(--af-space-4);
        border-left: var(--af-rule-w) solid var(--af-text-2);
      }
      .today {
        left: 0;
        top: 0;
        bottom: 0;
        border-left: var(--af-rule-w) solid var(--af-text);
      }
      .ring {
        left: 0;
        top: calc(50% - var(--af-mark-lg) / 2);
        width: var(--af-mark-lg);
        height: var(--af-mark-lg);
        border: var(--af-rule-w) solid var(--af-line-strong);
        border-radius: var(--af-radius-round);
      }
      /* the rows hang by the row inset: their names meet the heading's edge and their tracks meet the axis */
      .rows {
        margin-inline: calc(-1 * var(--af-row-inset));
      }
      /* the axis is a static row of the same list (af-list-item static): it shares the rows' inset and trailing
         slot by construction, so its labels stand over the tracks whatever the row geometry becomes */
      .axis {
        display: grid;
        grid-template-columns: minmax(0, 1fr) var(--af-space-16) minmax(0, 2fr);
        gap: var(--af-space-4);
      }
      .axis .track {
        grid-column: 3;
        height: var(--af-space-5);
      }
      @container (width < 600px) {
        .axis {
          grid-template-columns: minmax(0, 1fr);
        }
        .axis .track {
          grid-column: 1;
        }
      }
      .ax {
        top: 0;
        translate: -50% 0;
        font: var(--af-type-tick);
        color: var(--af-text-3);
        white-space: nowrap;
      }
      .ax.first {
        translate: 0 0;
      }
      .ax.end {
        translate: -100% 0;
      }
      @container (width < 600px) {
        .ax.minor {
          display: none;
        }
      }
    `,
  ];

  /** One row per frame whose forecast is loaded. */
  @property({ attribute: false }) rows: BatteryRow[] = [];
  /** The time the forecasts are counted from, in ms. */
  @property({ type: Number }) now = 0;
  @property({ attribute: "base-path" }) basePath = "";

  private pos = (days: number): string => `--_x:${axisX(days).toFixed(4)}`;

  private renderTrack(row: BatteryRow): TemplateResult {
    const r = row.runtime;
    const ticks = AXIS_TICKS.slice(1).map((tick) => html`<span class="gl" style=${this.pos(tick.days)}></span>`);
    let marks: TemplateResult | typeof nothing;
    const cap = vendorDays(row.gen);
    const low = r.low;
    if (r.status === "estimate" && !r.capped && low !== null && r.high !== null) {
      const w = (axisX(r.high) - axisX(low)).toFixed(4);
      marks = html`<span class="solid" style=${this.pos(low)}></span><span class="range" style="${this.pos(low)};--_w:${w}"></span><span class="tick" style=${this.pos(r.days ?? low)}></span
        ><span class="today"></span>`;
    } else if (low !== null && cap !== null && (r.status === "estimate" || r.status === "lower_bound" || r.status === "stale")) {
      const w = low < cap ? (axisX(cap) - axisX(low)).toFixed(4) : null;
      marks = html`<span class="solid ${r.status === "stale" ? "held" : ""}" style=${this.pos(low)}></span> ${w ? html`<span class="range" style="${this.pos(low)};--_w:${w}"></span>` : nothing}<span
          class="capmark"
          style=${this.pos(cap)}
        ></span
        ><span class="today"></span>`;
    } else if (low !== null && (r.status === "estimate" || r.status === "lower_bound" || r.status === "stale")) {
      marks = html`<span class="solid ${r.status === "stale" ? "held" : ""}" style=${this.pos(low)}></span><span class="today"></span>`;
    } else {
      marks = html`<span class="ring"></span>`;
    }
    return html`<div class="track" aria-hidden="true"><span class="base"></span>${ticks}${marks}</div>`;
  }

  private renderAxis(): TemplateResult {
    const labelled = AXIS_TICKS.filter((tick) => tick.label !== null);
    return html`<af-list-item static density="compact" aria-hidden="true"
      ><div class="axis">
        <div class="track">
          ${labelled.map((tick, i) => {
            const cls = ["ax", i === 0 ? "first" : "", i === labelled.length - 1 ? "end" : "", [7, 91.3, 365].includes(tick.days) ? "minor" : ""].join(" ");
            return html`<span class=${cls} style=${this.pos(tick.days)}>${t(`frames.bat.${tick.label}`)}</span>`;
          })}
        </div>
      </div></af-list-item
    >`;
  }

  /** `chart`: draw the track (no track while no row has a forecast); `own`: the row's caption (none when the summary says it for all). */
  private renderRow(row: BatteryRow, chart = true, own = true): TemplateResult {
    const r = row.runtime;
    const text = caption(r, row.gen, this.now);
    const soon = isSoon(r);
    const tone = row.level === null ? "ok" : batteryLevel(row.level);
    const href = `${this.basePath}/frames/${encodeURIComponent(row.deviceId)}`;
    return html`<af-list-item href=${href} aria-label=${rowLabel(row.name, row.level, headline(r, row.gen, this.now))} @click=${(e: MouseEvent) => navClick(e, this, href)}>
      <div class="row ${chart ? "" : "bare"}">
        <span class="nm"><b>${row.name}</b></span>
        ${row.level === null ? nothing : html`<span class="pc ${tone === "ok" ? "" : tone}"><af-icon name=${batteryIcon(row.level)} size="16"></af-icon>${formatPercent(row.level)}</span>`}
        ${chart ? this.renderTrack(row) : nothing} ${own ? html`<p class="cap ${soon ? "soon" : ""}">${soon ? html`<i class="sq"></i>${t("frames.bat.soon")} ` : nothing}${text}</p>` : nothing}
      </div>
    </af-list-item>`;
  }

  override render(): TemplateResult | typeof nothing {
    if (this.rows.length === 0) return nothing;
    const sorted = [...this.rows].sort((a, b) => sortKey(a.runtime) - sortKey(b.runtime));
    const soon = sorted[0] !== undefined && isSoon(sorted[0].runtime);
    // the legend explains bars: with no forecast drawn there is nothing to explain
    const drawn = sorted.some((r) => r.runtime.low !== null && ["estimate", "lower_bound", "stale"].includes(r.runtime.status));
    // no forecast anywhere: an empty axis and empty tracks say nothing, and one reason for every frame is said once
    const captions = new Set(sorted.map((r) => caption(r.runtime, r.gen, this.now)));
    const shared = !drawn && sorted.length > 1 && captions.size === 1 ? ([...captions][0] ?? null) : null;
    return html`<section aria-labelledby="akkus">
      <div class="head">
        <h2 id="akkus">${t("frames.bat.title")} <af-help topic="help.battery" about=${t("frames.bat.title")}></af-help></h2>
        ${
          drawn
            ? html`<p class="legend">
                <span><i></i>${t("frames.bat.legSolid")}</span><span><i class="dot"></i>${t("frames.bat.legRange")}</span><span><i class="tk"></i>${t("frames.bat.legTick")}</span
                ><span><i class="cm"></i>${t("frames.bat.legCap")}</span>
              </p>`
            : nothing
        }
      </div>
      <p class="summary">${soon ? html`<i class="sq soon"></i>` : nothing}<span>${shared ?? summary(this.rows, this.now)}</span></p>
      <div class="rows">${drawn ? this.renderAxis() : nothing}${sorted.map((row) => this.renderRow(row, drawn, shared === null))}</div>
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-battery-overview": AfBatteryOverview;
  }
}
