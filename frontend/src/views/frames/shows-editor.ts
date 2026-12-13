import { html, nothing, type TemplateResult } from "lit";
import { customElement } from "../../define";
import { baseStyles } from "../../styles/base";
import { currentLanguage, t } from "../../i18n";
import { emit } from "../../styles/base";
import "../../components/af-button";
import "../../components/af-confirm";
import "../../components/af-help";
import "../../components/af-list-item";
import "../../components/af-segmented";
import "../../components/af-sheet";
import "../../components/af-skeleton";
import "../schedules/budget-meter";
import { budgetLevel, minIntervalMinutes, WEEK } from "../schedules/logic";
import { planName, type Names } from "../schedules/sleep-logic";
import "./frame-picker";
import { costSentence, batteryRangeFor, PRESET_INTERVALS, presetRow } from "./shows-logic";
import "./shows-strings";
import { showsEditorStyles } from "./shows-editor-styles";
import { AfShowsEditorSource } from "./shows-editor-source";

/**
 * The editor of what a frame shows: mode, source, interval and time of the frame's own setting in
 * one side sheet (a bottom sheet on a phone). Saving is explicit; the live sentence on top says what will happen.
 * Fires `af-close`.
 */
@customElement("af-shows-editor")
export class AfShowsEditor extends AfShowsEditorSource {
  static override styles = [baseStyles, showsEditorStyles];

  private renderPresets(): TemplateResult {
    const store = this.store.value;
    const battery = store.frame(this.deviceId)?.status?.battery ?? null;
    const d = this.draft;
    const floor = minIntervalMinutes(1);
    const rows = PRESET_INTERVALS.map((m) => presetRow(m, this.preview, this.deviceId, typeof battery === "number" ? battery : null, floor));
    const loaded = this.preview !== null;
    // a skeleton only while a request is in flight; a settled preview without a figure shows no meta line
    const waiting = this.previewing && !loaded;
    const radio = (key: string, selected: boolean, onPick: () => void, disabled: boolean, title: string, meta: string | null, range: string | null, detail?: TemplateResult): TemplateResult =>
      html`<af-list-item radio density="compact" data-key=${key} ?disabled=${disabled} ?selected=${selected} @af-activate=${onPick}>
        ${title}
        <span slot="meta" class=${this.previewing && loaded ? "stale" : ""}>${meta ?? (waiting ? html`<af-skeleton class="meta-sk" line></af-skeleton>` : nothing)}</span>
        ${range ? html`<span slot="trailing" class="range">${range}</span>` : nothing} ${detail ? html`<div slot="detail">${detail}</div>` : nothing}
      </af-list-item>`;
    const tooLow = d.interval_minutes < floor;
    const shown = this.unit === "h" ? d.interval_minutes / 60 : d.interval_minutes;
    const customCost = this.custom ? presetRow(d.interval_minutes, this.preview, this.deviceId, typeof battery === "number" ? battery : null, floor) : null;
    const customDetail = html`<div class="row2">
        <af-field
          class="interval"
          variant="value"
          chars="4"
          type="decimal"
          stepper
          .min=${this.unit === "h" ? 1 : 5}
          .step=${this.unit === "h" ? 1 : 5}
          aria-name=${t("sched.ed.interval")}
          ?error=${tooLow}
          .value=${Number.isFinite(shown) ? String(shown) : ""}
          @af-input=${(e: CustomEvent<string>) => {
            const n = Number(e.detail);
            const ok = e.detail !== "" && Number.isFinite(n);
            const minutes = ok ? Math.round(n * (this.unit === "h" ? 60 : 1)) : 0;
            if (ok && this.unit === "h" && !Number.isInteger(n)) this.unit = "min";
            this.patch({ interval_minutes: minutes });
          }}
        ></af-field>
        <af-segmented
          label=${t("sched.ed.unit")}
          .options=${[
            { id: "min", label: t("sched.unit.min") },
            { id: "h", label: t("sched.unit.h") },
          ]}
          .value=${this.unit}
          @af-change=${(e: CustomEvent<string>) => this.setUnit(e.detail === "min" ? "min" : "h")}
        ></af-segmented>
      </div>
      ${tooLow ? html`<div class="helper err">${t("sched.ed.intervalMin", { min: floor, n: 1 })}</div>` : nothing}`;
    return html`<fieldset>
      <legend>${t("sched.ed.interval")} <af-help topic="help.schedules.minInterval" about=${t("sched.ed.interval")}></af-help></legend>
      <div class="group" role="radiogroup" aria-label=${t("sched.ed.interval")}>
        ${rows.map((r) =>
          radio(
            String(r.minutes),
            !this.custom && d.interval_minutes === r.minutes,
            () => {
              this.custom = false;
              this.unit = r.minutes % 60 === 0 ? "h" : "min";
              this.patch({ interval_minutes: r.minutes });
            },
            r.disabled,
            r.label,
            r.meta,
            r.range,
          ),
        )}
        ${radio("custom", this.custom, () => (this.custom = true), false, t("shows.preset.custom"), this.custom ? (customCost?.meta ?? null) : "", this.custom ? (customCost?.range ?? null) : null, this.custom ? customDetail : undefined)}
      </div>
    </fieldset>`;
  }

