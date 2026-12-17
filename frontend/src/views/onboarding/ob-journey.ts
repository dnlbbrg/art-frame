import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../../define";
import type { DeliveryEntry, FrameEntry } from "../../api/contract";
import { arrivalFor, elapsedSeconds, failureReason, formatSpan } from "../../data/delivery";
import { TickController } from "../../data/ticker";
import { formatClock, t } from "../../i18n";
import { AfElement, baseStyles } from "../../styles/base";
import { IMAGE_STEPS, imageOutcome, imageStepIndex, type ImageOutcome } from "./logic";
import "../../components/af-delivery-progress";
import { frameLook, geometryOf, longestSide } from "../../data/frame-specs";
import "../../components/af-frame";
import "../../components/af-icon";
import "../../components/af-notice";
import "../../components/af-spinner";
import "./strings";

/** Once the journey ends the timer stops, so its label says how it ended instead of "on the way". */
const TIMER_KEY: Record<ImageOutcome, string> = {
  running: "ob.image.elapsed",
  shown: "ob.image.elapsedShown",
  unconfirmed: "ob.image.elapsedUnconfirmed",
  failed: "ob.image.elapsedFailed",
};

/**
 * The first delivery at large size: the target frame with what it
 * reports, and the job told in four plain lines. The frame only changes when the frame itself
 * confirms the image; then af-frame cross-fades and plays the press-bar sweep.
 */
