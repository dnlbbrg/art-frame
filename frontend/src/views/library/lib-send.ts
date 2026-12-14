import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { ref } from "lit/directives/ref.js";
import { property, state } from "lit/decorators.js";
import { customElement } from "../../define";
import type { FrameEntry, ImageEntry } from "../../api/contract";
import { arrivalFor } from "../../data/delivery";
import { SizeController } from "../../data/layout";
import { StoreController } from "../../data/store";
import { currentLanguage, budgetExhaustedText, formatClock, t } from "../../i18n";
import { AfElement, baseStyles, emit } from "../../styles/base";
import "../../components/af-button";
import "../../components/af-notice";
import "../../components/af-help";
import "../../components/af-fields";
import "../../components/af-frame";
import { frameLook, homeLongest, slotScale } from "../../data/frame-specs";
import "../frames/strings";
import "../../components/af-frame-label";
import { houseOf, plainName } from "../../data/house";
import "../../components/af-frame-targets";
import "../../components/af-send-button";
import type { SendTarget } from "../../components/af-send-button";
import "../../components/af-segmented";
import "../../components/af-list-item";
import "../../components/af-sheet";
import { cropBox, cropStyles } from "./lib-crop";
import { FITS_FROM, fitWord, innerAspect, isTransferring, keepOn, orientationOfMounting, planSend, secondsUntilMidnight, sendableFrames, trueAspect } from "./logic";

const DURATIONS = [
  { id: "900", label: "lib.send.d15" },
  { id: "3600", label: "lib.send.d60" },
  { id: "10800", label: "lib.send.d180" },
  { id: "midnight", label: "lib.send.dMidnight" },
] as const;

/**
 * "Senden": frames grouped by place with their reported image and the
 * crop this picture gets on each one, crop mode, a temporary show, and the pairing rule for
 * several pictures. Closes at once on submit; the dock shows the tickets.
 */
@customElement("lib-send")
export class LibSend extends AfElement {
  static override styles = [
    baseStyles,
    cropStyles,
    css`
      :host {
        display: contents;
      }
      .list {
        padding: var(--af-space-2) var(--af-sheet-inset) 0;
      }
      af-list-item {
        display: block;
      }
      /* one scale for every frame: the home's longest frame is 36 px long. The glyph sits centred in a lead box of
         that length, so every frame name starts at one x whatever the frame's own size (32 + 4 = 36) */
      .lead {
        flex: none;
        display: grid;
        place-items: center;
        inline-size: calc(var(--af-space-8) + var(--af-space-1));
      }
      .assumed {
        margin: var(--af-space-3) 0 0;
        font: var(--af-type-meta);
        color: var(--af-text-2);
        text-wrap: pretty;
      }
      /* the wrapper takes the sheet footer's row; the split button fills it like the cancel beside or above it */
      .send {
        display: inline-flex;
      }
      .send af-send-button {
        flex: 1;
      }
      .send af-button {
        flex: 1;
      }
      /* on a phone the two actions are equal halves, like every sheet footer */
      .send.narrow {
        flex: 1 1 calc((100% - var(--af-space-3)) / 2);
        min-width: fit-content;
      }
      /* the crop word gets its own line under a frame's other note */
      .note.cropped {
        display: block;
      }
      .note.replaces {
        color: var(--af-accent-text);
      }
      .preview {
        justify-self: center;
        width: var(--af-thumb-xs);
      }
      .preview.landscape {
        width: var(--af-thumb-sm);
      }
      af-notice.offline {
        margin: var(--af-space-2) var(--af-sheet-inset) 0;
      }
      .empty {
        padding: var(--af-space-6) 0;
        color: var(--af-text-2);
      }
      .options {
        display: grid;
        gap: var(--af-space-4);
        margin: var(--af-space-4) var(--af-sheet-inset) 0;
        padding: var(--af-space-4) 0 var(--af-space-8);
        border-top: var(--af-border);
      }
      .opt-label {
        margin-bottom: var(--af-space-2);
        font: var(--af-type-ui-strong);
      }
      .switch-row {
        display: grid;
        gap: var(--af-space-3);
      }
      .reveal {
        display: grid;
        gap: var(--af-space-2);
        animation: reveal var(--af-dur-base) var(--af-ease-out) both;
      }
      @keyframes reveal {
        from {
          opacity: 0;
          transform: translateY(calc(-1 * var(--af-space-1)));
        }
      }
      .hint {
        color: var(--af-text-2);
        font: var(--af-type-meta);
      }
      .pairs {
        margin: 0;
        padding: 0;
        list-style: none;
        display: grid;
        gap: var(--af-space-1);
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      .pairs b {
        color: var(--af-text);
        font-weight: var(--af-weight-strong);
      }
      .problem {
        color: var(--af-danger-text);
        font: var(--af-type-meta);
      }
      .grow {
        flex: 1;
        min-width: 0;
      }
      /* narrow: the helper takes its own line above the buttons */
      .grow.alone {
        flex-basis: 100%;
      }
      @media (prefers-reduced-motion: reduce) {
        .reveal {
          animation: none;
        }
      }
    `,
  ];