  private renderTime(): TemplateResult {
    const store = this.store.value;
    const d = this.draft;
    const sleep = store.state.sleep.frames.find((f) => f.device_id === this.deviceId);
    const plans = store.state.sleep.plans.filter((p) => p.enabled && sleep?.plan_ids.includes(p.id));
    const names: Names = {
      frame: (id) => store.frameName(id),
      place: (id) => store.state.places.find((p) => p.id === id)?.name ?? "",
      rotation: (id) => store.state.rotations.find((r) => r.id === id)?.name ?? "",
    };
    const dayFmt = new Intl.DateTimeFormat(currentLanguage(), { weekday: "short" });
    const longFmt = new Intl.DateTimeFormat(currentLanguage(), { weekday: "long" });
    const label = (day: number): string =>
      dayFmt
        .format(new Date(2024, 0, 1 + day))
        .replace(".", "")
        .slice(0, 2);
    const w = d.windows[0];
    const body = this.origin.windowsLocked
      ? html`<div class="link-row">
          <p>${t("shows.time.many", { n: d.windows.length })}</p>
          <af-button variant="link" @click=${() => emit(this, "af-navigate", `${this.basePath}/schedules/${this.origin.ownId ?? ""}`)}>${t("shows.time.edit")}</af-button>
        </div>`
      : html`<af-segmented
            label=${t("shows.ed.time")}
            .options=${[
              { id: "all", label: t("shows.time.allDay") },
              { id: "between", label: t("shows.time.between") },
            ]}
            .value=${w ? "between" : "all"}
            @af-change=${(e: CustomEvent<string>) => this.setTime(e.detail === "between")}
          ></af-segmented>
          ${w ? nothing : html`<div class="helper">${t("shows.time.allDayHelp")}</div>`}
          ${
            w
              ? html`<div class="span">
                  <af-segmented
                    multiple
                    label=${t("shows.ed.time")}
                    .options=${WEEK.map((day) => ({ id: String(day), label: label(day), ariaLabel: longFmt.format(new Date(2024, 0, 1 + day)) }))}
                    .values=${w.days.map(String)}
                    @af-change=${(e: CustomEvent<string[]>) => this.setWindow({ days: e.detail.map(Number).sort() })}
                  ></af-segmented>
                  <div class="times">
                    <af-field label=${t("sched.ed.from")} type="time" .value=${w.start} @af-input=${(e: CustomEvent<string>) => this.setWindow({ start: e.detail })}></af-field>
                    <af-field label=${t("sched.ed.to")} type="time" .value=${w.end} @af-input=${(e: CustomEvent<string>) => this.setWindow({ end: e.detail })}></af-field>
                  </div>
                  ${w.days.length === 0 ? html`<div class="helper err">${t("sched.ed.noDays")}</div>` : nothing}
                </div>`
              : nothing
          }`;
    return html`<fieldset>
      <legend>${t("shows.ed.time")} <af-help topic="help.schedules.windows" about=${t("shows.ed.time")}></af-help></legend>
      ${body} ${plans.map((p) => html`<div class="helper">${t("shows.time.sleep", { plan: t("shows.quote", { name: planName(p, names, store.state.places) }) })}</div>`)}
      ${this.origin.ownId && sleep?.dead_rotation_ids.includes(this.origin.ownId) ? html`<div class="helper warn">${t("shows.time.never")}</div>` : nothing}
    </fieldset>`;
  }

