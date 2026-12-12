import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../../define";
import type { FrameEntry, FrameSleep, NeverRuns, Place, Rotation, SleepEntityIds, SleepHold, SleepPlan, SleepTargetType, SleepWindow } from "../../api/contract";
import "../../components/af-button";
import "../../components/af-disclosure";
import "../../components/af-fields";
import "../../components/af-help";
import "../../components/af-icon";
import "../../components/af-icon-button";
import "../../components/af-list-item";
import "../../components/af-menu";
import "../../components/af-progress-line";
import "../../components/af-sheet";
import "../../components/af-thumb";
import { currentLanguage, t } from "../../i18n";
import { AfElement, baseStyles, emit } from "../../styles/base";
import { sleepEditorStyles } from "./sleep-editor-styles";
import { WEEK } from "./logic";
import {
  gapBefore,
  neverWarning,
  parseTime,
  planName,
  planSentence,
  plannedBetween,
  scopeText,
  type Names,
} from "./sleep-logic";
import "./strings";

/** What the sheets need from the store. */
export interface SleepEditorDeps {
  save(plan: Omit<SleepPlan, "id"> & { id?: string }): Promise<SleepPlan>;
  remove(planId: string): Promise<void>;
  preview(plan: Omit<SleepPlan, "id"> & { id?: string }): Promise<{ frames: FrameSleep[]; never_runs: NeverRuns[] }>;
}

interface WindowDraft {
  days: number[];
  start: string;
  end: string;
  rawStart: string;
  rawEnd: string;
}

interface Draft {
  name: string;
  windows: WindowDraft[];
  target: string;
  enabled: boolean;
}

const WORK = [0, 1, 2, 3, 4];
const WEEKEND = [5, 6];
/** Edits apply as you type: the store is written this long after the last change. */
const APPLY_MS = 300;

const win = (days: number[], start: string, end: string): WindowDraft => ({ days, start, end, rawStart: start, rawEnd: end });
const targetOf = (type: SleepTargetType, id: string | null): string => (type === "home" ? "home" : `${type}:${id}`);
const dayName = (d: number, style: "long" | "short"): string => new Intl.DateTimeFormat(currentLanguage(), { weekday: style }).format(new Date(2024, 0, 1 + d)).replace(".", "");

function draftOf(plan: Pick<SleepPlan, "name" | "windows" | "target_type" | "target_id" | "enabled">): Draft {
  return { name: plan.name ?? "", windows: plan.windows.map((w) => win([...w.days], w.start, w.end)), target: targetOf(plan.target_type, plan.target_id), enabled: plan.enabled };
}

const skippedBy = (frames: FrameSleep[]): number => frames.filter((f) => f.dead_rotation_ids.length === 0).reduce((n, f) => n + Math.max(0, f.planned_7d_without_sleep - f.planned_7d), 0);

/**
 * The edit sheet of one sleep plan (ruhezeiten v2 4.1). Name, per window a register of days, the times and "Ganzer
 * Tag", "Gilt für", then the result: the plan as a sentence and either its own share, the warning or the short gap.
 * An existing plan applies every edit as you type and "Fertig" only closes; a new plan is stored with "Fertig" and
 * "Abbrechen" drops it, so no half made row ever shows in the list.
 */
@customElement("af-sleep-editor")
export class AfSleepEditor extends AfElement {
  static override styles = sleepEditorStyles;

  @property({ type: Boolean }) open = false;
  /** The plan being edited, null for a new one. */
  @property({ attribute: false }) plan: SleepPlan | null = null;
  /** The starting values of a new plan ("Nachtruhe anlegen"). */
  @property({ attribute: false }) seed: Pick<SleepPlan, "name" | "windows" | "target_type" | "target_id" | "enabled"> | null = null;
  @property({ attribute: false }) frames: FrameEntry[] = [];
  @property({ attribute: false }) places: Place[] = [];
  @property({ attribute: false }) rotations: Rotation[] = [];
  /** Every plan in the store, the edited one as it is stored. */
  @property({ attribute: false }) plans: SleepPlan[] = [];
  @property({ attribute: false }) names!: Names;
  @property({ attribute: false }) deps!: SleepEditorDeps;

