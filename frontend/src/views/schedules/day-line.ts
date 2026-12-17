import { html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../../define";
import "../../components/af-disclosure";
import "../../components/af-help";
import { SizeController } from "../../data/layout";
import { dateFormat, dateLocale, formatClock, formatHour, t, uses12HourClock } from "../../i18n";
import { AfElement } from "../../styles/base";
import { translatePx } from "../../styles/motion";
import { sleepDayLineStyles } from "./day-line-styles";
import { DAY_MIN, minutesOf } from "./logic";
import type { DayLineRow, Figure, SleepMode } from "./sleep-logic";
import "./strings";

/** Hour labels of the axis. */
const HOURS = [0, 6, 12, 18, 24];
const pct = (minutes: number): string => `${(minutes / DAY_MIN) * 100}%`;

/** "6 AM" on a 12 hour clock; on a 24 hour one the hour as every other time of the page writes it, with 24:00 at the end of the day. */
const hourMark = (h: number): string => (uses12HourClock() ? formatHour(h % 24) : h === 24 ? "24:00" : formatClock(new Date(2000, 0, 1, h)));

/**
 * The day line of the schedules page (ruhezeiten v2 section 3.1): one row per frame with one grammar. Rest is a
 * rule in text ink with its source named above it, a running schedule a thin grey rule under black change ticks,
 * nothing planned has no line. A figure column says what sleep skipped (3.2), under the rows come the total
 * sentence, the battery lines (3.3) and the closed notes. The line through every row is now.
 */
@customElement("af-sleep-day-line")
export class AfSleepDayLine extends AfElement {
  static override styles = sleepDayLineStyles;

  @property({ attribute: false }) rows: DayLineRow[] = [];
  @property() mode: SleepMode = "plans";
  @property({ attribute: false }) now = new Date();
  @property() summary = "";
  @property({ attribute: false }) battery: { deviceId: string; name: string; text: string }[] = [];
  /** Time of the open hold, for the figure head. */
  @property() holdSince = "";
  /** The page already says when the next change comes: an empty day then adds no "nothing planned" sentence beside it. */
  @property({ type: Boolean }) announced = false;

  private readonly size = new SizeController(this);
  private observer?: ResizeObserver;

  override connectedCallback(): void {
    super.connectedCallback();
    this.observer = new ResizeObserver(() => this.fit());
    this.observer.observe(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.observer?.disconnect();
  }

  protected override updated(changed: PropertyValues<this>): void {
    this.toggleAttribute("narrow", this.size.value === "narrow");
    void changed;
    this.fit();
  }

  /**
   * Names fit their stretch or take their short form, else they are left out, never cut. Of the hour labels only the
   * one nearest "Jetzt" gives way to it, and "Jetzt" moves sideways (still over its line) to touch no other label.
   */
  /** The names are filled in here, never by a template part, so the text swap cannot eject Lit's markers. */
  private fit(): void {
    const root = this.renderRoot;
    for (const el of root.querySelectorAll<HTMLElement>(".rest-name")) {
      const room = (el.parentElement?.clientWidth ?? 0) * Number(el.dataset.frac);
      const long = el.dataset.long ?? "";
      const short = el.dataset.short ?? "";
      el.hidden = false;
      el.textContent = long;
      if (el.scrollWidth <= room) continue;
      el.textContent = short;
      if (!short || el.scrollWidth > room) el.hidden = true;
    }
    const axis = root.querySelector<HTMLElement>(".axis");
    const now = axis?.querySelector<HTMLElement>(".now");
    if (!axis || !now) return;
    const hours = [...axis.querySelectorAll<HTMLElement>("span[data-h]")];
    hours.forEach((h) => (h.hidden = false));
    now.style.removeProperty("transform");
    const gap = Number.parseFloat(getComputedStyle(this).fontSize) / 2;
    const touches = (a: DOMRect, b: DOMRect): boolean => a.left < b.right + gap && a.right + gap > b.left;
    const box = now.getBoundingClientRect();
    const near = hours
      .filter((h) => touches(box, h.getBoundingClientRect()))
      .sort((a, b) => Math.abs(a.getBoundingClientRect().left - box.left) - Math.abs(b.getBoundingClientRect().left - box.left))[0];
    if (near) near.hidden = true;
    const rest = hours.filter((h) => !h.hidden && touches(now.getBoundingClientRect(), h.getBoundingClientRect()));
    for (const other of rest) {
      const o = other.getBoundingClientRect();
      const n = now.getBoundingClientRect();
      const shift = o.left + o.width / 2 < n.left + n.width / 2 ? o.right + gap - n.left : o.left - gap - n.right;
      now.style.transform = `translateX(-50%) ${translatePx(shift, 0)}`;
    }
  }

  private renderFigure(f: Figure): TemplateResult {
    switch (f.kind) {
      case "count":
        return html`<div class="figure"><b>${f.n}</b> ${t("sched.sleep.figOf", { n: f.of })}</div>`;
      case "never":
        return html`<div class="figure quiet">${t("sched.sleep.figNever")}</div>`;
      case "none":
        return html`<div class="figure quiet">${t("sched.sleep.figNoSched")}</div>`;
      default:
        return html`<div class="figure"><b>${f.n}</b></div>`;
    }
  }

  private renderTrack(row: DayLineRow, nowMin: number): TemplateResult {
    return html`<div class="track" data-device=${row.deviceId}>
      ${row.runs.map((r) => html`<i class="run" style="left:${pct(r.start)};width:${pct(r.end - r.start)}"></i>`)}
      ${row.rests.map((r) => html`<i class="rest" style="left:${pct(r.start)};width:${pct(r.end - r.start)}"></i>`)} ${row.ticks.map((at) => html`<i class="tick" style="left:${pct(at)}"></i>`)}
      ${row.names.map((n) => {
        // a name never runs under the now line: where its stretch crosses now it stands over the part after now
        const from = n.start < nowMin && nowMin < n.end ? nowMin : n.start;
        return html`<span
          class="rest-name ${from === n.start ? "" : "after-now"}"
          style="left:${pct(from)};width:${pct(n.end - from)}"
          data-frac=${(n.end - from) / DAY_MIN}
          data-long=${n.label}
          data-short=${n.short ?? ""}
        ></span>`;
      })}
      <i class="nowline" style="left:${pct(nowMin)}"></i>
    </div>`;
  }

  private head(): string {
    if (this.mode === "away") return t("sched.sleep.figHeadAway");
    if (this.mode === "hold") return t("sched.sleep.figHeadHold", { time: this.holdSince });
    return t("sched.sleep.figHead");
  }

  override render(): TemplateResult | typeof nothing {
    const fig = this.mode !== "empty";
    const nowMin = minutesOf(this.now);
    const date = dateFormat(dateLocale(), { weekday: "long", day: "numeric", month: "long" }).format(this.now);
    const narrow = this.size.value === "narrow";
    // a day line with no rest, no run and no change draws nothing but empty rows: one sentence instead
    const marks = { rest: this.rows.some((r) => r.rests.length > 0), run: this.rows.some((r) => r.runs.length > 0), change: this.rows.some((r) => r.ticks.length > 0) };
    if (!marks.rest && !marks.run && !marks.change) {
      if (this.announced) return nothing;
      return html`<div class="head">
          <h2>${t("sched.sleep.todayHead")}</h2>
          <span class="date">${date}</span>
        </div>
        <p class="empty">${t("sched.sleep.dayEmpty")}</p>`;
    }
    return html`<div class="head">
        <h2>${t("sched.sleep.todayHead")}</h2>
        <span class="date">${date}</span>
        <ul class="legend">
          ${marks.rest ? html`<li><i class="key rest"></i>${t("sched.sleep.legendSleep")}</li>` : nothing} ${marks.run ? html`<li><i class="key run"></i>${t("sched.sleep.legendRun")}</li>` : nothing}
          ${marks.change ? html`<li><i class="key change"></i>${t("sched.sleep.legendChange")}</li>` : nothing}
        </ul>
      </div>
      <div class="grid ${fig ? "fig" : ""}" role="group" aria-label=${t("sched.sleep.dayLine")}>
        <div class="row axis-row">
          ${narrow ? (fig ? html`<div class="figure axis-head">${this.head()}</div>` : nothing) : html`<span></span>`}
          <div class="axis" aria-hidden="true">
            ${HOURS.map((h) => html`<span data-h=${h} style="left:${pct(h * 60)}">${hourMark(h)}</span>`)}
            <span class="now" style="left:${pct(nowMin)}">${t("sched.sleep.now", { time: formatClock(this.now) })}</span>
          </div>
          ${fig && !narrow ? html`<div class="figure axis-head">${this.head()}</div>` : nothing}
        </div>
        ${this.rows.map(
          (row) =>
            html`<div class="row">
              <div class="name">${row.name}</div>
              ${narrow ? nothing : this.renderTrack(row, nowMin)} ${fig ? this.renderFigure(row.figure) : nothing} ${narrow ? this.renderTrack(row, nowMin) : nothing}
            </div>`,
        )}
      </div>
      <div class="notes">
        ${this.summary ? html`<p class="summary">${this.summary}</p>` : nothing}
        ${
          this.battery.length
            ? html`<dl class="battery">
                ${this.battery.map(
                  (b) =>
                    html`<dt>${b.name}</dt>
                      <dd>${b.text}</dd>`,
                )}
              </dl>`
            : nothing
        }
        ${
          fig
            ? html`<af-disclosure variant="inline" heading=${t("sched.sleep.notesTitle")}>
                <p>${t("sched.sleep.note1")}</p>
                <p>${t("sched.sleep.note2")}</p>
                <p>${t("sched.sleep.note3")} <af-help text topic="help.sleep.savings"></af-help></p>
              </af-disclosure>`
            : nothing
        }
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-sleep-day-line": AfSleepDayLine;
  }
}