  private renderCost(): TemplateResult {
    const store = this.store.value;
    const d = this.draft;
    const usage = store.state.usage;
    const cost = this.costOf();
    const shape = this.preview;
    const sentence = costSentence({
      mode: d.mode,
      source: d.source,
      deviceId: this.deviceId,
      cost: d.mode === "static" ? null : cost,
      callsPerChange: shape?.calls_per_change ?? 0,
      share: usage.share,
      batteryRange: batteryRangeFor(shape?.battery[this.deviceId], d.interval_minutes),
    });
    const exhausted = store.budgetExhausted();
    const mine = d.mode === "static" ? 0 : (cost?.requests_per_day ?? 0);
    const projected = cost?.projected ?? usage.used_today;
    const limit = shape?.limit ?? usage.share;
    const level = exhausted ? "over" : budgetLevel(projected, limit);
    return html`<div class="costs">
      ${sentence ? html`<p class="cost ${this.previewing ? "stale" : ""}" aria-live="polite">${sentence}</p>` : nothing}
      <af-budget-meter
        compact
        .used=${usage.used_today}
        .others=${Math.max(0, projected - usage.used_today - mine)}
        .mine=${mine}
        .share=${usage.share}
        .projected=${null}
        level=${level}
        ?stale=${this.previewing}
      ></af-budget-meter>
    </div>`;
  }

  /** "Wieder wie die Wand": a section of its own at the end of the form that says what it deletes. */
  private renderBack(): TemplateResult | typeof nothing {
    const store = this.store.value;
    const walls = this.origin.shows.kind === "own" ? this.origin.shows.replacesWalls : [];
    if (walls.length === 0 || this.origin.before.length === 0) return nothing;
    const wall = walls.map((p) => p.name).join(", ");
    return html`<fieldset class="back">
      <af-button variant="destructive-quiet" icon="trash" ?disabled=${this.saving} @click=${() => void this.backToWall()}>${t("shows.ed.backToWall", { wall })}</af-button>
      <div class="helper">${t("shows.ed.backToWallHelp", { frame: store.frameName(this.deviceId), wall })}</div>
    </fieldset>`;
  }

  private renderFooter(blockedBy: string): TemplateResult {
    return html`<div slot="footer" class="footer">
      ${this.error ? html`<p class="err" role="alert">${this.error}</p>` : nothing}
      <div class="actions">
        <span class="spacer"></span>
        <af-button @click=${() => this.cancel()}>${t("action.cancel")}</af-button>
        <af-button variant="primary" ?loading=${this.saving} loading-label=${t("action.saving")} disabled-reason=${blockedBy} ?disabled=${blockedBy !== ""} @click=${() => void this.save()}
          >${t("action.save")}</af-button
        >
      </div>
    </div>`;
  }

  override render(): TemplateResult {
    const store = this.store.value;
    const entry = store.frame(this.deviceId);
    if (!entry) return html``;
    const d = this.draft;
    const blockedBy = this.blocked();
    const rotates = d.mode === "rotate";
    return html`<af-sheet ?open=${this.open} focus-title heading=${t("shows.ed.title", { frame: store.frameName(this.deviceId) })} @af-close=${() => this.cancel()}>
        <div class="form">
          ${this.renderLive()} ${this.renderMode()} ${rotates ? html`${this.renderSource()} ${this.renderPresets()} ${this.renderTime()}` : this.renderPicture()} ${this.renderCost()}
          ${this.renderBack()}
        </div>
        ${this.renderFooter(blockedBy)}
      </af-sheet>
      <af-confirm
        ?open=${this.discardOpen}
        heading=${t("shows.ed.discard")}
        confirm-label=${t("shows.ed.discardConfirm")}
        @af-cancel=${() => (this.discardOpen = false)}
        @af-confirm=${() => {
          this.discardOpen = false;
          this.close();
        }}
      ></af-confirm>
      <af-frame-picker device-id=${this.deviceId} ?open=${this.pickerOpen} @af-close=${() => (this.pickerOpen = false)}></af-frame-picker>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-shows-editor": AfShowsEditor;
  }
}