  @state() private draft: Draft = { name: "", windows: [], target: "home", enabled: true };
  @state() private share: number | null = null;
  @state() private previewFrames: FrameSleep[] | null = null;
  @state() private error = "";
  private opened = false;
  private timer = 0;
  private pending = false;

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("open") && this.open && !this.opened) {
      this.draft = draftOf(this.plan ?? this.seed ?? { name: null, windows: [win([...WEEK], "22:00", "07:00")], target_type: "home", target_id: null, enabled: true });
      this.share = null;
      this.previewFrames = null;
      this.error = "";
      this.queuePreview();
    }
    if (changed.has("open")) this.opened = this.open;
  }

  /* ------------------------------------------------------------ the draft as a plan */

  private valid(d: Draft = this.draft): boolean {
    return d.windows.length > 0 && d.windows.every((w) => w.days.length > 0 && parseTime(w.rawStart) !== null && parseTime(w.rawEnd) !== null);
  }

  private toPlan(d: Draft = this.draft, enabled = d.enabled): Omit<SleepPlan, "id"> & { id?: string } {
    const [type, id] = d.target.split(":");
    return {
      ...(this.plan ? { id: this.plan.id } : {}),
      name: d.name.trim() || null,
      origin_rotation_id: this.plan?.origin_rotation_id ?? null,
      target_type: (type ?? "home") as SleepTargetType,
      target_id: type === "home" ? null : (id ?? null),
      windows: d.windows.map<SleepWindow>((w) => ({ days: [...w.days].sort((a, b) => a - b), start: parseTime(w.rawStart) ?? w.start, end: parseTime(w.rawEnd) ?? w.end })),
      enabled,
    };
  }

  /** A plan with an id the preview and the sentences can use before it is stored. */
  private asPlan(d: Draft = this.draft): SleepPlan {
    return { id: this.plan?.id ?? "draft", ...this.toPlan(d) } as SleepPlan;
  }

  private patch(change: Partial<Draft>): void {
    this.draft = { ...this.draft, ...change };
    this.queuePreview();
    if (this.plan) this.queueSave();
  }

  private setWindow(i: number, change: Partial<WindowDraft>): void {
    this.patch({ windows: this.draft.windows.map((w, j) => (j === i ? { ...w, ...change } : w)) });
  }

  private queueSave(): void {
    this.pending = true;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush(), APPLY_MS);
  }

  /** Writes the pending edit of an existing plan to the store; a draft that does not parse is left for the next edit. */
  private async flush(): Promise<void> {
    window.clearTimeout(this.timer);
    if (!this.pending || !this.plan || !this.valid()) return;
    this.pending = false;
    try {
      await this.deps.save(this.toPlan());
      this.error = "";
    } catch {
      this.error = t("sched.sleep.saveFailed");
    }
  }

  private previewTimer = 0;
  private queuePreview(): void {
    window.clearTimeout(this.previewTimer);
    this.previewTimer = window.setTimeout(() => void this.runPreview(), APPLY_MS);
  }

  /** The figures as if the plan were stored: its own share is the difference with the plan switched off. */
  private async runPreview(): Promise<void> {
    if (!this.open || !this.valid()) return;
    try {
      const [on, off] = await Promise.all([this.deps.preview(this.toPlan(this.draft, true)), this.deps.preview(this.toPlan(this.draft, false))]);
      this.previewFrames = on.frames;
      this.share = Math.max(0, skippedBy(on.frames) - skippedBy(off.frames));
    } catch {
      this.share = null;
    }
  }

  /* ------------------------------------------------------------ actions */

  private async done(): Promise<void> {
    if (this.plan) {
      await this.flush();
      emit(this, "af-close");
      return;
    }
    if (!this.valid()) return;
    try {
      const saved = await this.deps.save(this.toPlan());
      emit(this, "af-saved", { id: saved.id });
      emit(this, "af-close");
    } catch {
      this.error = t("sched.sleep.saveFailed");
    }
  }

  private async deletePlan(): Promise<void> {
    if (!this.plan) return;
    // the store drops the plan before remove() resolves, and with it this.plan: keep the id
    const id = this.plan.id;
    try {
      await this.deps.remove(id);
      emit(this, "af-deleted", { id });
      emit(this, "af-close");
    } catch {
      this.error = t("sched.sleep.deleteFailed");
    }
  }

  private setDays(i: number, days: number[]): void {
    this.setWindow(i, { days });
  }

  private toggleDay(i: number, d: number): void {
    const days = this.draft.windows[i]!.days;
    this.setDays(i, days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort((a, b) => a - b));
  }

  private setWhole(i: number, whole: boolean): void {
    this.setWindow(i, whole ? { start: "00:00", end: "00:00", rawStart: "00:00", rawEnd: "00:00" } : { start: "22:00", end: "07:00", rawStart: "22:00", rawEnd: "07:00" });
  }

  private normalise(i: number): void {
    const w = this.draft.windows[i]!;
    this.setWindow(i, { rawStart: parseTime(w.rawStart) ?? w.rawStart, rawEnd: parseTime(w.rawEnd) ?? w.rawEnd });
  }

  /* ------------------------------------------------------------ pieces */

  private renderWindow(w: WindowDraft, i: number): TemplateResult {
    const whole = w.start === w.end && parseTime(w.rawStart) === parseTime(w.rawEnd) && parseTime(w.rawStart) !== null;
    const badStart = parseTime(w.rawStart) === null;
    const badEnd = parseTime(w.rawEnd) === null;
    const crossing = !whole && !badStart && !badEnd && (parseTime(w.rawStart) ?? "") > (parseTime(w.rawEnd) ?? "");
    return html`<div class="win" role="group" aria-label=${t("sched.sleep.windowN", { n: i + 1 })}>
      ${this.draft.windows.length > 1
        ? html`<div class="win-head">${t("sched.sleep.windowN", { n: i + 1 })}
            <af-button variant="quiet" size="sm" @click=${() => this.patch({ windows: this.draft.windows.filter((_, j) => j !== i) })}>${t("sched.sleep.removeWindow")}</af-button>
          </div>`
        : nothing}
      <div>
        <div class="label">${t("sched.sleep.edDays")}</div>
        <div class="days" role="group" aria-label=${t("sched.sleep.edDays")}>
          ${WEEK.map(
            (d) => html`<af-thumb class="day" bare pressed ?selected=${w.days.includes(d)} label=${dayName(d, "long")} @click=${() => this.toggleDay(i, d)}><span slot="media">${dayName(d, "short").slice(0, 2)}</span></af-thumb>`,
          )}
        </div>
      </div>
      <div class="quick">
        <af-button variant="quiet" size="sm" @click=${() => this.setDays(i, [...WEEK])}>${t("sched.sleep.edEvery")}</af-button>
        <af-button variant="quiet" size="sm" @click=${() => this.setDays(i, WORK)}>${t("sched.sleep.edWork")}</af-button>
        <af-button variant="quiet" size="sm" @click=${() => this.setDays(i, WEEKEND)}>${t("sched.sleep.edWeekend")}</af-button>
      </div>
      <div class="times" @focusout=${() => this.normalise(i)}>
        <af-field label=${t("sched.sleep.edFrom")} placeholder="22:00" ?disabled=${whole} ?error=${badStart} .value=${w.rawStart} @af-input=${(e: CustomEvent<string>) => this.setWindow(i, { rawStart: e.detail })}></af-field>
        <af-field label=${t("sched.sleep.edTo")} placeholder="7:00" ?disabled=${whole} ?error=${badEnd} .value=${w.rawEnd} @af-input=${(e: CustomEvent<string>) => this.setWindow(i, { rawEnd: e.detail })}></af-field>
      </div>
      <af-switch .checked=${whole} @af-change=${(e: CustomEvent<boolean>) => this.setWhole(i, e.detail)}>${t("sched.sleep.edAllDay")}</af-switch>
      <p class="help ${badStart || badEnd ? "err" : ""}">${badStart || badEnd ? t("sched.sleep.invalidTime") : crossing ? t("sched.sleep.edCross") : t("sched.sleep.edTimeHelp")}${crossing && !(badStart || badEnd) ? html` <af-help topic="help.sleep.midnight"></af-help>` : nothing}</p>
    </div>`;
  }

  private renderScope(): TemplateResult {
    const items = [
      { id: "home", label: t("sched.sleep.scopeHome") },
      ...this.places.map((p) => ({ id: `place:${p.id}`, label: scopeText({ target_type: "place", target_id: p.id }, this.names, this.places) })),
      ...this.frames.map((f) => ({ id: `frame:${f.info.device_id}`, label: f.info.name })),
    ].map((i) => ({ ...i, checked: i.id === this.draft.target }));
    return html`<div>
      <div class="label">${t("sched.sleep.edScope")}</div>
      <af-menu label=${t("sched.sleep.edScope")} .items=${items} @af-select=${(e: CustomEvent<{ id: string }>) => this.patch({ target: e.detail.id })}>
        <af-list-item slot="trigger" class="scope">
          ${items.find((i) => i.checked)?.label ?? ""}
          <af-icon slot="trailing" name="chevron-down"></af-icon>
        </af-list-item>
      </af-menu>
    </div>`;
  }

  private renderResult(): TemplateResult | typeof nothing {
    if (!this.valid()) return nothing;
    const plan = this.asPlan();
    const all = this.plan ? this.plans.map((p) => (p.id === plan.id ? plan : p)) : [...this.plans, plan];
    const frameIds = this.frames.map((f) => f.info.device_id);
    const hypothetical = { plans: all, holds: [] as SleepHold[], frames: this.previewFrames ?? [] };
    const warn = neverWarning(hypothetical, this.rotations, this.places);
    const mine = warn?.planId === plan.id ? warn : null;
    const rotation = mine ? this.rotations.find((r) => r.id === mine.rotationId) : undefined;
    const gaps = plan.windows.flatMap((_, i) => {
      const gap = gapBefore(plan, i, all, this.rotations, this.places, frameIds);
      return gap ? [{ i, gap }] : [];
    });
    return html`<div class="result">
      <p class="sentence">${planSentence(plan, this.names)}</p>
      ${mine
        ? html`<div class="warn" role="alert"><af-icon name="alert" size="16"></af-icon><span>${t("sched.sleep.edNever", { name: rotation?.name || this.names.rotation(mine.rotationId) })}</span></div>
            <p>${t("sched.sleep.edNeverHelp")}</p>
            ${mine.fix
              ? html`<af-button variant="quiet" size="sm" @click=${() => this.setWindow(mine.fix!.windowIndex, { end: mine.fix!.end, rawEnd: mine.fix!.end })}>${t("sched.sleep.edNeverFix", { time: mine.fix.end.replace(/^0/, "") })}</af-button>`
              : nothing}`
        : this.share === null
          ? nothing
          : html`<p>${this.share === 0 ? t("sched.sleep.edMarginalNone") : t("sched.sleep.edMarginal", { n: this.share })}</p>`}
      ${gaps.map(
        ({ i, gap }) => html`<p>${t("sched.sleep.gapMany", { from: this.clock(gap.from), to: this.clock(gap.to), frames: this.joined(gap.deviceIds) })} ${t("sched.sleep.gapCost", { n: gap.cost })}</p>
          <af-button variant="quiet" size="sm" @click=${() => this.setWindow(i, { start: this.clock24(gap.from), rawStart: this.clock24(gap.from) })}>${t("sched.sleep.gapFix", { time: this.clock(gap.from) })}</af-button>`,
      )}
    </div>`;
  }

  private clock24(minutes: number): string {
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  }

  private clock(minutes: number): string {
    return this.clock24(minutes).replace(/^0/, "");
  }

  private joined(ids: string[]): string {
    return new Intl.ListFormat(currentLanguage(), { style: "long", type: "conjunction" }).format(ids.map((id) => this.names.frame(id)));
  }

  override render(): TemplateResult {
    const d = this.draft;
    const heading = this.plan ? t("sched.sleep.editTitle") : t("sched.sleep.newTitle");
    return html`<af-sheet ?open=${this.open} heading=${heading} @af-close=${() => void this.flush().then(() => emit(this, "af-close"))}>
      <af-help slot="header-actions" topic="help.sleep.new" about=${t("sched.sleep.newTitle")}></af-help>
      <div class="form">
        <af-field label=${t("sched.sleep.edName")} helper=${t("sched.sleep.edNameHint")} placeholder=${planName(this.asPlan(), this.names, this.places)} .value=${d.name} @af-input=${(e: CustomEvent<string>) => this.patch({ name: e.detail })}></af-field>
        ${d.windows.map((w, i) => this.renderWindow(w, i))}
        <af-button variant="quiet" size="sm" icon="plus" @click=${() => this.patch({ windows: [...d.windows, win([...WEEK], "12:00", "14:00")] })}>${t("sched.sleep.addWindow")}</af-button>
        ${this.renderScope()} ${this.renderResult()}
        ${this.plan ? html`<af-button class="delete" variant="quiet" icon="trash" @click=${() => void this.deletePlan()}>${t("sched.sleep.del")}</af-button>` : nothing}
        ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : nothing}
      </div>
      <div slot="footer">
        ${this.plan ? nothing : html`<af-button @click=${() => emit(this, "af-close")}>${t("action.cancel")}</af-button>`}
        <af-button variant=${this.plan ? "secondary" : "primary"} ?disabled=${!this.valid()} @click=${() => void this.done()}>${t("sched.sleep.done")}</af-button>
      </div>
    </af-sheet>`;
  }
}