  @property({ type: Boolean }) open = false;
  @property({ attribute: false }) images: ImageEntry[] = [];
  @property({ attribute: false }) preselect: string[] = [];
  @property({ attribute: false }) defaultFit: "cover" | "contain" = "cover";
  @state() private picked: string[] = [];
  @state() private fit: "cover" | "contain" = "cover";
  @state() private temporary = false;
  @state() private duration = "3600";
  @state() private busy = false;
  @state() private pickerOpen = false;
  private anchorEl: HTMLElement | null = null;
  private readonly store = new StoreController(this);
  private readonly size = new SizeController(this);

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("open") && this.open) {
      const frames = this.sendable();
      this.picked = this.preselect.length ? this.preselect : frames.length === 1 ? [frames[0]!.info.device_id] : [];
      this.fit = this.defaultFit;
      this.temporary = false;
      this.busy = false;
    }
    if (changed.has("open") && !this.open) this.pickerOpen = false;
  }

  /** Opened with no frame chosen and more than one to choose from: the "Senden an" list opens at once, so the first step is picking the frames. */
  protected override updated(changed: PropertyValues<this>): void {
    if (!changed.has("open") || !this.open || this.picked.length || this.sendable().length < 2) return;
    // a frame later: the list anchors to the footer's send control, which this render just placed
    requestAnimationFrame(() => {
      if (this.open && !this.picked.length) this.pickerOpen = true;
    });
  }

  /** Frames that can take an upload; frames without that capability are not offered. */
  private sendable(): FrameEntry[] {
    return sendableFrames(this.store.value.state.frames);
  }

  /** A picture is on its way to this frame right now, so sending replaces it. */
  private transferring(f: FrameEntry): boolean {
    const active = this.store.value.activeDelivery(f.info.device_id);
    return f.status?.online !== false && !!active && isTransferring(active.phase);
  }

  /** Sendable frames in the house's one order (rooms from Home Assistant, then loose frames). */
  private ordered(): FrameEntry[] {
    const frames = this.sendable();
    const house = houseOf(frames, this.store.value.state.home, currentLanguage());
    if (!house.hasRooms) return house.flat;
    return house.sections.flatMap((section) => (section.kind === "noroom" ? section.frames : section.rooms.flatMap((r) => r.frames)));
  }

  /** Targets in list order (the order that pairs several pictures with frames). */
  private orderedTargets(): string[] {
    const order = this.ordered().map((f) => f.info.device_id);
    return order.filter((id) => this.picked.includes(id));
  }

  private async submit(): Promise<void> {
    const plan = planSend(
      this.images.map((i) => i.id),
      this.orderedTargets(),
    );
    if (!plan.ok || this.busy) return;
    const store = this.store.value;
    const temporarySeconds = this.temporary ? (this.duration === "midnight" ? secondsUntilMidnight(new Date()) : Number(this.duration)) : null;
    const targets = this.images.length === 1 ? this.orderedTargets() : plan.pairs.map((p) => p.deviceId);
    this.busy = true;
    try {
      await store.actions.send({ image_ids: this.images.map((i) => i.id), targets, fit: this.fit, temporary_seconds: temporarySeconds });
      emit(this, "lib-sent", { count: plan.pairs.length });
    } catch (err) {
      this.busy = false;
      const code = (err as { code?: string }).code;
      store.toast(code === "budget_exhausted" ? budgetExhaustedText() : t("lib.send.failed", { reason: err instanceof Error ? err.message : String(err) }), { tone: "red" });
    }
  }

  private renderRow(f: FrameEntry, pairs: ReadonlyMap<string, ImageEntry>): TemplateResult {
    const id = f.info.device_id;
    const orientation = orientationOfMounting(f.info.mounting);
    const look = frameLook(f.info);
    const aspect = innerAspect(orientation, f.info.mat_percent);
    const offline = f.status?.online === false;
    // A busy frame already shows its phase in the label; only chosen frames are listed here, so the replace note shows for them.
    const replaces = !offline && this.transferring(f);
    // One picture: its crop on every frame. Several: the picture paired with this frame, once it is chosen.
    const image = this.images.length === 1 ? this.images[0] : pairs.get(id);
    const cropped = !!image && this.fit === "cover" && keepOn(trueAspect(image), orientation) < FITS_FROM;
    const note = offline ? t("lib.send.offlineNote") : replaces ? t("lib.send.replacesRow") : "";
    return html`<af-list-item static>
      <span slot="leading" class="lead"><af-frame class="mini" gen=${look.gen} size=${look.size} color=${look.color} .scale=${slotScale(look, 36, homeLongest(this.store.value.state.frames))} src=${f.current_url ?? ""} avg-color=${f.avg_color ?? ""} orientation=${orientation} .mat=${f.info.mat_percent} .sweep=${false} state=${f.current_url ? "idle" : "empty"} .arrival=${arrivalFor(this.store.value.lastDelivery(id), f.confirm_stats, Date.now())}></af-frame></span>
      <af-frame-label device-id=${id}></af-frame-label>
      ${note ? html`<span slot="meta" class="note ${replaces ? "replaces" : ""}">${note}</span>` : nothing}
      ${cropped ? html`<span slot="meta" class="note cropped">${t("lib.fit.cropped")}</span>` : nothing}
      ${image ? html`<span slot="trailing" class="preview ${orientation}">${cropBox(image, aspect, { fit: this.fit, label: t("lib.send.cropFor", { frame: f.info.name }) })}</span>` : nothing}
    </af-list-item>`;
  }

  /** Every frame that can take an upload is offline: the statement sits above the rows. Sending to one stays possible, the job waits. */
  private renderAllOffline(frames: FrameEntry[]): TemplateResult {
    const since = formatClock(frames.map((f) => f.status?.observed_at ?? "").reduce((a, b) => (a > b ? a : b)));
    return html`<af-notice class="offline" tone="warning" text=${t("lib.send.noFrames")} detail=${t("lib.send.noFramesText", { n: frames.length, time: since })}>
      <af-button variant="quiet" icon="rotate" @click=${() => void this.store.value.bootstrap()}>${t("lib.send.noFramesAction")}</af-button>
    </af-notice>`;
  }

  /**
   * The local wake time of an asleep frame ("7:00"), or "" when it is awake or sleeps with no end (an open hold has no time to name).
   */
  private wakeAt(f: FrameEntry): string {
    const s = this.store.value.state.sleep.frames.find((x) => x.device_id === f.info.device_id);
    return s?.asleep && s.until ? formatClock(s.until) : "";
  }

  /**
   * The picker's line for a frame: how it shows the one picture with Füllen ("Ganz zu sehen", "Beschnitten"), so
   * the frames that suit it stand out before any is chosen, and when an asleep frame wakes.
   */
  private pickMeta(f: FrameEntry): string {
    const image = this.images.length === 1 ? this.images[0] : undefined;
    const fit = image && this.fit === "cover" ? fitWord(trueAspect(image), orientationOfMounting(f.info.mounting)) : "";
    const wake = this.wakeAt(f);
    return [fit, wake ? t("lib.send.asleepNote", { t: wake }) : ""].filter(Boolean).join(" · ");
  }

  override render(): TemplateResult {
    const frames = this.ordered();
    const count = this.images.length;
    const targets = this.orderedTargets();
    const plan = planSend(
      this.images.map((i) => i.id),
      targets,
    );
    const chosen = frames.filter((f) => targets.includes(f.info.device_id));
    const first = this.images[0];
    const sub = count === 1 ? first?.title?.trim() || t("count.images", { n: 1 }) : t("count.images", { n: count });
    const schedule = html`<af-button class="link" variant="link" @click=${() => emit(this, "lib-schedule")}>${t("lib.send.schedule")}</af-button>`;
    // More pictures than frames can never pair: say so from the start instead of asking to pick frames.
    // Only the picked frames count, so the note stays quiet until a frame is chosen.
    const assumed = chosen.filter((f) => !f.info.size_class_set).length;
    const tooMany = frames.length > 0 && count > frames.length;
    const allOffline = frames.length > 0 && frames.every((f) => f.status?.online === false);
    const reason = tooMany
      ? t("lib.send.tooManyFrames", { images: count, n: frames.length })
      : plan.reason === "too-many-images"
        ? t("lib.send.tooMany", { images: count, frames: targets.length })
        : plan.reason === "no-targets" && frames.length
          ? t("lib.send.pickHint")
          : "";
    const helper = tooMany || plan.reason === "too-many-images" ? html`<span class="problem">${reason}</span> ${schedule}` : reason ? html`<span class="hint">${reason}</span>` : null;
    const pairs = new Map<string, ImageEntry>();
    for (const p of plan.pairs) {
      const image = this.images.find((i) => i.id === p.imageId);
      if (image) pairs.set(p.deviceId, image);
    }
    const sendTargets: SendTarget[] = chosen.map((f) => ({ id: f.info.device_id, name: plainName(f), orientation: orientationOfMounting(f.info.mounting) }));
    const stage = first && first.width > first.height ? "landscape" : "portrait";
    const pick = (): void => {
      this.pickerOpen = true;
    };
    return html`<af-dialog size="lg" detent=${allOffline || frames.length === 0 ? "fit" : ""} ?open=${this.open} heading=${t("lib.send.title")} sub=${sub} @af-close=${() => emit(this, "lib-close")}>
      <af-help slot="header-actions" topic="help.send" about=${t("lib.send.title")}></af-help>
      ${frames.length === 0
        ? html`<div class="list"><p class="empty">${t("lib.send.noFrames")}</p></div>`
        : html`${allOffline ? this.renderAllOffline(frames) : nothing}<div class="list">
            ${chosen.map((f) => this.renderRow(f, pairs))}
            ${assumed ? html`<p class="assumed">${t(this.store.value.state.isAdmin ? "frames.assumed" : "frames.assumedViewer", { n: assumed })}</p>` : nothing}
          </div>`}
      <div class="options">
        <div>
          <div class="opt-label" id="fit-label">${t("lib.send.fit")} <af-help topic="help.editor.fit" about=${t("lib.send.fit")}></af-help></div>
          <af-segmented
            label=${t("lib.send.fit")}
            .options=${[
              { id: "cover", label: t("term.fit.cover") },
              { id: "contain", label: t("term.fit.contain") },
            ]}
            value=${this.fit}
            @af-change=${(e: CustomEvent<string>) => (this.fit = e.detail as "cover" | "contain")}
          ></af-segmented>
        </div>
        <div class="switch-row">
          <af-switch label=${t("term.temporary")} ?checked=${this.temporary} @af-change=${(e: CustomEvent<boolean>) => (this.temporary = e.detail)}></af-switch>
          ${this.temporary
            ? html`<div class="reveal">
                <af-segmented
                  label=${t("term.temporary")}
                  .options=${DURATIONS.map((d) => ({ id: d.id, label: t(d.label) }))}
                  value=${this.duration}
                  @af-change=${(e: CustomEvent<string>) => (this.duration = e.detail)}
                ></af-segmented>
                <div class="hint">${t("lib.send.temporaryNote")} <af-help topic="help.send.temporary" about=${t("term.temporary")}></af-help></div>
              </div>`
            : nothing}
        </div>
        ${count > 1 && plan.ok
          ? html`<ul class="pairs" aria-label=${t("lib.send.pairs")}>
              ${plan.pairs.map((p) => html`<li><b>${this.images.find((i) => i.id === p.imageId)?.title ?? t("common.untitled")}</b> ${t("lib.send.pairTo", { frame: this.store.value.frameName(p.deviceId) })}</li>`)}
            </ul>`
          : nothing}
      </div>
      ${helper ? html`<div slot="footer" class="grow ${this.size.value === "narrow" ? "alone" : ""}">${helper}</div>` : nothing}
      <af-button slot="footer" variant="quiet" @click=${() => emit(this, "lib-close")}>${t("action.cancel")}</af-button>
      <span slot="footer" class="send ${this.size.value === "narrow" ? "narrow" : ""}" ${ref((el) => (this.anchorEl = (el as HTMLElement | undefined) ?? null))}>
        ${sendTargets.length
          ? html`<af-send-button
              .targets=${sendTargets}
              ?narrow=${this.size.value === "narrow"}
              ?expanded=${this.pickerOpen}
              ?busy=${this.busy}
              ?disabled=${!plan.ok}
              disabled-reason=${reason}
              @af-send=${() => void this.submit()}
              @af-pick=${pick}
            ></af-send-button>`
          : html`<af-button variant="secondary" ?disabled=${frames.length === 0} @click=${pick}>${t("send.chooseFrames")}</af-button>`}
      </span>
      <af-frame-targets
        .frames=${frames}
        .home=${this.store.value.state.home}
        .selected=${this.picked}
        .stage=${stage}
        context="library"
        .meta=${(f: FrameEntry) => this.pickMeta(f)}
        .anchor=${this.anchorEl}
        ?open=${this.pickerOpen}
        @af-change=${(e: CustomEvent<string[]>) => (this.picked = e.detail)}
        @af-close=${() => (this.pickerOpen = false)}
      ></af-frame-targets>
    </af-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "lib-send": LibSend;
  }
}
