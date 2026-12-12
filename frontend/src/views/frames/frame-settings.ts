import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../../define";
import { errorMessage, StoreController } from "../../data/store";
import { formatPercent, t } from "../../i18n";
import { orientationFor } from "../../data/delivery";
import { AfElement, baseStyles, emit } from "../../styles/base";
import "../../components/af-fields";
import "../../components/af-help";
import "../../components/af-icon";
import "../../components/af-list-item";
import "../../components/af-segmented";
import "../../components/af-sheet";
import "./strings";

const SAVE_DELAY_MS = 450;
const SAVED_SHOWN_MS = 2000;
const BACKGROUNDS = ["blur", "black", "white"];
const ORIENTATIONS = ["portrait", "landscape"] as const;

/** The orientation choice, the same in the detail and in the settings sheet: portrait first, full names. */
export function orientationOptions(): { id: string; label: string; icon: string }[] {
  return ORIENTATIONS.map((o) => ({ id: o, label: t(`frames.orientation.${o}`), icon: o }));
}

/** The same orientation hung the other way round: 0 and 180 (portrait), 270 and 90 (landscape). */
export function flipped(mounting: number): number {
  return (mounting + 180) % 360;
}

/**
 * Frame settings (admin): name, orientation (portrait or landscape, plus "mounted upside down"), the
 * digital white border and the background used when a picture is fitted. Size and frame sit on the
 * detail page itself (af-frame-physical).
 * Every change saves on its own; the sheet says "Gespeichert" (`term.saved`) afterwards. The mat slider previews
 * live on the frame behind it through `af-preview`.
 */
@customElement("af-frame-settings")
export class AfFrameSettings extends AfElement {
  static override styles = [
    baseStyles,
    css`
      .form {
        display: flex;
        flex-direction: column;
        gap: var(--af-space-6);
      }
      .group {
        display: flex;
        flex-direction: column;
        gap: var(--af-space-2);
      }
      .label {
        font: var(--af-type-ui-strong);
      }
      .helper {
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      .rooms {
        display: flex;
        flex-direction: column;
      }
      .floor {
        padding: var(--af-space-2) var(--af-space-4) 0;
        font: var(--af-type-meta);
        color: var(--af-text-3);
      }
      .status {
        display: inline-flex;
        align-items: center;
        gap: var(--af-space-2);
        min-height: var(--af-icon-lg);
        font: var(--af-type-meta);
        color: var(--af-text-2);
        opacity: 0;
        transform: translateY(var(--af-space-0));
        transition:
          opacity var(--af-dur-fast) var(--af-ease-out),
          transform var(--af-dur-fast) var(--af-ease-out);
      }
      .status.on {
        opacity: 1;
        transform: none;
      }
      .status.error {
        color: var(--af-danger-text);
      }
      .status .swatch {
        width: var(--af-mark);
        height: var(--af-mark);
        background: var(--af-success);
      }
      .status.error .swatch {
        background: var(--af-danger);
      }
    `,
  ];