/* ======================================================================== away */

const iso = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayMs = 86_400_000;

/**
 * The away sheet (ruhezeiten v2 4.2): a return date from tomorrow to one year, what the chosen day skips, one
 * primary button. shortcut: the date field is the native date input (its text follows the browser locale), the day
 * in the page language stands under it as its helper, upgrade when a field component draws its own date.
 */
@customElement("af-sleep-away")
export class AfSleepAway extends AfElement {
  static override styles = [
    baseStyles,
    css`
      .form {
        display: flex;
        flex-direction: column;
        gap: var(--af-space-4);
      }
      .help {
        margin: 0;
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      .result {
        margin: 0;
        padding-top: var(--af-space-4);
        border-top: var(--af-border);
        font: var(--af-type-ui-strong);
      }
      .skips-head {
        margin: 0;
        font: var(--af-type-ui-strong);
      }
      .skips {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .skips li {
        display: flex;
        justify-content: space-between;
        gap: var(--af-space-2);
        padding: var(--af-space-3) 0;
        border-bottom: var(--af-border);
        font: var(--af-type-ui);
      }
      .skips .n {
        color: var(--af-text-2);
      }
      .error {
        margin: 0;
        font: var(--af-type-meta);
        color: var(--af-accent-text);
      }
    `,
  ];

