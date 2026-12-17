import { html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../../define";
import { formatNumber, t } from "../../i18n";
import { AfElement, emit } from "../../styles/base";
import { animate, DUR, EASE, SHIFT } from "../../styles/motion";
import "../../components/af-tooltip";
import { budgetMeterStyles } from "./budget-meter-styles";
import { shareText } from "./chart-readout";
import "./strings";

/** Marks every labelled tick on a scale of `share` requests and the minor ticks between them. */
export function scaleTicks(share: number): { major: number[]; minor: number[] } {
  const step = [500, 1000, 2000, 2500, 5000, 10000].find((s) => share / s <= 6) ?? 10000;
  const minorStep = step / 4;
  const major: number[] = [];
  const minor: number[] = [];
  for (let v = 0; v <= share + 0.5; v += minorStep) (v % step === 0 ? major : minor).push(v);
  return { major, minor };
}

/** The chart colour token of each kind of call (tokens 8a): meter segments, legends and charts all draw with it. */
export const KIND_COLOUR = { status: "--af-chart-status", confirm: "--af-chart-confirm", command: "--af-chart-command" } as const;
export type CallKind = keyof typeof KIND_COLOUR;

/** The kind with the most calls today; status when the counts are missing or tied. */
export function dominantKind(kinds: Record<CallKind, number> | null | undefined): CallKind {
  if (!kinds) return "status";
  return (["confirm", "command"] as const).reduce<CallKind>((best, k) => (kinds[k] > kinds[best] ? k : best), "status");
}

/** What each part of the meter is, said in its tip after the figures (the register's hints). */
const PART_HINT: Record<string, string> = { used: "set.reg.status", confirm: "set.reg.confirm", command: "set.reg.command", reserve: "set.reg.reserve" };

/** Ticks show at most this often, so a burst of requests reads as one batch. */
const TICK_GAP_MS = 800;

/**
 * The request meter: a steel-rule bar of the day's share with segments for
 * what is used (by kind, each in its chart colour), what other schedules will use and what the schedule
 * in the editor adds, the reserve at the end (a tint of the command colour with a full start edge) and
 * the dashed projection marker with its label attached. Every
 * counted batch sends a short tick along the fill with its count ("+12"). `compact` is the 8 px
 * editor form without scale and reserve. `level` rings the rule in yellow or red and never recolours
 * a segment, so each legend swatch keeps pointing at its own segment.
 */
@customElement("af-budget-meter")
export class AfBudgetMeter extends AfElement {
  static override styles = budgetMeterStyles;

  @property({ type: Number }) used = 0;
  @property({ type: Number }) share = 5000;
  @property({ type: Number }) reserve = 0;
  /** Requests other schedules will add today. */
  @property({ type: Number }) others = 0;
  /** Requests the schedule in the editor adds today. */
  @property({ type: Number }) mine = 0;
  /** Requests expected by midnight; the marker sits there, at the share at most. null hides it. */
  @property({ type: Number }) projected: number | null = null;
  /** Text hung on the projection marker ("bis 0:00 etwa 2 900"); empty draws the marker alone. */
  @property({ attribute: "projection-label" }) projectionLabel = "";
  /** The projection passes the share: marker and label turn red. */
  @property({ type: Boolean, attribute: "projection-over" }) projectionOver = false;
  /** Used requests by kind; without it the used part is one segment. */
  @property({ attribute: false }) kinds: { status: number; confirm: number; command: number } | null = null;
  @property({ type: Boolean, reflect: true }) compact = false;
  /** New numbers are on the way: the fills dim to 60 %. */
  @property({ type: Boolean, reflect: true }) stale = false;
  @property({ reflect: true }) level: "ok" | "tight" | "over" = "ok";
  @property({ type: Boolean }) scale = false;
  /**
   * The part read out ("used", "confirm", "command" or "reserve"): the others step back. The page sets it; the meter
   * says which part is under the pointer, the finger or the focus with `af-read` (detail: the part or null), so the
   * page marks the same part here and in its register.
   */
  @property({ reflect: true }) highlight: string | null = null;
  /**
   * The page reads the part out in its own readout line (Settings): no floating tip, which would lie over the figure
   * above the meter. Hover, tap and focus still say which part it is with `af-read`.
   */
  @property({ type: Boolean }) readout = false;
  @state() private batch = 0;
  private lastTick = 0;
  /** Requests counted since the last tick that was shown. */
  private pending = 0;

  override firstUpdated(): void {
    // The fill grows in once when the meter first appears; later changes move by width only.
    const fills = this.renderRoot.querySelector<HTMLElement>(".fills");
    if (fills && this.used > 0) void animate(fills, [{ transform: "scaleX(0)" }, { transform: "none" }], { duration: DUR.sweep, easing: EASE.out, fill: "none" });
  }

  protected override updated(changed: PropertyValues<this>): void {
    const before = changed.get("used");
    if (!changed.has("used") || typeof before !== "number" || this.used <= before) return;
    this.pending += this.used - before;
    if (Date.now() - this.lastTick < TICK_GAP_MS) return;
    this.lastTick = Date.now();
    this.batch = this.pending;
    this.pending = 0;
    void this.updateComplete.then(() => {
      const tick = this.renderRoot.querySelector<HTMLElement>(".tick");
      const batch = this.renderRoot.querySelector<HTMLElement>(".batch");
      if (tick)
        void animate(
          tick,
          [
            { opacity: 1, transform: "translateX(-100%)" },
            { opacity: 0, transform: "translateX(0)" },
          ],
          { duration: DUR.sweep, easing: EASE.out, fill: "backwards" },
        );
      if (batch)
        void animate(
          batch,
          [
            { opacity: 0, transform: `translate(-50%, ${SHIFT.menu}px)` },
            { opacity: 1, transform: "translate(-50%, 0)", offset: 0.25 },
            { opacity: 1, transform: "translate(-50%, 0)", offset: 0.7 },
            { opacity: 0, transform: `translate(-50%, -${SHIFT.menu}px)` },
          ],
          { duration: DUR.sweep * 2, easing: EASE.std, fill: "backwards" },
        );
    });
  }

  private pct(n: number): number {
    return this.share > 0 ? Math.min(100, (Math.max(0, n) / this.share) * 100) : 0;
  }

  /** The tip of a part: its count and, for the kinds of call, what it is (the kinds have no share, only the fallback shows one). */
  private tip(cls: string, n: number, key: string): string {
    const hint = PART_HINT[cls];
    // the same words as the page's readout and register: "unter 1 %" for a part that rounds to nothing
    const pct = shareText(n, this.share);
    return hint ? t("set.reg.tip", { label: t(key), n: formatNumber(Math.round(n)), hint: t(hint) }) : `${t(key)}: ${formatNumber(Math.round(n))} (${pct})`;
  }

  /** A part under the pointer or focused (or left): tell the page, which marks it here and in its register. */
  private read(part: string | null): void {
    if (this.compact) return;
    emit(this, "af-read", part);
  }

  /** One segment; in the instrument it is focusable and names its count, share and meaning on hover or focus. */
  private seg(cls: string, n: number, key: string, room: number): TemplateResult {
    const w = Math.min(this.pct(n), room);
    const tip = this.tip(cls, n, key);
    if (this.compact || w <= 0) return html`<span class="seg ${cls}" style="width:${w}%"><span></span></span>`;
    if (this.readout) {
      return html`<span
        class="seg ${cls}"
        style="width:${w}%"
        @pointerenter=${() => this.read(cls)}
        @pointerdown=${() => this.read(cls)}
        @pointerleave=${(e: PointerEvent) => e.pointerType === "mouse" && this.read(null)}
        @focusin=${() => this.read(cls)}
        @focusout=${() => this.read(null)}
        ><span tabindex="0" role="img" aria-label=${tip}></span
      ></span>`;
    }
    return html`<af-tooltip
      class="seg ${cls}"
      style="width:${w}%"
      text=${tip}
      @pointerenter=${() => this.read(cls)}
      @pointerdown=${() => this.read(cls)}
      @pointerleave=${(e: PointerEvent) => e.pointerType === "mouse" && this.read(null)}
      @focusin=${() => this.read(cls)}
      @focusout=${() => this.read(null)}
      ><span tabindex="0" role="img" aria-label=${tip}></span
    ></af-tooltip>`;
  }

  /** The reserve as a part the page reads out (readout mode): hover, tap and focus name it, no floating tip. */
  private reservePart(): TemplateResult {
    return html`<span
      class="part"
      @pointerenter=${() => this.read("reserve")}
      @pointerdown=${() => this.read("reserve")}
      @pointerleave=${(e: PointerEvent) => e.pointerType === "mouse" && this.read(null)}
      @focusin=${() => this.read("reserve")}
      @focusout=${() => this.read(null)}
      ><span tabindex="0" role="img" aria-label=${this.tip("reserve", this.reserve, "budget.reserve")}></span
    ></span>`;
  }

  override render(): TemplateResult {
    const used = this.pct(this.used);
    const k = this.kinds;
    let room = 100;
    const take = (cls: string, n: number, key: string): TemplateResult => {
      const out = this.seg(cls, n, key, room);
      room = Math.max(0, room - this.pct(n));
      return out;
    };
    const usedSegments = k
      ? [take("used", k.status, "budget.seg.used"), take("confirm", k.confirm, "budget.seg.confirm"), take("command", k.command, "budget.seg.command")]
      : [take("used", this.used, "budget.seg.used")];
    const extra = [this.others > 0 ? take("others", this.others, "budget.seg.others") : nothing, this.mine > 0 ? take("mine", this.mine, "budget.seg.mine") : nothing];
    const reservePct = this.compact ? 0 : this.pct(this.reserve);
    const p = this.projected === null ? null : Math.round(this.pct(this.projected) * 100) / 10000;
    const label = !this.compact && p !== null && this.projectionLabel;
    const { major, minor } = scaleTicks(this.share);
    // the reserve is drawn before the fills, so calls that ran into it keep their kind colour on top
    return html`<div class="meter">
        ${label ? html`<div class="top" style="--p:${p}"><i></i><span class="plabel ${this.projectionOver ? "over" : ""}">${this.projectionLabel}</span><i></i></div>` : this.compact ? nothing : html`<div class="top"></div>`}
        <div class="rule" role="group" aria-label=${t("budget.aria", { used: formatNumber(this.used), share: formatNumber(this.share) })}>
          ${
            reservePct > 0
              ? html`<div class="reserve" style="width:${reservePct}%">
                  ${
                    this.readout
                      ? this.reservePart()
                      : html`<af-tooltip
                          text=${this.tip("reserve", this.reserve, "budget.reserve")}
                          @pointerenter=${() => this.read("reserve")}
                          @pointerdown=${() => this.read("reserve")}
                          @pointerleave=${(e: PointerEvent) => e.pointerType === "mouse" && this.read(null)}
                          @focusin=${() => this.read("reserve")}
                          @focusout=${() => this.read(null)}
                          ><span tabindex="0" role="img" aria-label=${this.tip("reserve", this.reserve, "budget.reserve")}></span
                        ></af-tooltip>`
                  }
                </div>`
              : nothing
          }
          <div class="fills">${usedSegments}${extra}</div>
          <div class="tick" style="left:${used}%"></div>
          ${this.batch > 0 && !this.compact ? html`<span class="batch" style="left:${used}%" aria-hidden="true">+${formatNumber(this.batch)}</span>` : nothing}
        </div>
        ${p !== null ? html`<div class="mark ${this.projectionOver ? "over" : ""}" style="left:${Math.round(p * 10000) / 100}%"></div>` : nothing}
      </div>
      ${
        this.scale
          ? html`<div class="scale" aria-hidden="true">
              ${minor.map((v) => html`<i style="left:${this.pct(v)}%"></i>`)}
              ${major.map((v, i) => html`<i class="major" style="left:${this.pct(v)}%"></i><span class=${i === 0 ? "first" : i === major.length - 1 && v >= this.share ? "last" : ""} style="left:${this.pct(v)}%">${formatNumber(v)}</span>`)}
            </div>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-budget-meter": AfBudgetMeter;
  }
}