  @property({ attribute: "device-id" }) deviceId = "";
  @property({ type: Boolean, reflect: true }) open = false;
  @state() private name = "";
  @state() private mat = 0;
  @state() private status: "idle" | "saved" | "error" = "idle";
  @state() private message = "";
  private readonly store = new StoreController(this);
  private timer = 0;
  private statusTimer = 0;
  private pending: Record<string, string | number | boolean | null> = {};

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("open") && this.open) {
      const info = this.store.value.frame(this.deviceId)?.info;
      this.name = info?.name ?? "";
      this.mat = info?.mat_percent ?? 0;
      this.status = "idle";
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearTimeout(this.timer);
    window.clearTimeout(this.statusTimer);
  }

  private queue(patch: Record<string, string | number | boolean | null>, delay: number): void {
    this.pending = { ...this.pending, ...patch };
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush(), delay);
  }

  private async flush(): Promise<void> {
    const patch = this.pending;
    this.pending = {};
    if (!Object.keys(patch).length) return;
    try {
      await this.store.value.actions.updateFrame(this.deviceId, patch);
      this.status = "saved";
      this.message = t("frames.settings.saved");
    } catch (err) {
      this.status = "error";
      this.message = t("frames.settings.failed", { reason: errorMessage(err) });
    }
    window.clearTimeout(this.statusTimer);
    if (this.status === "saved") this.statusTimer = window.setTimeout(() => (this.status = "idle"), SAVED_SHOWN_MS);
  }

  private close(): void {
    if (this.timer) {
      window.clearTimeout(this.timer);
      void this.flush();
    }
    emit(this, "af-preview", null);
    emit(this, "af-close");
  }

  /** The frame's room in Home Assistant: "Kein Raum", then the areas grouped by floor in HA's order. */
  private renderRoomPicker(current: string | null): TemplateResult | typeof nothing {
    const home = this.store.value.state.home;
    if (home.areas.length === 0) return nothing;
    const row = (id: string | null, name: string): TemplateResult =>
      html`<af-list-item radio density="compact" ?selected=${current === id} @af-activate=${() => this.queue({ area_id: id }, 0)}>${name}</af-list-item>`;
    const floorIds = new Set(home.floors.map((f) => f.floor_id));
    const groups = [
      ...home.floors.map((f) => ({ name: f.name, areas: home.areas.filter((a) => a.floor_id === f.floor_id) })),
      { name: "", areas: home.areas.filter((a) => !a.floor_id || !floorIds.has(a.floor_id)) },
    ].filter((g) => g.areas.length > 0);
    return html`<div class="group">
      <span class="label">${t("frames.settings.room")}</span>
      <div class="rooms" role="radiogroup" aria-label=${t("frames.settings.room")}>
        ${row(null, t("frames.settings.noRoom"))}
        ${groups.map((g) => html`${g.name ? html`<span class="floor">${g.name}</span>` : nothing}${g.areas.map((a) => row(a.area_id, a.name))}`)}
      </div>
    </div>`;
  }

  override render(): TemplateResult | typeof nothing {
    const info = this.store.value.frame(this.deviceId)?.info;
    if (!info) return nothing;
    return html`<af-sheet ?open=${this.open} heading=${t("frames.settings.title")} @af-close=${(e: Event) => {
        e.stopPropagation();
        this.close();
      }}>
      <af-help slot="header-actions" topic="help.frame.settings" about=${t("frames.settings.title")}></af-help>
      <div class="form">
        <af-field
          label=${t("frames.settings.name")}
          placeholder=${info.name}
          helper=${t("frames.settings.nameHelper")}
          .value=${this.name}
          @af-input=${(e: CustomEvent<string>) => {
            this.name = e.detail;
            if (e.detail.trim()) this.queue({ name: e.detail.trim() }, SAVE_DELAY_MS);
          }}
        ></af-field>
        ${this.renderRoomPicker(info.area_id ?? null)}
        <div class="group">
          <span class="label">${t("frames.orientation")}</span>
          <af-segmented
            label=${t("frames.orientation")}
            .options=${orientationOptions()}
            value=${orientationFor(info.mounting)}
            @af-change=${(e: CustomEvent<string>) => this.queue({ orientation: e.detail }, 0)}
          ></af-segmented>
          <span class="helper">${t("frames.orientation.helper")}</span>
        </div>
        <div class="group">
          <af-switch
            label=${t("frames.settings.flipped")}
            ?checked=${info.mounting === 90 || info.mounting === 180}
            @af-change=${() => this.queue({ mounting: flipped(info.mounting) }, 0)}
          ></af-switch>
          <span class="helper">${t("frames.settings.flippedHelper")} <af-help topic="help.frame.upsideDown" about=${t("frames.settings.flipped")}></af-help></span>
        </div>
        <af-slider
          label=${t("frames.settings.mat")}
          min="0"
          max="20"
          step="1"
          default-value="0"
          .value=${this.mat}
          .format=${(v: number) => formatPercent(v)}
          @af-input=${(e: CustomEvent<number>) => {
            this.mat = e.detail;
            emit(this, "af-preview", { mat: e.detail });
            this.queue({ mat_percent: e.detail }, SAVE_DELAY_MS);
          }}
        ></af-slider>
        <div class="group">
          <span class="label">${t("frames.settings.background")}</span>
          <af-segmented
            label=${t("frames.settings.background")}
            .options=${BACKGROUNDS.map((b) => ({ id: b, label: t(`frames.settings.background.${b}`) }))}
            value=${BACKGROUNDS.includes(info.contain_background) ? info.contain_background : "blur"}
            @af-change=${(e: CustomEvent<string>) => this.queue({ contain_background: e.detail }, 0)}
          ></af-segmented>
          <span class="helper">${t("frames.settings.backgroundHelper")}</span>
        </div>
        <div class="status ${this.status === "idle" ? "" : "on"} ${this.status === "error" ? "error" : ""}" role="status" aria-live="polite">
          ${this.status === "idle" ? nothing : html`<span class="swatch"></span><span>${this.message}</span>`}
        </div>
      </div>
    </af-sheet>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-frame-settings": AfFrameSettings;
  }
}