  @property({ type: Boolean }) open = false;
  @property({ attribute: false }) names!: Names;
  @property({ attribute: false }) frames: FrameEntry[] = [];
  @property({ attribute: false }) places: Place[] = [];
  @property({ attribute: false }) rotations: Rotation[] = [];
  @property({ attribute: false }) now = new Date();
  @property({ attribute: false }) save!: (until: string) => Promise<void>;
  @state() private back = "";
  @state() private busy = false;
  @state() private error = "";
  private opened = false;

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("open") && this.open && !this.opened) {
      this.back = iso(new Date(this.now.getTime() + 7 * dayMs));
      this.error = "";
    }
    if (changed.has("open")) this.opened = this.open;
  }

  /** Midnight of the chosen day in local time, as the moment the frames wake. */
  private until(): Date | null {
    const [y, m, d] = this.back.split("-").map(Number);
    return y && m && d ? new Date(y, m - 1, d) : null;
  }

  private skipped(until: Date): number {
    return this.frames.reduce((n, f) => n + plannedBetween(f.info.device_id, this.rotations, this.places, this.now, until), 0);
  }

  private async turnOn(): Promise<void> {
    const until = this.until();
    if (!until) return;
    this.busy = true;
    this.error = "";
    try {
      await this.save(until.toISOString());
      emit(this, "af-close");
    } catch {
      this.error = t("sched.sleep.awayFailed");
    } finally {
      this.busy = false;
    }
  }

  override render(): TemplateResult {
    const until = this.until();
    const tomorrow = new Date(this.now.getFullYear(), this.now.getMonth(), this.now.getDate() + 1);
    const last = new Date(this.now.getFullYear() + 1, this.now.getMonth(), this.now.getDate());
    const long = until ? new Intl.DateTimeFormat(currentLanguage(), { weekday: "long", day: "numeric", month: "long", ...(until.getFullYear() !== this.now.getFullYear() ? { year: "numeric" } : {}) }).format(until) : "";
    const short = until ? new Intl.DateTimeFormat(currentLanguage(), { day: "numeric", month: "long" }).format(until) : "";
    const ok = until !== null && until >= tomorrow && until <= last;
    return html`<af-sheet ?open=${this.open} heading=${t("sched.sleep.away")} @af-close=${() => emit(this, "af-close")}>
      <af-help slot="header-actions" topic="help.sleep.away" about=${t("sched.sleep.away")}></af-help>
      <div class="form">
        <af-field label=${t("sched.sleep.awayBack")} type="date" helper=${long} .value=${this.back} ?error=${!ok} @af-input=${(e: CustomEvent<string>) => (this.back = e.detail)}></af-field>
        <p class="help">${t("sched.sleep.awayHelp")}</p>
        ${ok ? html`<p class="result">${t("sched.sleep.totalAway", { date: short, n: this.skipped(until) })}</p>` : nothing}
        ${ok
          ? html`<h3 class="skips-head">${t("sched.sleep.awayPerFrame")}</h3>
              <ul class="skips">
                ${this.frames.map((f) => html`<li><span>${this.names.frame(f.info.device_id)}</span><span class="n">${t("sched.sleep.awayFrameN", { n: plannedBetween(f.info.device_id, this.rotations, this.places, this.now, until) })}</span></li>`)}
              </ul>`
          : nothing}
        ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : nothing}
      </div>
      <div slot="footer">
        <af-button variant="quiet" @click=${() => emit(this, "af-close")}>${t("action.cancel")}</af-button>
        <af-button variant="primary" ?disabled=${!ok} ?loading=${this.busy} @click=${() => void this.turnOn()}>${t("sched.sleep.awayOn")}</af-button>
      </div>
    </af-sheet>`;
  }
}