@customElement("af-ob-journey")
export class AfObJourney extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: grid;
        grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
        gap: var(--af-space-12);
        align-items: center;
        container-type: inline-size;
      }
      :host([narrow]) {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--af-space-8);
      }
      .stage {
        display: grid;
        place-items: center;
        min-height: calc(2 * var(--af-tile-min) + var(--af-space-10));
        padding: var(--af-space-10);
        border-radius: var(--af-radius-md);
        background: var(--af-surface-sunken);
      }
      :host([narrow]) .stage {
        min-height: 0;
        padding: var(--af-space-8) var(--af-space-6);
      }
      /* one scale for every frame: the home's longest frame (--_l mm) fills the slot, this one is --_w mm wide */
      .stage {
        --af-frame-w: calc(min(100%, var(--af-popover-max)) * var(--_w) / var(--_l));
      }
      .story {
        display: grid;
        gap: var(--af-space-6);
        min-width: 0;
      }
      .top {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--af-space-1) var(--af-space-4);
      }
      /* the finished timer label is longer; on a narrow screen it moves below the title instead of cutting it */
      .title {
        min-width: 0;
        overflow: hidden;
        font: var(--af-type-picture-lg);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .timer {
        flex: none;
        color: var(--af-text-2);
        font: var(--af-type-meta);
        font-variant-numeric: tabular-nums;
      }
      ol {
        display: grid;
        gap: 0;
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        position: relative;
        display: grid;
        grid-template-columns: var(--af-icon-lg) minmax(0, 1fr);
        gap: var(--af-space-4);
        padding-bottom: var(--af-space-5);
      }
      li:last-child {
        padding-bottom: 0;
      }
      /* the thread between the steps, inked once a step is done */
      li:not(:last-child)::before {
        content: "";
        position: absolute;
        left: calc(var(--af-icon-lg) / 2 - var(--af-line-w) / 2);
        top: calc(var(--af-icon-lg) + var(--af-space-1));
        bottom: var(--af-space-1);
        width: var(--af-line-w);
        background: var(--af-line-strong);
        transform-origin: top;
      }
      li.done:not(:last-child)::before {
        background: var(--af-text);
      }
      .mark {
        display: grid;
        place-items: center;
        width: var(--af-icon-lg);
        height: var(--af-icon-lg);
        border: var(--af-border-strong);
        border-radius: var(--af-radius-round);
        color: var(--af-text-3);
        font: var(--af-type-meta);
        font-variant-numeric: tabular-nums;
        transition:
          background-color var(--af-dur-base) var(--af-ease-std),
          border-color var(--af-dur-base) var(--af-ease-std),
          color var(--af-dur-base) var(--af-ease-std);
      }
      li.active .mark {
        border-color: var(--af-text);
        color: var(--af-text);
      }
      li.done .mark {
        border-color: var(--af-text);
        background: var(--af-text);
        color: var(--af-surface-ground);
      }
      li.arrived.done .mark {
        border-color: var(--af-success);
        background: var(--af-success);
        color: var(--af-text-on-success);
      }
      li.failed .mark {
        border-color: var(--af-danger);
        background: var(--af-danger);
        color: var(--af-text-on-danger);
      }
      li.waiting .mark {
        border-color: var(--af-sending);
        color: var(--af-sending-text);
      }
      /* the system check (af-icon), the same glyph and size as a finished chapter in the register; it appears on
         opacity and scale only */
      .tick {
        --af-icon-px: var(--af-icon-xs);
        animation: tick-in var(--af-dur-base) var(--af-ease-out) both;
      }
      @keyframes tick-in {
        from {
          opacity: 0;
          transform: scale(var(--af-pop-scale));
        }
      }
      .line {
        color: var(--af-text-3);
        font: var(--af-type-ui);
        transition: color var(--af-dur-base) var(--af-ease-std);
      }
      li.active .line,
      li.done .line {
        color: var(--af-text);
      }
      li.failed .line {
        color: var(--af-danger-text);
        font: var(--af-type-ui-strong);
      }
      li.active .line {
        font: var(--af-type-ui-strong);
      }
      .text {
        margin: var(--af-space-1) 0 0;
        color: var(--af-text-2);
        font: var(--af-type-meta);
      }
      af-spinner {
        --af-spinner-size: var(--af-icon-xs);
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: var(--af-space-3);
      }
      @media (prefers-reduced-motion: reduce) {
        .tick {
          animation: none;
        }
      }
    `,
  ];

  @property({ attribute: false }) delivery!: DeliveryEntry;
  @property({ attribute: false }) frame!: FrameEntry;
  /** Longest outer side among the home's frames, mm (homeLongest); 0 takes this frame's own. */
  @property({ type: Number }) longest = 0;
  @property({ type: Boolean, reflect: true }) narrow = false;
  private readonly tick = new TickController(this);

  private mark(state: string, index: number): TemplateResult {
    if (state.includes("failed")) return html`<af-icon class="tick" name="alert" aria-hidden="true"></af-icon>`;
    if (state.includes("done")) {
      return html`<af-icon class="tick" name="check" aria-hidden="true"></af-icon>`;
    }
    if (state.includes("active")) return html`<af-spinner aria-hidden="true"></af-spinner>`;
    return html`${index + 1}`;
  }

  override render(): TemplateResult {
    const d = this.delivery;
    const frame = this.frame;
    const at = imageStepIndex(d.phase);
    const outcome = imageOutcome(d.phase);
    const name = frame.info.name;
    const shownAt = formatClock(d.updated_at);
    const timer = formatSpan(elapsedSeconds(d, this.tick.now));
    const asleep = frame.status?.online === false;
    const look = frameLook(frame.info);
    const scale = `--_w:${geometryOf(look).w};--_l:${this.longest || longestSide([look])}`;
    return html`<div class="stage" style=${scale}>
        <af-frame
          shadow
          orientation=${look.orientation}
          gen=${look.gen}
          size=${look.size}
          color=${look.color}
          src=${frame.current_url ?? ""}
          avg-color=${frame.avg_color ?? ""}
          alt=${frame.current_title ?? ""}
          .mat=${frame.info.mat_percent}
          state=${asleep && outcome !== "shown" ? "offline" : frame.current_url ? "idle" : "empty"}
          hairline=${outcome === "running" ? (at === 2 ? "var(--af-sending)" : "var(--af-accent)") : ""}
          .arrival=${arrivalFor(d, frame.confirm_stats, this.tick.now)}
        ></af-frame>
      </div>
      <div class="story">
        <div class="top">
          <span class="title">${d.image_title ?? t("common.untitled")}</span>
          <span class="timer">${t(TIMER_KEY[outcome], { time: timer })}</span>
        </div>
        <af-delivery-progress size="lg" no-labels .delivery=${d} .stats=${frame.confirm_stats}></af-delivery-progress>
        <ol aria-label=${t("ob.chapter.image")}>
          ${IMAGE_STEPS.map((step, i) => {
            const failedHere = outcome === "failed" && i === at;
            const done = i < at || (step === "arrived" && outcome === "shown");
            const active = !done && i === at && outcome === "running";
            const waiting = !done && i === at && outcome === "unconfirmed";
            const state = `${done ? "done" : ""} ${active ? "active" : ""} ${waiting ? "waiting" : ""} ${failedHere ? "failed" : ""} ${step}`;
            const text =
              step === "arrived" ? (outcome === "shown" ? t("ob.image.step.arrivedText", { frame: name, time: shownAt }) : "") : active || waiting || failedHere ? t(`ob.image.step.${step}Text`) : "";
            return html`<li class=${state} aria-current=${active ? "step" : nothing}>
              <span class="mark">${this.mark(state, i)}</span>
              <div>
                <div class="line">${t(`ob.image.step.${step}`)}</div>
                ${text ? html`<p class="text">${text}</p>` : nothing}
              </div>
            </li>`;
          })}
        </ol>
        ${outcome === "unconfirmed" ? html`<af-notice tone="warning" text=${t("ob.image.unconfirmed")}></af-notice>` : nothing}
        ${outcome === "failed" ? html`<af-notice tone="danger" text=${failureReason(d.error, name)}></af-notice>` : nothing}
        ${outcome !== "running" ? html`<div class="actions"><slot></slot></div>` : nothing}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-ob-journey": AfObJourney;
  }
}
