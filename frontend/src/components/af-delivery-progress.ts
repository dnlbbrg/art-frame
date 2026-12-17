import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { repeat } from "lit/directives/repeat.js";
import type { ConfirmStats, DeliveryEntry } from "../api/contract";
import { elapsedSeconds, phaseLabel, segmentsFor, subStepOf, type Segment, type SegmentId } from "../data/delivery";
import { StoreController } from "../data/store";
import { TickController } from "../data/ticker";
import { formatClock, t } from "../i18n";
import { AfElement, baseStyles } from "../styles/base";
import "./af-notice";

/** A job still waiting behind another one expires after this long (the backend's queue rule); an offline frame does not matter. */
const QUEUE_EXPIRY_MS = 30 * 60_000;

const SEGMENT_LABEL: Record<SegmentId, string> = {
  preparing: "phase.preparing.label",
  uploading: "phase.uploading.label",
  confirming: "phase.confirming.label",
  shown: "phase.shown.label",
};

/**
 * Phase-aware delivery progress bar: the same four phase columns for every
 * delivery, labels below, a progressbar with `aria-valuetext`. Backing up and making room are
 * sub-steps of preparing: they name the preparing column while they run instead of adding one.
 */
@customElement("af-delivery-progress")
export class AfDeliveryProgress extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
        container-type: inline-size;
      }
      af-notice {
        margin-top: var(--af-space-2);
      }
      .row {
        display: flex;
        gap: var(--af-space-0);
      }
      .cell {
        flex: 1;
        min-width: 0;
      }
      .bar {
        position: relative;
        height: var(--af-space-1);
        overflow: hidden;
        background: var(--af-line);
        border-radius: var(--af-radius-xs);
        transform-origin: left center;
      }
      :host([size="lg"]) .bar {
        height: var(--af-space-2);
      }
      .fill {
        position: absolute;
        inset: 0;
        transform-origin: left center;
        transform: scaleX(var(--fill, 0));
        background: var(--seg, var(--af-text-2));
        transition:
          transform var(--af-dur-base) var(--af-ease-linear),
          background-color var(--af-dur-base) var(--af-ease-std);
      }
      .fill::after {
        content: "";
        position: absolute;
        inset: 0;
        opacity: 0;
      }
      /* the preparing phase: a black ink fill (the six-ink press bar is retired) */
      .press .fill {
        background: var(--af-strong);
      }
      .live .fill::after {
        opacity: 1;
        background: linear-gradient(90deg, transparent, var(--af-on-image-line), transparent);
        width: 30%;
        animation: band var(--af-dur-band) var(--af-ease-linear) infinite;
      }
      /* not confirmed: a flat quiet tone over the whole column, no texture */
      .state-unconfirmed .fill {
        --seg: var(--af-line-strong);
      }
      .state-active.blue .fill {
        --seg: var(--af-sending);
      }
      .state-active.yellow .fill {
        --seg: var(--af-sending);
      }
      /* an open-ended wait (a sleeping frame's next wake): the track stays empty and only a quiet band travels
         along it, never a filled column. Four classes, so it wins over .state-active.yellow above. */
      .cell.waiting.state-active .fill {
        --seg: transparent;
      }
      .cell.waiting.state-active .fill::after {
        background: linear-gradient(90deg, transparent, var(--af-line-strong), transparent);
      }
      .seg-shown.state-done .fill {
        --seg: var(--af-success);
      }
      .state-red .fill {
        --seg: var(--af-danger);
      }
      .state-muted .fill {
        --seg: var(--af-line);
      }
      .state-replaced .fill {
        --seg: var(--af-text-2);
      }
      /* every finished phase looks the same; only the arrival is green */
      .state-done .fill {
        --seg: var(--af-text-2);
      }
      .label {
        display: flex;
        align-items: center;
        gap: var(--af-space-1);
        margin-top: var(--af-space-1);
        overflow: hidden;
        color: var(--af-text-3);
        font: var(--af-type-meta);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .state-done .label {
        color: var(--af-text-2);
      }
      .state-active .label,
      .state-red .label,
      .state-replaced .label,
      .is-last-label .label {
        color: var(--af-text);
        font-weight: var(--af-weight-strong);
      }
      .swatch {
        flex: none;
        width: var(--af-mark);
        height: var(--af-mark);
        background: var(--swatch);
      }
      .current {
        display: none;
      }
      /* below 480 px four columns are too narrow for their words: one full label under the bar, never clipped */
      @container (width < 480px) {
        .label {
          display: none;
        }
        .current {
          display: flex;
          align-items: center;
          gap: var(--af-space-1);
          margin-top: var(--af-space-1);
          color: var(--af-text);
          font: var(--af-type-meta);
          font-weight: var(--af-weight-strong);
        }
        .current .swatch {
          flex: none;
          width: var(--af-mark);
          height: var(--af-mark);
          background: var(--swatch);
        }
      }
      /* a host that tells the phases in its own words keeps only the bar */
      :host([no-labels]) .label,
      :host([no-labels]) .current {
        display: none;
      }
      @keyframes band {
        from {
          transform: translateX(-100%);
        }
        to {
          transform: translateX(340%);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .live .fill::after {
          animation: none;
          opacity: 0;
        }
        .fill {
          transition: background-color var(--af-dur-base) var(--af-ease-std);
        }
      }
    `,
  ];

  @property({ attribute: false }) delivery!: DeliveryEntry;
  @property({ attribute: false }) stats: ConfirmStats | null = null;
  @property({ reflect: true }) size: "md" | "lg" = "md";
  /** Hide the phase words under the bar, for a host that names the phases itself (the first run's journey). */
  @property({ type: Boolean, reflect: true, attribute: "no-labels" }) noLabels = false;

  private readonly tick = new TickController(this);
  private readonly store = new StoreController(this);

  /** a queued job to an offline frame says what it waits for, since when the frame is offline, and when it expires. */
  private waitingNotice(): TemplateResult | typeof nothing {
    const d = this.delivery;
    if (d.phase !== "queued") return nothing;
    let frame;
    try {
      frame = this.store.value.frame(d.device_id);
    } catch {
      return nothing; // outside the panel there is no store, so no frame to ask
    }
    if (frame?.status?.online !== false) return nothing;
    const text = t("phase.waiting", {
      frame: frame.info.name,
      until: formatClock(Date.parse(d.created_at) + QUEUE_EXPIRY_MS),
    });
    return html`<af-notice tone="warning" text=${text}></af-notice>`;
  }

  /** Label and swatch of a segment: the same words on every width; a running sub-step names its column. */
  private labelOf(seg: Segment, index: number, lastLabelIndex: number): { label: string; swatch: string } {
    const d = this.delivery;
    const labelKey = SEGMENT_LABEL[seg.id];
    let label = t(labelKey);
    let swatch = "";
    if (seg.id === "shown" && d.phase === "replaced") {
      label = t("phase.replaced.label");
      swatch = "var(--af-accent)";
    } else if (seg.id === "shown" && d.phase === "unconfirmed") {
      label = t("phase.unconfirmed.label");
    } else if (seg.id === "preparing" && seg.state === "active" && subStepOf(d.phase)) {
      label = phaseLabel(d);
    } else if (seg.state === "red") {
      label = t("phase.failed.label");
      swatch = "var(--af-danger)";
    } else if (index === lastLabelIndex && (d.phase === "cancelled" || d.phase === "expired")) {
      label = phaseLabel(d);
    }
    return { label, swatch };
  }

  private cell(seg: Segment, index: number, lastLabelIndex: number): TemplateResult {
    const live = seg.state === "active" && seg.id === "confirming";
    const press = seg.id === "preparing" && seg.state === "active";
    const color = seg.id === "uploading" ? "blue" : seg.id === "confirming" ? "yellow" : "";
    const { label, swatch } = this.labelOf(seg, index, lastLabelIndex);
    const showLabel = seg.state === "active" || seg.state === "red" || seg.state === "replaced" || index === lastLabelIndex ? "show-label" : "";
    return html`<div
      class="cell seg-${seg.id} state-${seg.state} ${color} ${live ? "live" : ""} ${seg.waiting ? "waiting" : ""} ${press ? "press" : ""} ${showLabel} ${index === lastLabelIndex ? "is-last-label" : ""}"
    >
      <div class="bar" data-id=${seg.id}><div class="fill" style="--fill:${seg.fill.toFixed(3)}"></div></div>
      <div class="label">${swatch ? html`<span class="swatch" style="--swatch:${swatch}"></span>` : nothing}<span>${label}</span></div>
    </div>`;
  }

  override render(): TemplateResult {
    const d = this.delivery;
    const segs = segmentsFor(d, this.stats, this.tick.now);
    // the label of the last segment names how the job ended
    const finished = ["shown", "replaced", "unconfirmed", "cancelled", "expired"].includes(d.phase);
    const lastLabelIndex = finished ? segs.length - 1 : -1;
    const seconds = elapsedSeconds(d, this.tick.now);
    const at = finished ? segs.length - 1 : segs.findIndex((s) => s.state === "active" || s.state === "red");
    const seg = segs[at];
    const current = seg ? this.labelOf(seg, at, lastLabelIndex) : null;
    const valuenow = Math.round((segs.reduce((n, s) => n + (s.state === "done" || s.state === "replaced" ? 1 : s.state === "active" ? (s.waiting ? 0 : s.fill) : 0), 0) / segs.length) * 100);
    return html`<div
      role="progressbar"
      aria-label=${t("delivery.progress.name")}
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow=${valuenow}
      aria-valuetext=${t("delivery.progress", { phase: phaseLabel(d), seconds })}
    >
      <div class="row">
        ${repeat(
          segs,
          (s) => s.id,
          (s, i) => this.cell(s, i, lastLabelIndex),
        )}
      </div>
      ${current ? html`<div class="current">${current.swatch ? html`<span class="swatch" style="--swatch:${current.swatch}"></span>` : nothing}<span>${current.label}</span></div>` : nothing}
      ${this.waitingNotice()}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-delivery-progress": AfDeliveryProgress;
  }
}