/* ======================================================================== automation */

const YAML = `triggers:
  - trigger: state
    entity_id: zone.home
    to: "0"
    for: "00:30:00"
    id: leer
  - trigger: state
    entity_id: zone.home
    from: "0"
    not_to: ["unknown", "unavailable"]
    id: da
actions:
  - action: "{{ 'switch.turn_on' if trigger.id == 'leer' else 'switch.turn_off' }}"
    target:
      entity_id: {home}`;

interface IdRow {
  id: string;
  meta: string;
}

/**
 * The automation sheet (ruhezeiten v2 4.3): the switches and the sensor Home Assistant gets, the two services and
 * one example. The entity ids come from Home Assistant's registry, never from a name. Ids break only after the
 * domain's dot.
 */
@customElement("af-sleep-automation")
export class AfSleepAutomation extends AfElement {
  static override styles = [
    baseStyles,
    css`
      .form {
        display: flex;
        flex-direction: column;
        gap: var(--af-space-5);
      }
      h3 {
        margin: 0 0 var(--af-space-2);
        font: var(--af-type-ui-strong);
      }
      p {
        margin: 0;
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      li {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--af-space-2);
        padding: var(--af-space-2) 0;
        border-bottom: var(--af-border);
      }
      code {
        font: var(--af-type-code);
        color: var(--af-text);
        overflow-wrap: normal;
      }
      .id {
        min-width: 0;
      }
      .example {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--af-space-2);
      }
      pre {
        margin: 0;
        padding: var(--af-space-3) 0;
        border-top: var(--af-border);
        border-bottom: var(--af-border);
        font: var(--af-type-code);
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
    `,
  ];

