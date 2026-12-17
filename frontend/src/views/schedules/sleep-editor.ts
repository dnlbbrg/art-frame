import { html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../../define";
import type { FrameEntry, FrameSleep, NeverRuns, Place, Rotation, SleepHold, SleepPlan, SleepTargetType, SleepWindow } from "../../api/contract";
import "../../components/af-button";
import "../../components/af-fields";
import "../../components/af-help";
import "../../components/af-icon";
import "../../components/af-list-item";
import "../../components/af-menu";
import "../../components/af-sheet";
import "../../components/af-weekdays";
import { dateLocale, listFormat, t } from "../../i18n";
import { AfElement, emit } from "../../styles/base";
import { sleepEditorStyles } from "./sleep-editor-styles";
import { WEEK } from "./logic";
import { clockOf, gapBefore, neverWarning, parseTime, planName, planSentence, scopeText, type Names } from "./sleep-logic";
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
  @state() private busy = false;
  private opened = false;
  private timer = 0;
  private pending = false;
  /** The plan the draft was begun from (null: a new one): the writes of the draft go to its id, whatever the page shows now. */
  private base: SleepPlan | null = null;
  /** Counts the drafts begun: a write of an earlier draft that resolves late must not touch the current one. */
  private drafts = 0;
  private deleting = false;
  /** Everything the draft holds that the store lacks has failed once to close the sheet: the next close just closes. */
  private closeFailed = false;
  private inflight: Promise<boolean> = Promise.resolve(true);

  protected override willUpdate(changed: PropertyValues<this>): void {
    const fresh = changed.has("open") && this.open && !this.opened;
    // another row (or a new plan) chosen while the sheet is open; the store dropping the plan under a delete is no switch
    const switched = this.open && !fresh && changed.has("plan") && !(this.deleting && !this.plan) && (this.plan?.id ?? null) !== (this.base?.id ?? null);
    if (switched && this.pending && this.base && this.valid()) {
      void this.send(this.base, this.draft).then((ok) => ok || (this.error = t("sched.sleep.saveFailed")));
    }
    if (fresh || switched) this.begin();
    if (changed.has("open")) this.opened = this.open;
  }

  private begin(): void {
    window.clearTimeout(this.timer);
    this.drafts += 1;
    this.base = this.plan;
    this.draft = draftOf(this.plan ?? this.seed ?? { name: null, windows: [win([...WEEK], "22:00", "07:00")], target_type: "home", target_id: null, enabled: true });
    this.pending = false;
    this.busy = false;
    this.deleting = false;
    this.closeFailed = false;
    this.share = null;
    this.previewFrames = null;
    this.error = "";
    this.queuePreview();
  }

  /* ------------------------------------------------------------ the draft as a plan */

  private valid(d: Draft = this.draft): boolean {
    return d.windows.length > 0 && d.windows.every((w) => w.days.length > 0 && parseTime(w.rawStart) !== null && parseTime(w.rawEnd) !== null);
  }

  private toPlan(d: Draft = this.draft, enabled = d.enabled, base = this.base): Omit<SleepPlan, "id"> & { id?: string } {
    const [type, id] = d.target.split(":");
    return {
      ...(base ? { id: base.id } : {}),
      name: d.name.trim() || null,
      origin_rotation_id: base?.origin_rotation_id ?? null,
      target_type: (type ?? "home") as SleepTargetType,
      target_id: type === "home" ? null : (id ?? null),
      windows: d.windows.map<SleepWindow>((w) => ({ days: [...w.days].sort((a, b) => a - b), start: parseTime(w.rawStart) ?? w.start, end: parseTime(w.rawEnd) ?? w.end })),
      enabled,
    };
  }

  /** A plan with an id the preview and the sentences can use before it is stored. */
  private asPlan(d: Draft = this.draft): SleepPlan {
    return { id: this.base?.id ?? "draft", ...this.toPlan(d) } as SleepPlan;
  }

  private patch(change: Partial<Draft>): void {
    this.draft = { ...this.draft, ...change };
    this.queuePreview();
    if (this.base && !this.deleting) this.queueSave();
  }

  private setWindow(i: number, change: Partial<WindowDraft>): void {
    this.patch({ windows: this.draft.windows.map((w, j) => (j === i ? { ...w, ...change } : w)) });
  }

  private queueSave(): void {
    this.pending = true;
    this.closeFailed = false;
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.flush(), APPLY_MS);
  }

  private async send(base: SleepPlan, draft: Draft): Promise<boolean> {
    try {
      await this.deps.save(this.toPlan(draft, draft.enabled, base));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Writes the pending edit of an existing plan to the store, after a write already on its way. Resolves true when
   * nothing is left unstored: a draft that does not parse counts as nothing to store (it waits for the next edit),
   * a failed write stays pending and says so.
   */
  private async flush(): Promise<boolean> {
    window.clearTimeout(this.timer);
    // two calls can wait for the same write: the first then starts the next one, which the second must wait for too
    for (let seen: Promise<boolean> | null = null; seen !== this.inflight;) {
      seen = this.inflight;
      await seen;
    }
    const { base, draft } = this;
    if (!base || !this.valid()) return true;
    // a failed write of this draft has put pending back; what an earlier draft's write did is not this draft's to report
    if (!this.pending) return true;
    this.pending = false;
    const drafts = this.drafts;
    const run = this.send(base, draft).then((ok) => {
      if (drafts === this.drafts) {
        this.error = ok ? "" : t("sched.sleep.saveFailed");
        if (!ok) this.pending = true;
      }
      return ok;
    });
    this.inflight = run;
    return run;
  }

  private previewTimer = 0;
  private queuePreview(): void {
    window.clearTimeout(this.previewTimer);
    this.previewTimer = window.setTimeout(() => void this.runPreview(), APPLY_MS);
  }

  /** The figures as if the plan were stored: its own share is the difference with the plan switched off. */
  private async runPreview(): Promise<void> {
    if (!this.open || !this.valid()) return;
    const drafts = this.drafts;
    try {
      const [on, off] = await Promise.all([this.deps.preview(this.toPlan(this.draft, true)), this.deps.preview(this.toPlan(this.draft, false))]);
      if (drafts !== this.drafts) return;
      this.previewFrames = on.frames;
      this.share = Math.max(0, skippedBy(on.frames) - skippedBy(off.frames));
    } catch {
      this.share = null;
    }
  }

  /* ------------------------------------------------------------ actions */

  /** "Fertig": stores what is left and closes; a failed write keeps the sheet open with the reason, and Fertig tries again. */
  private async done(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const drafts = this.drafts;
    try {
      let stored = true;
      if (this.base) stored = await this.flush();
      else if (this.valid()) {
        const saved = await this.deps.save(this.toPlan());
        if (drafts === this.drafts) emit(this, "af-saved", { id: saved.id });
      } else return;
      if (drafts !== this.drafts) return;
      this.closeFailed = !stored;
      if (stored) emit(this, "af-close");
    } catch {
      if (drafts === this.drafts) this.error = t("sched.sleep.saveFailed");
    } finally {
      if (drafts === this.drafts) this.busy = false;
    }
  }

  /** The sheet's own close (cross, Escape, backdrop): the same as Fertig, but a second try after a failure just closes. */
  private async close(): Promise<void> {
    if (this.closeFailed || (await this.flush())) emit(this, "af-close");
    else this.closeFailed = true;
  }

  private async deletePlan(): Promise<void> {
    if (!this.base || this.deleting) return;
    // the store drops the plan before remove() resolves, and with it this.plan: keep the id, and drop the pending edit,
    // which would store the plan again
    const id = this.base.id;
    this.deleting = true;
    window.clearTimeout(this.timer);
    this.pending = false;
    try {
      await this.inflight;
      await this.deps.remove(id);
      emit(this, "af-deleted", { id });
      emit(this, "af-close");
    } catch {
      this.deleting = false;
      this.error = t("sched.sleep.deleteFailed");
    }
  }

  private setDays(i: number, days: number[]): void {
    this.setWindow(i, { days });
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
      ${
        this.draft.windows.length > 1
          ? html`<div class="win-head">
              ${t("sched.sleep.windowN", { n: i + 1 })}
              <af-button variant="quiet" size="sm" @click=${() => this.patch({ windows: this.draft.windows.filter((_, j) => j !== i) })}>${t("sched.sleep.removeWindow")}</af-button>
            </div>`
          : nothing
      }
      <div>
        <div class="label">${t("sched.sleep.edDays")}</div>
        <af-weekdays label=${t("sched.sleep.edDays")} .days=${w.days} @af-change=${(e: CustomEvent<number[]>) => this.setDays(i, e.detail)}></af-weekdays>
      </div>
      <div class="quick">
        <af-button variant="quiet" size="sm" @click=${() => this.setDays(i, [...WEEK])}>${t("sched.sleep.edEvery")}</af-button>
        <af-button variant="quiet" size="sm" @click=${() => this.setDays(i, WORK)}>${t("sched.sleep.edWork")}</af-button>
        <af-button variant="quiet" size="sm" @click=${() => this.setDays(i, WEEKEND)}>${t("sched.sleep.edWeekend")}</af-button>
      </div>
      <div class="times" @focusout=${() => this.normalise(i)}>
        <af-field
          label=${t("sched.sleep.edFrom")}
          placeholder="22:00"
          ?disabled=${whole}
          ?error=${badStart}
          .value=${w.rawStart}
          @af-input=${(e: CustomEvent<string>) => this.setWindow(i, { rawStart: e.detail })}
        ></af-field>
        <af-field
          label=${t("sched.sleep.edTo")}
          placeholder="7:00"
          ?disabled=${whole}
          ?error=${badEnd}
          .value=${w.rawEnd}
          @af-input=${(e: CustomEvent<string>) => this.setWindow(i, { rawEnd: e.detail })}
        ></af-field>
      </div>
      <af-checkbox .checked=${whole} @af-change=${(e: CustomEvent<boolean>) => this.setWhole(i, e.detail)}>${t("sched.sleep.edAllDay")}</af-checkbox>
      <p class="help ${badStart || badEnd ? "err" : ""}">
        ${badStart || badEnd ? t("sched.sleep.invalidTime") : crossing ? t("sched.sleep.edCross") : t("sched.sleep.edTimeHelp")}${crossing && !(badStart || badEnd) ? html` <af-help topic="help.sleep.midnight"></af-help>` : nothing}
      </p>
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
    const all = this.plans.some((p) => p.id === plan.id) ? this.plans.map((p) => (p.id === plan.id ? plan : p)) : [...this.plans, plan];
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
      ${
        mine
          ? html`<div class="warn" role="alert"><af-icon name="alert"></af-icon><span>${t("sched.sleep.edNever", { name: rotation?.name || this.names.rotation(mine.rotationId) })}</span></div>
              <p>${t("sched.sleep.edNeverHelp")}</p>
              ${
                mine.fix
                  ? html`<af-button variant="quiet" size="sm" @click=${() => this.setWindow(mine.fix!.windowIndex, { end: mine.fix!.end, rawEnd: mine.fix!.end })}
                      >${t("sched.sleep.edNeverFix", { time: mine.fix.end.replace(/^0/, "") })}</af-button
                    >`
                  : nothing
              }`
          : this.share === null
            ? nothing
            : html`<p>${this.share === 0 ? t("sched.sleep.edMarginalNone") : t("sched.sleep.edMarginal", { n: this.share })}</p>`
      }
      ${gaps.map(
        ({ i, gap }) =>
          html`<p>${t("sched.sleep.gapMany", { from: this.clock(gap.from), to: this.clock(gap.to), frames: this.joined(gap.deviceIds) })} ${t("sched.sleep.gapCost", { n: gap.cost })}</p>
            <af-button variant="quiet" size="sm" @click=${() => this.setWindow(i, { start: this.clock24(gap.from), rawStart: this.clock24(gap.from) })}
              >${t("sched.sleep.gapFix", { time: this.clock(gap.from) })}</af-button
            >`,
      )}
    </div>`;
  }

  private clock24(minutes: number): string {
    return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  }

  private clock(minutes: number): string {
    return clockOf(this.clock24(minutes));
  }

  private joined(ids: string[]): string {
    return listFormat(dateLocale(), { style: "long", type: "conjunction" }).format(ids.map((id) => this.names.frame(id)));
  }

  override render(): TemplateResult {
    const d = this.draft;
    const heading = this.base ? t("sched.sleep.editTitle") : t("sched.sleep.newTitle");
    return html`<af-sheet ?open=${this.open} heading=${heading} @af-close=${() => void this.close()}>
      <af-help slot="header-actions" topic="help.sleep.new" about=${t("sched.sleep.newTitle")}></af-help>
      <div class="form">
        <af-field
          label=${t("sched.sleep.edName")}
          helper=${t("sched.sleep.edNameHint")}
          placeholder=${planName(this.asPlan(), this.names, this.places)}
          .value=${d.name}
          @af-input=${(e: CustomEvent<string>) => this.patch({ name: e.detail })}
        ></af-field>
        ${d.windows.map((w, i) => this.renderWindow(w, i))}
        <af-button variant="quiet" size="sm" icon="plus" @click=${() => this.patch({ windows: [...d.windows, win([...WEEK], "12:00", "14:00")] })}>${t("sched.sleep.addWindow")}</af-button>
        ${this.renderScope()} ${this.renderResult()}
        ${this.base ? html`<af-button class="delete" variant="quiet" icon="trash" @click=${() => void this.deletePlan()}>${t("sched.sleep.del")}</af-button>` : nothing}
        ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : nothing}
      </div>
      ${this.base ? nothing : html`<af-button slot="footer" @click=${() => emit(this, "af-close")}>${t("action.cancel")}</af-button>`}
      <af-button slot="footer" variant=${this.base ? "secondary" : "primary"} ?disabled=${!this.valid()} ?loading=${this.busy} @click=${() => void this.done()}>${t("sched.sleep.done")}</af-button>
    </af-sheet>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-sleep-editor": AfSleepEditor;
  }
}
