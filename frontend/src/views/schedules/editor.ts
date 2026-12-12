import { html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../../define";
import type { Album, BatteryWhatIf, FrameEntry, Home, ImageEntry, Place, Rotation, RotationWindow, Usage } from "../../api/contract";
import "../../components/af-button";
import "../../components/af-fields";
import "../../components/af-help";
import "../../components/af-icon";
import "../../components/af-icon-button";
import "../../components/af-image";
import "../../components/af-list-item";
import "../../components/af-menu";
import "../../components/af-rolling-number";
import "../../components/af-segmented";
import "../../components/af-sheet";
import { EMPTY_HOME, frameRef, houseOf } from "../../data/house";
import { SizeController } from "../../data/layout";
import { currentLanguage, formatClock, formatNumber, formatPercent, t } from "../../i18n";
import { AfElement, emit } from "../../styles/base";
import { prefersReducedMotion } from "../../styles/motion";
import { editorStyles } from "./editor-styles";
import "./budget-meter";
import { batteryRows, everyWords, intervalWords, joinNames } from "./describe";
import {
  blankRotation,
  type EditorBudget,
  editorBudget,
  type EditorBudgetInput,
  fittingIntervalFor,
  intervalWording,
  minIntervalMinutes,
  overlappingWindows,
  parseClock,
  sharedWith,
  targetFrameIds,
  validationProblem,
  WEEK,
} from "./logic";
import "./strings";

export interface Preview {
  projected: number;
  share: number;
  /** The runtime per frame at each offered interval; a frame without a forecast is missing. */
  battery?: Record<string, BatteryWhatIf[]>;
}

export interface EditorDeps {
  preview: (rotation: Omit<Rotation, "id"> & { id?: string }) => Promise<Preview>;
  save: (rotation: Omit<Rotation, "id"> & { id?: string }) => Promise<Rotation>;
  cover: (album: Album) => ImageEntry | undefined;
  /** Images in the whole library, or null while unknown (the one step default of a household without albums). */
  libraryTotal?: () => number | null;
  /** Create the album "Alle Bilder" from every library image. */
  albumFromAll?: () => Promise<Album>;
}

const LOW_BATTERY = 30;

/**
 * The schedule editor: a side sheet on wide, a full sheet on narrow.
 * Fields run target, album, kind, interval, windows, battery (quiet time is a sleep plan of the page); the request budget is
 * pinned above the footer and updates live (debounced 300 ms) through `rotation/preview_usage`.
 */
@customElement("af-schedule-editor")
export class AfScheduleEditor extends AfElement {
  static override styles = editorStyles;

  @property({ type: Boolean }) open = false;
  /** The rotation to edit; null for a new one. */
  @property({ attribute: false }) rotation: Rotation | null = null;
  @property({ attribute: false }) frames: FrameEntry[] = [];
  @property({ attribute: false }) places: Place[] = [];
  /** Rooms and floors from Home Assistant, to group the frames the way every picker does. */
  @property({ attribute: false }) home: Home = EMPTY_HOME;
  @property({ attribute: false }) albums: Album[] = [];
  @property({ attribute: false }) rotations: Rotation[] = [];
  @property({ attribute: false }) usage!: Usage;
  @property({ attribute: false }) deps!: EditorDeps;
  /** Target a new schedule starts with; null picks the first place or frame. */
  @property({ attribute: false }) target: { type: Rotation["target_type"]; id: string } | null = null;

  private readonly size = new SizeController(this);
  /** Narrow: the budget block is one line until tapped. */
  @state() private budgetOpen = false;
  @state() private draft: Omit<Rotation, "id"> = blankRotation("");
  @state() private unit: "min" | "h" = "h";
  @state() private preview: Preview | null = null;
  @state() private previewing = false;
  @state() private saving = false;
  @state() private creatingAlbum = false;
  @state() private error = "";
  private debounce = 0;
  private previewSeq = 0;

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("open") && this.open) {
      const src = this.rotation;
      this.draft = src
        ? structuredClone({ ...src, id: undefined } as Omit<Rotation, "id">)
        : this.prefilled();
      this.unit = this.draft.interval_minutes % 60 === 0 ? "h" : "min";
      this.error = "";
      this.preview = null;
      this.saving = false;
      this.budgetOpen = false;
      this.queuePreview(true);
    }
  }

  private prefilled(): Omit<Rotation, "id"> {
    return blankRotation(this.albums[0]?.id ?? "", this.target ?? this.firstTarget());
  }

  private firstTarget(): { type: Rotation["target_type"]; id: string } | undefined {
    const place = this.places[0];
    if (place) return { type: "place", id: place.id };
    const frame = this.frames[0];
    return frame ? { type: "frame", id: frame.info.device_id } : undefined;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearTimeout(this.debounce);
  }

  private patch(change: Partial<Omit<Rotation, "id">>): void {
    // the album of an albums source is the first of its list: a changed album keeps both in step
    const albums = "album_id" in change && !("album_ids" in change) && this.draft.source === "albums" ? { album_ids: change.album_id ? [change.album_id] : [] } : {};
    this.draft = { ...this.draft, ...change, ...albums };
    this.error = "";
    this.queuePreview();
  }

  private queuePreview(immediate = false): void {
    window.clearTimeout(this.debounce);
    this.previewing = true;
    const run = async (): Promise<void> => {
      const seq = ++this.previewSeq;
      try {
        const result = await this.deps.preview({ ...this.draft, ...(this.rotation ? { id: this.rotation.id } : {}) });
        if (seq === this.previewSeq) this.preview = result;
      } catch {
        // The local estimate keeps the budget readable when the preview fails.
        if (seq === this.previewSeq) this.preview = null;
      } finally {
        if (seq === this.previewSeq) this.previewing = false;
      }
    };
    this.debounce = window.setTimeout(() => void run(), immediate ? 0 : 300);
  }

  private frameCount(): number {
    return Math.max(1, targetFrameIds(this.draft, this.places, this.rotations).length);
  }

  private floor(): number {
    return minIntervalMinutes(this.frameCount());
  }

  private album(id: string): Album | undefined {
    return this.albums.find((a) => a.id === id);
  }

  private budgetInput(): EditorBudgetInput {
    return { usage: this.usage, rotations: this.rotations, places: this.places, draft: this.draft, editing: this.rotation, preview: this.preview?.projected ?? null };
  }

  /** The one day total the figure, the meter and Save all read. */
  private budget(): EditorBudget {
    return editorBudget(this.budgetInput(), new Date());
  }

  /* ---------------------------------------------------------------- pieces */

  private renderTargets(): TemplateResult {
    const d = this.draft;
    const pick = (type: Rotation["target_type"], id: string, name: string, meta: string): TemplateResult => html`<af-list-item density="compact" radio ?selected=${d.target_type === type && d.target_id === id} @af-activate=${() => this.patch({ target_type: type, target_id: id })}>
      ${name}${meta ? html`<span slot="meta">${meta}</span>` : nothing}
    </af-list-item>`;
    return html`<fieldset>
      <legend>${t("sched.ed.target")}</legend>
      <div class="picks" role="radiogroup" aria-label=${t("sched.ed.target")}>
        ${this.places.length ? html`<div class="group">${t("sched.ed.places")} <span>${this.places.length}</span></div>` : nothing}
        ${this.places.map((p) =>
          pick(
            "place",
            p.id,
            p.name,
            [...new Set(p.placements.map((pl) => this.frames.find((f) => f.info.device_id === pl.device_id)?.info.name ?? pl.device_id))].join(", "),
          ),
        )}
        ${this.renderFrameTargets(pick)}
      </div>
      ${this.renderShared()}
    </fieldset>`;
  }

  /** One quiet line when another active schedule changes a frame of this one in the same hours. */
  private renderShared(): TemplateResult | typeof nothing {
    const shared = sharedWith(this.draft, this.rotations, this.places, this.rotation?.id ?? null);
    if (!shared.length) return nothing;
    const ids = [...new Set(shared.flatMap((s) => s.deviceIds))];
    const frames = joinNames(ids.map((id) => this.frames.find((f) => f.info.device_id === id)?.info.name ?? id));
    const names = joinNames(shared.map((s) => t("sched.ed.sharedName", { name: s.rotation.name || this.album(s.rotation.album_id)?.name || t("sched.row.noAlbum") })));
    return html`<div class="helper shared">${t("sched.ed.shared", { n: ids.length, frames, names })}</div>`;
  }

  /** The frames grouped by room; one "Rahmen" group when no frame is in a room. */
  private renderFrameTargets(pick: (type: Rotation["target_type"], id: string, name: string, meta: string) => TemplateResult): TemplateResult | typeof nothing {
    if (!this.frames.length) return nothing;
    const lang = currentLanguage();
    const house = houseOf(this.frames, this.home, lang);
    const row = (f: FrameEntry, scope?: "room"): TemplateResult => pick("frame", f.info.device_id, frameRef(f, this.frames, this.home, lang, scope), "");
    if (!house.hasRooms) return html`<div class="group">${t("sched.ed.frames")} <span>${this.frames.length}</span></div>${house.flat.map((f) => row(f))}`;
    return html`${house.sections.map((sec) =>
      sec.kind === "noroom"
        ? html`<div class="group room">${t("sched.ed.noRoom")}</div>${sec.frames.map((f) => row(f))}`
        : sec.rooms.map(
            (r) => html`<div class="group room">${r.area.name}${house.floorHeadings && sec.floor ? html`<span>${sec.floor.name}</span>` : nothing}</div>${r.frames.map((f) => row(f, "room"))}`,
          ),
    )}`;
  }

  private renderAlbumPicker(albumId: string, onPick: (id: string) => void, small = false): TemplateResult {
    const album = this.album(albumId);
    return html`<af-menu
      label=${t("sched.ed.album")}
      .items=${this.albums.map((a) => ({ id: a.id, label: `${a.name} (${a.image_ids.length})`, checked: a.id === albumId }))}
      @af-select=${(e: CustomEvent<{ id: string }>) => onPick(e.detail.id)}
    >
      <af-list-item slot="trigger" class="albumbtn ${small ? "small" : ""}" density=${small ? "compact" : "default"}>
        ${this.renderCover(album)}
        ${album ? album.name : t("sched.ed.albumNone")}
        ${album && !small ? html`<span slot="meta">${t("count.images", { n: album.image_ids.length })}</span>` : nothing}
        <af-icon slot="trailing" name="chevron-down"></af-icon>
      </af-list-item>
    </af-menu>`;
  }

  /** No album at all: one sentence in place of the menu, and the one step default of an album from every library image. */
  private renderNoAlbum(): TemplateResult {
    const total = this.deps.libraryTotal?.() ?? 0;
    return html`<p class="sentence">${t("sched.ed.albumNone.text")}</p>
      ${total > 0 && this.deps.albumFromAll
        ? html`<af-button icon="plus" ?loading=${this.creatingAlbum} @click=${() => void this.createAlbumFromAll()}>${t("sched.ed.albumFromAll", { n: formatNumber(total) })}</af-button>`
        : nothing}`;
  }

  private async createAlbumFromAll(): Promise<void> {
    if (this.creatingAlbum || !this.deps.albumFromAll) return;
    this.creatingAlbum = true;
    try {
      const album = await this.deps.albumFromAll();
      this.patch({ album_id: album.id });
    } catch {
      this.error = t("sched.ed.albumFromAllFailed");
    } finally {
      this.creatingAlbum = false;
    }
  }

  private renderCover(album: Album | undefined): TemplateResult {
    const img = album ? this.deps.cover(album) : undefined;
    return img ? html`<af-image class="cover" slot="leading" thumb=${img.thumb_url} avg-color=${img.avg_color} eager></af-image>` : html`<span class="cover" slot="leading"></span>`;
  }

  private renderInterval(): TemplateResult {
    const d = this.draft;
    const floor = this.floor();
    const shown = this.unit === "h" ? d.interval_minutes / 60 : d.interval_minutes;
    const tooLow = d.interval_minutes < floor;
    const helper = t("sched.ed.intervalMin", { min: floor, n: this.frameCount() });
    return html`<fieldset>
      <legend>${t("sched.ed.interval")}</legend>
      <div class="row2">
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
            // hours are whole hours: a typed "1,5 h" moves to minutes and reads 90 min
            const minutes = ok ? Math.round(n * (this.unit === "h" ? 60 : 1)) : 0;
            if (ok && this.unit === "h" && !Number.isInteger(n)) this.unit = "min";
            this.patch({ interval_minutes: minutes });
          }}
        ></af-field>
        <af-segmented
          class="unit"
          label=${t("sched.ed.unit")}
          .options=${[
            { id: "min", label: t("sched.unit.min") },
            { id: "h", label: t("sched.unit.h") },
          ]}
          .value=${this.unit}
          @af-change=${(e: CustomEvent<string>) => this.setUnit(e.detail === "min" ? "min" : "h")}
        ></af-segmented>
      </div>
      <div class="helper ${tooLow ? "err" : ""}">${helper} <af-help topic="help.schedules.minInterval"></af-help></div>
      ${this.renderOver()}
    </fieldset>`;
  }

  /** Hours show whole hours only: switching to hours rounds the interval to the nearest hour, at least one. */
  private setUnit(unit: "min" | "h"): void {
    this.unit = unit;
    const min = this.draft.interval_minutes;
    if (unit === "h" && min % 60 !== 0) this.patch({ interval_minutes: Math.max(1, Math.round(min / 60)) * 60 });
  }

  /** The interval is too frequent for what is left of the request share: the numbers and the interval that fits, under the field. */
  private renderOver(): TemplateResult | typeof nothing {
    const b = this.budget();
    if (!b.blocked) return nothing;
    const n = this.frameCount();
    const fix = fittingIntervalFor(this.budgetInput(), new Date(), this.floor());
    const args = {
      every: everyWords(this.draft.interval_minutes),
      frames: t("count.frames", { n }),
      needed: formatNumber(b.mine),
      free: formatNumber(Math.max(0, b.share - b.fills.used - b.fills.others)),
    };
    return html`<af-inline-error headline=${t("sched.ed.over.title")} message=${fix === null ? t("sched.ed.over.none", args) : t("sched.ed.over.text", { ...args, fit: intervalWords(fix) })} retry-label=""></af-inline-error>
      <div class="fix">${fix === null ? nothing : html`<af-button size="sm" @click=${() => this.applyInterval(fix)}>${this.fixText(fix).apply}</af-button>`}<af-help text topic="help.schedules.overBudget"></af-help></div>`;
  }

  private renderWindow(w: RotationWindow, i: number, clash: boolean): TemplateResult {
    const set = (change: Partial<RotationWindow>): void => {
      const windows = this.draft.windows.map((x, j) => (j === i ? { ...x, ...change } : x));
      this.patch({ windows });
    };
    const dayFmt = new Intl.DateTimeFormat(currentLanguage(), { weekday: "short" });
    // 2024-01-01 is a Monday.
    const longFmt = new Intl.DateTimeFormat(currentLanguage(), { weekday: "long" });
    const label = (d: number): string => dayFmt.format(new Date(2024, 0, 1 + d)).replace(".", "").slice(0, 2);
    // the window rule of `validationProblem`, said at the window instead of only on the disabled Save
    const times = Number.isNaN(parseClock(w.start)) || Number.isNaN(parseClock(w.end)) ? "sched.ed.noTime" : w.start === w.end ? "sched.ed.sameTimes" : "";
    return html`<div class="win" role="group" aria-label=${t("sched.ed.windowN", { n: i + 1 })}>
      <div class="win-head">
        <af-segmented
          class="days"
          multiple
          aria-describedby=${w.days.length === 0 ? `days-err-${i}` : nothing}
          label=${t("sched.ed.windowN", { n: i + 1 })}
          .options=${WEEK.map((d) => ({ id: String(d), label: label(d), ariaLabel: longFmt.format(new Date(2024, 0, 1 + d)) }))}
          .values=${w.days.map(String)}
          @af-change=${(e: CustomEvent<string[]>) => set({ days: e.detail.map(Number).sort() })}
        ></af-segmented>
        <af-icon-button icon="close" size="sm" label=${t("sched.ed.removeWindow")} @click=${() => this.patch({ windows: this.draft.windows.filter((_, j) => j !== i) })}></af-icon-button>
      </div>
      <div class="times">
        <af-field label=${t("sched.ed.from")} type="time" .value=${w.start} @af-input=${(e: CustomEvent<string>) => set({ start: e.detail })}></af-field>
        <af-field label=${t("sched.ed.to")} type="time" .value=${w.end} @af-input=${(e: CustomEvent<string>) => set({ end: e.detail })}></af-field>
      </div>
      ${this.renderAlbumPicker(w.album_id || this.draft.album_id, (id) => set({ album_id: id }), true)}
      ${w.days.length === 0 ? html`<div class="helper err" id="days-err-${i}">${t("sched.ed.noDays")}</div>` : nothing}
      ${times ? html`<div class="helper err">${t(times)}</div>` : nothing}
      ${clash ? html`<div class="helper err">${t("sched.ed.overlap")}</div>` : nothing}
    </div>`;
  }

  private renderWindows(): TemplateResult | typeof nothing {
    const d = this.draft;
    if (d.windows.length === 0) return nothing;
    const clash = overlappingWindows(d.windows);
    return html`<fieldset>
      <legend>${t("sched.ed.windows")}</legend>
      ${d.windows.map((w, i) => this.renderWindow(w, i, clash.has(i)))}
      <af-button variant="quiet" size="sm" icon="plus" @click=${() => this.addWindow()}>${t("sched.ed.addWindow")}</af-button>
    </fieldset>`;
  }

  private addWindow(): void {
    const w: RotationWindow = { days: [...WEEK], start: "07:00", end: "22:00", album_id: this.draft.album_id };
    this.patch({ windows: [...this.draft.windows, w] });
    void this.updateComplete.then(() => {
      const wins = this.renderRoot.querySelectorAll(".win");
      wins[wins.length - 1]?.scrollIntoView({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    });
  }

  private renderBattery(): TemplateResult | typeof nothing {
    const ids = targetFrameIds(this.draft, this.places, this.rotations);
    const mine = this.frames.filter((f) => ids.includes(f.info.device_id) && f.info.capabilities.battery !== "unsupported");
    const low = mine.filter((f) => f.status?.battery != null && f.status.battery < LOW_BATTERY);
    const warn = low.length ? html`<div class="helper warn">${low.map((f) => t("sched.ed.battery", { frame: f.info.name, percent: f.status!.battery!, min: 30 })).join(" ")} <af-help topic="help.battery.dwell"></af-help></div>` : nothing;
    const forecast = this.preview?.battery ?? {};
    const blocks = mine
      .filter((f) => (forecast[f.info.device_id] ?? []).length > 0)
      .map((f) => {
        const { rows, bounds } = batteryRows(forecast[f.info.device_id]!, this.draft.interval_minutes);
        const level = f.status?.battery;
        return html`<div class="bat-f">
          <h4>${f.info.name}${typeof level === "number" ? html`<span>${formatPercent(level)}</span>` : nothing}</h4>
          <ul class="wi">
            ${rows.map((r) => html`<li class=${r.picked ? "picked" : ""}><span>${r.label}${r.now ? html`<span class="now">${t("sched.ed.batteryNow")}</span>` : nothing}</span><span>${r.range}</span></li>`)}
          </ul>
          ${bounds ? html`<div class="helper">${t("sched.ed.batteryBounds")}</div>` : nothing}
        </div>`;
      });
    if (!blocks.length) return warn;
    return html`<fieldset class="battery">
      <legend>${t("sched.ed.batteryTitle")} <af-help topic="help.battery.dwell" about=${t("sched.ed.batteryTitle")}></af-help></legend>
      ${blocks}
      <div class="helper">${t("sched.ed.batteryNote")}</div>
      ${warn}
    </fieldset>`;
  }

  private renderBudget(): TemplateResult {
    const b = this.budget();
    const share = this.usage.share;
    const over = b.level === "over";
    // The figure above already shows the day total, so this line only names this schedule's own cost. A blocked draft says
    // why under the interval field, with the fix.
    const text = b.blocked
      ? nothing
      : html`<span class="mine"><i></i>${b.level === "tight" ? `${t("sched.budget.tight")} ` : ""}${t("sched.budget.this")}: <b>${t("sched.budget.calls", { n: formatNumber(b.mine) })}</b>.</span>`;
    // One day total: past the share the figure stops at the share and its line says when the share runs out.
    const figLabel = !over
      ? t("sched.budget.ofShare", { share: formatNumber(share) })
      : b.runOut
        ? t("sched.budget.ofShareRunOut", { share: formatNumber(share), time: formatClock(b.runOut) })
        : t("sched.budget.ofShareOver", { share: formatNumber(share) });
    const narrow = this.size.value === "narrow";
    // Collapsed on a phone, tight names the day total as the reason for the yellow ring, not this schedule's cost.
    // An over-budget schedule always shows its reason and the fix, even on a phone.
    const expanded = !narrow || this.budgetOpen || b.blocked;
    const meter = html`<af-budget-meter
      compact
      .used=${b.fills.used}
      .others=${b.fills.others}
      .mine=${b.fills.mine}
      .share=${share}
      .projected=${null}
      level=${b.level}
      ?stale=${this.previewing}
    ></af-budget-meter>`;
    const figure = html`<div class="bfig">
      <span class="total"><af-rolling-number .value=${Math.min(b.forecast, share)}></af-rolling-number><span>${figLabel}</span></span>
    </div>`;
    const collapsedLine = over
      ? b.runOut
        ? t("sched.budget.runOut", { time: formatClock(b.runOut) })
        : t("sched.budget.overLine")
      : b.level === "tight"
        ? t("sched.budget.tightLine", { n: formatNumber(b.forecast), share: formatNumber(share) })
        : t("sched.budget.calls", { n: formatNumber(b.mine) });
    return html`<div class="budget ${b.level} ${this.previewing ? "stale" : ""}" aria-live="polite">
      ${narrow
        ? html`<af-list-item class="bhead" density="compact" expandable .expanded=${expanded} ?disabled=${b.blocked} @af-expand=${(e: CustomEvent<{ expanded: boolean }>) => (this.budgetOpen = e.detail.expanded)}>
            ${meter}<span slot="trailing" class=${over && !expanded ? "over" : ""}>${collapsedLine}</span>
          </af-list-item>`
        : html`${figure}${meter}`}
      ${expanded ? html`${narrow ? figure : nothing}${b.blocked ? nothing : html`<p>${text}</p>`}<p class="explain">${t("sched.budget.explain")}</p>` : nothing}
    </div>`;
  }

  /** The fix as a button label: a whole day as one change a day (never "1440 Min."), whole hours in hours. */
  private fixText(min: number): { apply: string } {
    const w = intervalWording(min);
    if (w.unit === "day") return { apply: t("sched.budget.applyDaily") };
    if (w.unit === "hours") return { apply: t("sched.budget.applyHours", { h: w.value }) };
    return { apply: t("sched.budget.apply", { min }) };
  }

  private applyInterval(min: number): void {
    this.unit = min % 60 === 0 ? "h" : "min";
    this.patch({ interval_minutes: min });
  }

  private async save(): Promise<void> {
    const reason = this.blocked();
    if (reason || this.saving) return;
    this.saving = true;
    this.error = "";
    try {
      const { name, ...rest } = this.draft;
      // a new setting of one frame decides alone; an existing one keeps what it had
      const replaces = rest.target_type === "frame" ? (this.rotation ? rest.replaces_place : true) : false;
      const saved = await this.deps.save({ ...rest, replaces_place: replaces, ...(name?.trim() ? { name: name.trim() } : {}), ...(this.rotation ? { id: this.rotation.id } : {}) });
      emit<{ id: string; created: boolean }>(this, "af-saved", { id: saved.id, created: !this.rotation });
    } catch (e) {
      this.error = e instanceof Error && e.message ? t("sched.ed.saveFailedWhy", { reason: e.message }) : t("sched.ed.saveFailed");
      this.saving = false;
    }
  }

  /** Why Save is off, as text, or "" when it is on. */
  private blocked(): string {
    const problem = validationProblem(this.draft, this.floor());
    if (problem) return t(`sched.ed.block.${problem}`);
    if (this.budget().blocked) return t("sched.ed.block.budget");
    return "";
  }

  override render(): TemplateResult {
    const d = this.draft;
    const reason = this.blocked();
    const windowed = d.windows.length > 0;
    const heading = this.rotation ? this.rotation.name || this.album(this.rotation.album_id)?.name || t("sched.ed.edit") : t("sched.ed.new");
    return html`<af-sheet ?open=${this.open} detent="full" heading=${heading} @af-close=${() => emit(this, "af-close")}>
      <af-help slot="header-actions" topic="help.schedules.new" about=${t("sched.ed.new")}></af-help>
      <div class="form">
        <af-field
          label=${t("sched.ed.name")}
          placeholder=${this.album(d.album_id)?.name ?? ""}
          .value=${d.name ?? ""}
          @af-input=${(e: CustomEvent<string>) => (this.draft = { ...this.draft, name: e.detail })}
        ></af-field>
        ${this.renderTargets()}
        <div>
          <div class="label">${t("sched.ed.album")}</div>
          ${this.albums.length === 0
            ? this.renderNoAlbum()
            : this.renderAlbumPicker(d.album_id, (id) => this.patch({ album_id: id, windows: d.windows.map((w) => (w.album_id === d.album_id ? { ...w, album_id: id } : w)) }))}
        </div>
        <fieldset>
          <legend>${t("sched.ed.kind")} <af-help topic="help.schedules.windows" about=${t("sched.ed.kind")}></af-help></legend>
          <af-segmented
            label=${t("sched.ed.kind")}
            .options=${[
              { id: "interval", label: t("sched.ed.kindInterval") },
              { id: "windows", label: t("sched.ed.kindWindows") },
            ]}
            .value=${windowed ? "windows" : "interval"}
            @af-change=${(e: CustomEvent<string>) => (e.detail === "windows" ? (windowed ? undefined : this.addWindow()) : this.patch({ windows: [] }))}
          ></af-segmented>
        </fieldset>
        ${this.renderInterval()}
        <fieldset>
          <legend>${t("sched.ed.order")} <af-help topic="help.schedules.order" about=${t("sched.ed.order")}></af-help></legend>
          <af-segmented
            label=${t("sched.ed.order")}
            .options=${[
              { id: "shuffle", label: t("sched.ed.shuffle") },
              { id: "sequential", label: t("sched.ed.sequential") },
            ]}
            .value=${d.order}
            @af-change=${(e: CustomEvent<string>) => this.patch({ order: e.detail === "sequential" ? "sequential" : "shuffle" })}
          ></af-segmented>
          <div class="helper">${t(d.order === "shuffle" ? "sched.ed.shuffleHelper" : "sched.ed.sequentialHelper")}</div>
        </fieldset>
        ${this.renderWindows()} ${this.renderBattery()}
      </div>
      <div slot="footer" class="footer">
        ${this.renderBudget()}
        <div class="actions">
          ${this.error ? html`<p class="err" role="alert">${this.error} <af-help topic="help.schedules.saveFails"></af-help></p>` : nothing}
          <af-button @click=${() => emit(this, "af-close")}>${t("action.cancel")}</af-button>
          <af-button variant="primary" ?loading=${this.saving} loading-label=${t("action.saving")} disabled-reason=${reason} ?disabled=${reason !== ""} @click=${() => void this.save()}>${t("action.save")}</af-button>
        </div>
      </div>
    </af-sheet>`;
  }
}


declare global {
  interface HTMLElementTagNameMap {
    "af-schedule-editor": AfScheduleEditor;
  }
}