  @property({ type: Boolean }) open = false;
  @property({ attribute: false }) frames: FrameEntry[] = [];
  @property({ attribute: false }) plans: SleepPlan[] = [];
  @property({ attribute: false }) copy!: (text: string) => void;
  /** Reads the entity ids Home Assistant registered (they follow the server's language, not the panel's). */
  @property({ attribute: false }) load!: () => Promise<SleepEntityIds>;
  @state() private ids: SleepEntityIds | null = null;
  @state() private idsFailed = false;

  private asked = 0;

  /** Ask the registry once per opening: a plan made a moment ago has its switch by then. */
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (!changed.has("open") || !this.open) return;
    this.ids = null;
    this.idsFailed = false;
    void this.fetchIds(++this.asked);
  }

  private async fetchIds(ask: number): Promise<void> {
    try {
      const ids = await this.load();
      if (ask === this.asked) this.ids = ids;
    } catch {
      if (ask === this.asked) this.idsFailed = true;
    }
  }

  private rows(ids: SleepEntityIds): IdRow[] {
    const first = this.frames[0]?.info.device_id;
    const frame = first ? ids.frames[first] : undefined;
    const rows: (IdRow | null)[] = [
      ids.home ? { id: ids.home, meta: t("sched.sleep.autoHome") } : null,
      ...this.plans.map((p) => (ids.plans[p.id] ? { id: ids.plans[p.id]!, meta: t("sched.sleep.autoPlan", { name: p.name ?? p.id }) } : null)),
      frame?.sleep ? { id: frame.sleep, meta: t("sched.sleep.autoFrame") } : null,
      frame?.asleep ? { id: frame.asleep, meta: t("sched.sleep.autoSensor") } : null,
    ];
    return rows.filter((r): r is IdRow => r !== null);
  }

  private renderRows(rows: IdRow[]): TemplateResult {
    return html`<ul>
      ${rows.map(
        (r) => html`<li>
          <div class="id">
            <code>${r.id.split(".")[0]}.<wbr />${r.id.split(".")[1]}</code>
            <p>${r.meta}</p>
          </div>
          <af-icon-button icon="copy" size="sm" label=${t("sched.sleep.copyId", { id: r.id })} @click=${() => this.copy(r.id)}></af-icon-button>
        </li>`,
      )}
    </ul>`;
  }

  override render(): TemplateResult {
    const entities = this.ids ? this.rows(this.ids) : [];
    const home = this.ids?.home ?? null;
    const services: IdRow[] = [
      { id: "artframe_studio.sleep", meta: t("sched.sleep.autoSleep") },
      { id: "artframe_studio.wake", meta: t("sched.sleep.autoWake") },
    ];
    return html`<af-sheet ?open=${this.open} heading=${t("sched.sleep.autoTitle")} @af-close=${() => emit(this, "af-close")}>
      <af-help slot="header-actions" topic="help.automation.sleep" about=${t("sched.sleep.autoTitle")}></af-help>
      <div class="form">
        <p>${t("sched.sleep.autoIntro")}</p>
        <section>
          <h3>${t("sched.sleep.entities")}</h3>
          ${entities.length
            ? this.renderRows(entities)
            : this.ids || this.idsFailed
              ? html`<p>${t("sched.sleep.idsMissing")}</p>`
              : html`<af-progress-line text=${t("sched.sleep.idsLoading")}></af-progress-line>`}
        </section>
        <section>
          <h3>${t("sched.sleep.services")}</h3>
          ${this.renderRows(services)}
        </section>
        ${home
          ? html`<section class="example">
              <h3>${t("sched.sleep.autoExample")}</h3>
              <af-button @click=${() => this.copy(YAML.replace("{home}", home))}>${t("sched.sleep.copyExample")}</af-button>
              <af-disclosure variant="inline" heading=${t("sched.sleep.yamlShow")}><pre>${YAML.replace("{home}", home)}</pre></af-disclosure>
            </section>`
          : nothing}
      </div>
    </af-sheet>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-sleep-editor": AfSleepEditor;
    "af-sleep-away": AfSleepAway;
    "af-sleep-automation": AfSleepAutomation;
  }
}
