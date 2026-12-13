import { html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../../define";
import { ActivityController } from "../../data/activity";
import { live } from "lit/directives/live.js";
import type { Album, ImageEntry, Rotation } from "../../api/contract";
import "../../components/af-button";
import "../../components/af-empty";
import "../../components/af-fields";
import "../../components/af-help";
import type { HelpKey } from "../../data/help";
import "../../components/af-icon";
import "../../components/af-image";
import "../../components/af-list-item";
import "../../components/af-icon-button";
import "../../components/af-menu";
import "../../components/af-notice";
import "../../components/af-page-header";
import "../../components/af-skeleton";
import { SizeController } from "../../data/layout";
import { StoreController } from "../../data/store";
import { currentLanguage, formatClock, t } from "../../i18n";
import type { ParsedRoute } from "../../nav";
import { AfElement, emit, swatchStyles } from "../../styles/base";
import { TOOLBAR_EVENT, toolbarSignature, type ToolbarSpec } from "../mobile/chrome";
import { animate, DUR, EASE, SCALE, SHIFT } from "../../styles/motion";
import { schedulesViewStyles } from "./schedules-view-styles";
import { joinNames, summary, timeLabel, untilNewDaySpelled, whenPhrase } from "./describe";
import { type EditorDeps } from "./editor";
import "./editor";
import { showsSentence } from "../frames/shows-logic";
import { dayDistance, OPTIONS_URL, ownFrameIds, targetFrameIds } from "./logic";
import { awayHold, nextChangeFor, nextChanges, neverWarning, reaches, sleepMode } from "./sleep-logic";
import "./sleep-section";
import "./strings";
import "./suggestion";
import type { RecipeV2 } from "../../editor/recipe";
import { buildSuggestion, canAdopt, PICK_ALL, suggestedPlan, suggestedRotation, suggestionAlbum, type Suggestion } from "./suggestion-logic";

/** The backend's largest library page (`MAX_PAGE` in websocket.py). */
const MAX_PAGE = 200;
/** Library images the suggestion preview draws from: enough for four frames without a repeat in a lane. */
const PREVIEW_POOL = 40;

/**
 * Schedules (ruhezeiten v2): one column read top to bottom. The page head, the banner while away or on hold, the
 * day line with its figures, the schedules, then the sleep plans (`af-sleep-section` holds all but the schedules,
 * which are slotted into it). The editor sheet opens from a row.
 */
@customElement("af-view-schedules")
export class AfViewSchedules extends AfElement {
  static override styles = schedulesViewStyles;

  @property({ attribute: false }) route!: ParsedRoute;
  @property() basePath = "";

  private readonly store = new StoreController(this);
  private readonly size = new SizeController(this);
  @state() private selected = "";
  @state() private tick = Date.now();
  private timer = 0;
  /* the 30 s clock runs only while the page is on screen */
  private readonly activity = new ActivityController(this, {
    activate: () => {
      this.tick = Date.now();
      this.timer = window.setInterval(() => (this.tick = Date.now()), 30_000);
    },
    deactivate: () => window.clearInterval(this.timer),
  });
  private known: Set<string> | null = null;
  private fresh = new Set<string>();
  private lastRotation: Rotation | null = null;
  private requested = new Set<string>();
  private toolbarSig = "";
  @state() private adopting = false;
  /** Saved Bildstudio recipes of the preview's pictures, so each tile shows the crop the frame would get. */
  @state() private previewRecipes: Record<string, RecipeV2 | null> = {};
  private readonly recipeAsked = new Set<string>();
  /** The album the owner picked for the suggestion; "" until a pick. */
  @state() private sugAlbum = "";

  override connectedCallback(): void {
    super.connectedCallback();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
  }

  private get editorId(): string | null {
    return this.route?.params[0] ?? null;
  }

  private go(path: string): void {
    emit(this, "af-navigate", `${this.basePath}${path}`);
  }

  private album(id: string): Album | undefined {
    return this.store.value.album(id);
  }

  /** Cover of an album: its cover image when cached, else the first image of its page. */
  private coverOf(album: Album | undefined): ImageEntry | undefined {
    if (!album) return undefined;
    const s = this.store.value;
    return (album.cover_image_id ? s.image(album.cover_image_id) : undefined) ?? s.library({ album: album.id })?.images[0];
  }

  private cover(album: Album | undefined): TemplateResult {
    const img = this.coverOf(album);
    return img ? html`<af-image class="cover" slot="leading" thumb=${img.thumb_url} avg-color=${img.avg_color} edge-light eager></af-image>` : html`<span class="cover bare" slot="leading"><af-icon name="album"></af-icon></span>`;
  }

  /** The editor of a household without albums offers an album from every image: it needs the library count. */
  private ensureLibraryTotal(): void {
    const s = this.store.value;
    if (this.editorId && s.state.isAdmin && s.state.status === "ready" && s.state.albums.length === 0 && !s.library({})) void s.loadLibrary({}, false, 1).catch(() => undefined);
  }

  private ensureCovers(): void {
    const s = this.store.value;
    for (const album of s.state.albums) {
      if (this.requested.has(album.id) || this.coverOf(album) || album.image_ids.length === 0) continue;
      this.requested.add(album.id);
      void s.loadLibrary({ album: album.id }, false, 1).catch(() => undefined);
    }
  }

  protected override willUpdate(): void {
    const ids = new Set(this.store.value.state.rotations.map((r) => r.id));
    if (this.known === null) {
      if (this.store.value.state.status === "ready") this.known = ids;
    } else {
      for (const id of ids) if (!this.known.has(id)) this.fresh.add(id);
      this.known = ids;
    }
    const open = this.editorId;
    const rot = open && open !== "new" ? this.store.value.state.rotations.find((r) => r.id === open) : undefined;
    if (rot) this.lastRotation = rot;
  }

  /** Narrow: "Neue Diashow" is the plus in the toolbar. */
  private syncToolbar(): void {
    const s = this.store.value.state;
    const spec: ToolbarSpec | null =
      this.size.value === "narrow" && s.isAdmin && s.status === "ready" ? { actions: [{ id: "new", icon: "plus", label: t("sched.new"), onSelect: () => this.go("/schedules/new") }] } : null;
    const sig = toolbarSignature(spec);
    if (sig === this.toolbarSig) return;
    this.toolbarSig = sig;
    emit(this, TOOLBAR_EVENT, spec);
  }

  /** Where the suggestion takes its pictures from: the album it would fill, else the whole library (also when that album turns out empty). */
  private get previewQuery(): { album?: string } {
    const s = this.store.value;
    const album = suggestionAlbum(s.state.albums, this.sugAlbum);
    if (!album) return {};
    const cache = s.library({ album: album.id });
    return cache?.done && cache.images.length === 0 ? {} : { album: album.id };
  }

  /** True while the page shows the suggestion instead of the plain empty statement: no schedule, no quiet time, a frame that answers. */
  private get suggesting(): boolean {
    const s = this.store.value.state;
    return s.status === "ready" && s.rotations.length === 0 && sleepMode(s.sleep, new Date(this.tick)) === "empty" && s.frames.some((f) => f.status?.online !== false);
  }

  private ensurePreviewImages(): void {
    if (!this.suggesting) return;
    const s = this.store.value;
    const cache = s.library(this.previewQuery);
    if (cache && (cache.loading || cache.done || cache.error || cache.images.length >= PREVIEW_POOL)) return;
    void s.loadLibrary(this.previewQuery, !!cache, PREVIEW_POOL).catch(() => undefined);
  }

  /** Asks once for the recipe of every picture the preview shows; one that fails is drawn by the send rule alone. */
  private ensurePreviewRecipes(): void {
    if (!this.suggesting) return;
    const s = this.store.value;
    const cache = s.library(this.previewQuery);
    const sug = cache ? buildSuggestion(s.state.frames, cache.images) : null;
    for (const id of new Set(sug?.lanes.flatMap((l) => l.slots.map((x) => x.image.id)) ?? [])) {
      if (this.recipeAsked.has(id)) continue;
      this.recipeAsked.add(id);
      void s.actions
        .getEdit(id)
        .then((r) => (this.previewRecipes = { ...this.previewRecipes, [id]: r.recipe }))
        .catch(() => undefined);
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    this.ensurePreviewImages();
    this.ensurePreviewRecipes();
    this.syncToolbar();
    this.ensureLibraryTotal();
    this.ensureCovers();
    if (this.fresh.size) {
      const ids = [...this.fresh];
      this.fresh.clear();
      ids.forEach((id, i) => {
        const el = this.renderRoot.querySelector<HTMLElement>(`[data-id="${id}"]`);
        if (el) void animate(el, [{ opacity: 0, transform: `scale(${SCALE.press})` }, { opacity: 1, transform: "none" }], { duration: DUR.base, easing: EASE.out, delay: Math.min(i, 8) * 30, fill: "backwards" });
      });
    }
    void changed;
  }

  /* ---------------------------------------------------------------- actions */

  private async toggle(r: Rotation, enabled: boolean): Promise<void> {
    try {
      await this.store.value.actions.setRotationEnabled(r.id, enabled);
    } catch {
      this.store.value.toast(t("sched.toast.toggleFailed"), { tone: "red" });
      this.requestUpdate();
    }
  }

  private async duplicate(r: Rotation): Promise<void> {
    const { id: _id, ...copy } = r;
    try {
      await this.store.value.actions.upsertRotation(copy);
      this.store.value.toast(t("sched.toast.duplicated"));
    } catch {
      this.store.value.toast(t("sched.toast.saveFailed"), { tone: "red" });
    }
  }

  private async deleteRotation(r: Rotation): Promise<void> {
    const store = this.store.value;
    const row = this.renderRoot.querySelector<HTMLElement>(`[data-id="${r.id}"]`);
    if (row) await animate(row, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: `translateX(-${SHIFT.sibling}px)` }], { duration: Math.round(DUR.base * 0.75), easing: EASE.in });
    try {
      await store.actions.deleteRotation(r.id);
    } catch {
      row?.getAnimations().forEach((a) => a.cancel());
      store.toast(t("sched.toast.deleteFailed"), { tone: "red" });
      return;
    }
    if (this.selected === r.id) this.selected = "";
    const { id: _id, ...copy } = r;
    store.toast(t("sched.toast.deleted"), {
      action: {
        label: t("action.undo"),
        run: () => {
          void store.actions.upsertRotation(copy).catch(() => store.toast(t("sched.toast.saveFailed"), { tone: "red" }));
        },
      },
    });
  }

  /** "resume_schedule" ends the pause after a manual send, "restore" brings the picture of a temporary show back. */
  private async resume(deviceId: string, command: "resume_schedule" | "restore"): Promise<void> {
    try {
      await this.store.value.actions.frameCommand(deviceId, command);
    } catch {
      this.store.value.toast(t("sched.toast.resumeFailed"), { tone: "red" });
    }
  }

  /** Resume every paused schedule (the page tier of "all paused"). */
  private async resumeAll(): Promise<void> {
    try {
      await Promise.all(this.store.value.state.rotations.filter((r) => !r.enabled).map((r) => this.store.value.actions.setRotationEnabled(r.id, true)));
    } catch {
      this.store.value.toast(t("sched.toast.toggleFailed"), { tone: "red" });
    }
  }

  private onMenu(r: Rotation, id: string): void {
    if (id === "edit") this.go(`/schedules/${r.id}`);
    else if (id === "duplicate") void this.duplicate(r);
    else if (id === "delete") void this.deleteRotation(r);
  }

  private onSaved(e: CustomEvent<{ id: string; created: boolean }>): void {
    this.selected = e.detail.id;
    this.store.value.toast(t(e.detail.created ? "sched.toast.created" : "sched.toast.saved"), { tone: "green" });
    this.go("/schedules");
  }

  /* ---------------------------------------------------------------- pieces */

  private names(r: Rotation): string[] {
    const s = this.store.value;
    if (r.target_type === "frame") return [s.frameName(r.target_id)];
    const place = s.place(r.target_id);
    return place ? [place.name] : [];
  }

  private frameNames(r: Rotation): string[] {
    const s = this.store.value;
    return targetFrameIds(r, s.state.places, s.state.rotations).map((id) => s.frameName(id));
  }

  /** One notice of a row. Narrow, the action stands under the sentence at full width, never squeezed beside it. */
  private notice(tone: "danger" | "warning", text: string, action: ((block: boolean) => TemplateResult) | null, help: HelpKey = "help.schedules.paused"): TemplateResult {
    const guide = html`<af-help topic=${help}></af-help>`;
    if (this.size.value !== "narrow") return html`<af-notice tone=${tone} text=${text}>${action ? action(false) : nothing}${guide}</af-notice>`;
    return html`<af-notice tone=${tone} text=${text}>${guide}</af-notice>${action ? html`<div class="note-action">${action(true)}</div>` : nothing}`;
  }

  /** Problems a row reports under its summary: one notice each, in the tone of the state. */
  private notes(r: Rotation): TemplateResult[] {
    const s = this.store.value;
    const admin = s.state.isAdmin;
    const out: TemplateResult[] = [];
    const album = this.album(r.album_id);
    // only a running albums source needs an album: static, library and the frame's own list carry none
    const needsAlbum = r.source === "albums" && r.mode !== "static";
    if (!needsAlbum) {
      // nothing to say about the album
    } else if (!album) {
      out.push(
        this.notice("danger", t("sched.row.noAlbum.text"), admin ? (block) => html`<af-button ?block=${block} size=${block ? "md" : "sm"} @click=${() => this.go(`/schedules/${r.id}`)}>${t("sched.row.chooseAlbum")}</af-button>` : null),
      );
    } else if (album.image_ids.length === 0) {
      out.push(
        this.notice("warning", t("sched.row.albumEmpty", { album: album.name }), (block) => html`<af-button ?block=${block} size=${block ? "md" : "sm"} @click=${() => this.go(`/library/album/${encodeURIComponent(album.id)}`)}>${t("sched.row.fillAlbum")}</af-button>`),
      );
    }
    const ids = targetFrameIds(r, s.state.places, s.state.rotations);
    for (const id of ids) {
      const status = s.frame(id)?.status;
      if (status?.online === false) out.push(this.notice("danger", t("sched.row.offline", { n: 1, frames: s.frameName(id), time: formatClock(status.observed_at) }), null, "help.frame.offline"));
    }
    for (const id of ids) {
      const paused = s.frame(id)?.schedule_paused;
      const temp = s.frame(id)?.temporary;
      const until = paused?.until ?? temp?.until;
      if (until && r.enabled) {
        out.push(
          this.notice("warning", t("sched.row.paused", { time: formatClock(until) }), admin ? (block) => html`<af-button ?block=${block} size=${block ? "md" : "sm"} icon="play" @click=${() => void this.resume(id, paused ? "resume_schedule" : "restore")}>${t("sched.row.resumeNow")}</af-button>` : null, "help.schedules.shifts"),
        );
      }
    }
    return out;
  }

  private renderRow(r: Rotation): TemplateResult {
    const s = this.store.value;
    const admin = s.state.isAdmin;
    const album = this.album(r.album_id);
    const { text: run, cls: runCls } = this.when(r);
    const targets = this.names(r).join(", ");
    const notes = this.notes(r);
    return html`<div class="row ${r.enabled ? "" : "off"}" data-id=${r.id} role="listitem">
      <af-list-item class="main" ?selected=${this.selected === r.id} @af-activate=${() => (admin ? this.go(`/schedules/${r.id}`) : (this.selected = r.id))}>
        ${this.cover(album)}
        <b>${r.name || album?.name || t("sched.row.noAlbum")}</b>
        <span slot="meta" class="lines">
          <span class="sum">${r.source === "albums" && r.mode !== "static" ? summary(r, album?.name ?? "") : showsSentence(r, s.state.albums, false)}</span>
          <span class="targets">${targets}<span class="run-inline ${runCls}">: ${run}</span></span>
          ${this.neverNote(r)}
        </span>
      </af-list-item>
      <div class="run ${runCls}">${run}</div>
      ${admin
        ? html`<af-switch .checked=${live(r.enabled)} @af-change=${(e: CustomEvent<boolean>) => void this.toggle(r, e.detail)}><span class="sr-only">${t("sched.row.enable", { name: r.name || album?.name || "" })}</span></af-switch>
            <af-menu
              label=${t("action.more")}
              .items=${[
                { id: "edit", label: t("sched.menu.edit"), icon: "edit" },
                { id: "duplicate", label: t("sched.menu.duplicate"), icon: "copy" },
                { id: "delete", label: t("sched.menu.delete"), icon: "trash", destructive: true },
              ]}
              @af-select=${(e: CustomEvent<{ id: string }>) => this.onMenu(r, e.detail.id)}
            >
              <af-icon-button slot="trigger" icon="more" label=${t("action.more")}></af-icon-button>
            </af-menu>`
        : html`<span></span><span></span>`}
      ${notes.length ? html`<div class="notes">${notes}</div>` : nothing}
    </div>`;
  }

  /**
   * The right column of a row, never blank (ruhezeiten v2 3.4): "Nie" for a schedule the sleep plans leave no minute,
   * "Nach dem Aufwecken" while an open hold reaches it, "ab 28. Dezember" while away, else the next change after sleep.
   * A used-up budget pauses every active schedule until midnight.
   */
  private when(r: Rotation): { text: string; cls: string } {
    const s = this.store.value;
    const now = new Date(this.tick);
    if (!r.enabled) return { text: t("sched.row.off"), cls: "paused" };
    const sleep = s.state.sleep;
    const ids = targetFrameIds(r, s.state.places, s.state.rotations);
    if (sleep.frames.some((f) => f.dead_rotation_ids.includes(r.id))) return { text: t("sched.sleep.never"), cls: "paused" };
    if (s.budgetExhausted()) return { text: t("sched.row.spent"), cls: "spent" };
    const mode = sleepMode(sleep, now);
    const away = awayHold(sleep, now);
    if (mode === "away" && away && ids.some((id) => reaches(away, id, s.state.places))) {
      return { text: t("sched.sleep.planFrom", { time: new Intl.DateTimeFormat(currentLanguage(), { day: "numeric", month: "long" }).format(new Date(away.until ?? now)) }), cls: "paused" };
    }
    if (sleep.holds.some((h) => h.source !== "away" && (h.until === null || Date.parse(h.until) > now.getTime()) && ids.some((id) => reaches(h, id, s.state.places)))) {
      return { text: t("sched.sleep.afterWake"), cls: "paused" };
    }
    const next = ids.map((id) => nextChangeFor(r, id, now, sleep.plans, s.state.places)).filter((n) => n !== null).sort((a, b) => a.at.getTime() - b.at.getTime())[0];
    return next ? { text: timeLabel(next.at, now), cls: "" } : { text: t("sched.row.off"), cls: "paused" };
  }

  private renderList(): TemplateResult {
    const { rotations, isAdmin } = this.store.value.state;
    if (rotations.length === 0) return this.suggesting ? this.renderSuggestion() : this.renderPlainEmpty();
    const list = html`<div class="list" role="list" aria-label=${t("sched.title")}>${rotations.map((r) => this.renderRow(r))}</div>`;
    return html`${this.renderStatement()}${list}`;
  }

  private renderPlainEmpty(): TemplateResult {
    const { isAdmin } = this.store.value.state;
    return html`<div class="none">
      <div class="sub-head"><h2>${t("sched.sleep.schedules")}</h2></div>
      <af-empty tier="section" headline=${t("sched.empty.title")} text=${t(isAdmin ? "sched.empty.text" : "sched.empty.nonAdmin.text")}>
        ${isAdmin ? html`<af-button ?block=${this.size.value === "narrow"} @click=${() => this.go("/schedules/new")}>${t("sched.empty.action")}</af-button>` : nothing}
        <af-help slot="help" text topic="help.schedules"></af-help>
      </af-empty>
    </div>`;
  }

  /** The album "Alle Bilder" from every library image (a household without a filled album). */
  private async albumFromAll(): Promise<Album> {
    const s = this.store.value;
    s.invalidateLibrary({});
    let cache = await s.loadLibrary({}, false, MAX_PAGE);
    while (!cache.done && !cache.error && !cache.loading) cache = await s.loadLibrary({}, true, MAX_PAGE);
    if (!cache.done) throw new Error(cache.error ?? "library incomplete");
    return s.actions.createAlbum(t("sched.ed.albumAllName"), cache.images.map((i) => i.id));
  }

  /** Which album the suggestion fills: a menu when there is a choice, one sentence when there is one album or none. */
  private renderSugAlbum(): TemplateResult {
    const { albums } = this.store.value.state;
    const album = suggestionAlbum(albums, this.sugAlbum);
    const filled = albums.filter((a) => a.image_ids.length > 0);
    if (filled.length === 0) return html`<p class="sug-album">${t("sched.sug.allImages", { album: t("sched.ed.albumAllName") })}</p>`;
    if (filled.length === 1 && album) return html`<p class="sug-album">${t("sched.sug.fromAlbum", { album: album.name })}</p>`;
    return html`<div class="sug-album">
      <span>${t("sched.sug.imagesFrom")}</span>
      <af-menu
        label=${t("sched.ed.album")}
        .items=${[...filled.map((a) => ({ id: a.id, label: `${a.name} (${a.image_ids.length})`, checked: a.id === album?.id })), { id: PICK_ALL, label: t("sched.ed.albumAllName"), checked: !album }]}
        @af-select=${(e: CustomEvent<{ id: string }>) => (this.sugAlbum = e.detail.id)}
      >
        <af-button slot="trigger" variant="quiet" trailing-icon="chevron-down">${album?.name ?? t("sched.ed.albumAllName")}</af-button>
      </af-menu>
    </div>`;
  }

  /**
   * No schedule and no quiet time: the page shows what a schedule would do today, with the frames' own current
   * pictures and library pictures, marked as a preview. Admins pick the album on the page and adopt it at once, or
   * set up by hand; others read the preview and a sentence.
   */
  private renderSuggestion(): TemplateResult {
    const s = this.store.value;
    const { isAdmin, frames, albums } = s.state;
    const narrow = this.size.value === "narrow";
    const head = html`<af-empty headline=${t("sched.sug.head")} text=${t("sched.sug.text")}><af-help slot="help" text topic="help.schedules.suggestion"></af-help></af-empty>`;
    const cache = s.library(this.previewQuery);
    if (cache?.done && cache.images.length === 0) {
      return html`<div class="none"><af-empty headline=${t("sched.sug.noImages.title")} text=${t("sched.sug.noImages.text")}>
        ${isAdmin ? html`<af-button ?block=${narrow} @click=${() => this.go("/library")}>${t("sched.sug.noImages.action")}</af-button>` : nothing}
        <af-help slot="help" text topic="help.schedules"></af-help>
      </af-empty></div>`;
    }
    const sug = cache ? buildSuggestion(frames, cache.images) : null;
    if (!sug) return html`<div class="none">${head}</div>`;
    const spent = s.budgetExhausted();
    const ready = canAdopt(sug, spent);
    const offline = joinNames(sug.offline.map((id) => s.frameName(id)));
    const names = Object.fromEntries(sug.lanes.map((l) => [l.deviceId, s.frameName(l.deviceId)]));
    return html`<div class="none">${head}</div>
      <af-schedule-suggestion .lanes=${sug.lanes} .names=${names} .recipes=${this.previewRecipes} .now=${new Date(this.tick)} ?narrow=${narrow}></af-schedule-suggestion>
      ${isAdmin
        ? html`${this.renderSugAlbum()}
            <div class="sug-actions">
              <af-button
                ?block=${narrow}
                variant="primary"
                icon="plus"
                ?loading=${this.adopting}
                ?disabled=${!ready}
                disabled-reason=${spent ? t("sched.sug.budget") : ""}
                @click=${() => void this.adopt(sug)}
                >${t("sched.sug.adopt")}</af-button
              >
              <af-button ?block=${narrow} @click=${() => this.go("/schedules/new")}>${t("sched.sug.manual")}</af-button>
            </div>
            <p class="sug-note">${spent ? t("sched.sug.budget") : t("sched.sug.after")}</p>`
        : html`<p class="sug-note">${t("sched.empty.nonAdmin.text")}</p>`}
      ${sug.offline.length ? html`<p class="sug-note">${t(sug.offline.length === 1 ? "sched.sug.offline.one" : "sched.sug.offline.many", { names: offline })}</p>` : nothing}`;
  }

  /**
   * Stores the suggestion: the quiet time for the whole home, then one schedule per frame that answers, all from
   * the chosen album (made from the whole library first when no album holds an image).
   */
  private async adopt(sug: Suggestion): Promise<void> {
    if (this.adopting) return;
    this.adopting = true;
    const store = this.store.value;
    try {
      const album = suggestionAlbum(store.state.albums, this.sugAlbum) ?? (await this.albumFromAll());
      await this.adoptParts(album.id, sug.lanes.map((l) => l.deviceId), true);
    } catch {
      store.toast(t("sched.toast.saveFailed"), { tone: "red" });
    } finally {
      this.adopting = false;
    }
  }

  /**
   * Stores one schedule per frame, then the night. Every frame is tried; the night waits until a schedule stands, so a
   * full failure leaves the suggestion on the page. What failed is named, with a retry of just that.
   */
  private async adoptParts(albumId: string, deviceIds: string[], withNight: boolean): Promise<void> {
    const store = this.store.value;
    const failed: string[] = [];
    for (const id of deviceIds) {
      try {
        await store.actions.upsertRotation(suggestedRotation(albumId, id));
      } catch {
        failed.push(id);
      }
    }
    const noneSaved = deviceIds.length > 0 && failed.length === deviceIds.length;
    let nightFailed = withNight && noneSaved;
    if (withNight && !noneSaved) {
      try {
        await store.actions.upsertSleepPlan(suggestedPlan());
      } catch {
        nightFailed = true;
      }
    }
    if (failed.length === 0 && !nightFailed) {
      store.toast(t("sched.toast.created"), { tone: "green" });
      return;
    }
    const text = noneSaved
      ? t("sched.toast.adoptFailed")
      : [failed.length ? t("sched.toast.adoptFrames", { frames: joinNames(failed.map((id) => store.frameName(id))) }) : "", nightFailed ? t("sched.toast.adoptNight") : ""].filter(Boolean).join(" ");
    store.toast(text, { tone: "red", action: { label: t("action.retry"), run: () => void this.adoptParts(albumId, failed, nightFailed) } });
  }

  /**
   * What the schedules can say about the day above their list: the budget is used up, every schedule is paused, or
   * nothing more is planned today. One sentence in the section tier under the Diashows heading, like the empty
   * Ruhezeiten and the Einstellungen budget line: a page sized headline here would outrank the heading above it.
   */
  private renderStatement(): TemplateResult | typeof nothing {
    const store = this.store.value;
    const { rotations, isAdmin } = store.state;
    const now = new Date(this.tick);
    if (store.budgetExhausted()) {
      return html`<af-empty tier="section" headline=${t("sched.exhausted.text", { left: untilNewDaySpelled(now) })}>
        ${isAdmin ? html`<af-button variant="link" trailing-icon="external" href=${OPTIONS_URL}>${t("sched.exhausted.action")}</af-button>` : nothing}
        <af-help slot="help" text topic="help.repair.budgetExhausted" about=${t("term.budgetExhausted")}></af-help>
      </af-empty>`;
    }
    if (rotations.every((r) => !r.enabled)) {
      return html`<af-empty tier="section" headline=${t("sched.allPaused.text")}>
        ${isAdmin ? html`<af-button variant="primary" icon="play" ?block=${this.size.value === "narrow"} @click=${() => void this.resumeAll()}>${t("sched.allPaused.action")}</af-button>` : nothing}
        <af-help slot="help" text topic="help.schedules.paused"></af-help>
      </af-empty>`;
    }
    const sentence = this.noMoreToday(now);
    return sentence ? html`<af-empty tier="section" headline=${sentence}></af-empty>` : nothing;
  }

  /** "Heute ist kein Wechsel mehr geplant. Der nächste kommt morgen um 7:00 auf Sofa.", or "" while a change is still due today. */
  private noMoreToday(now: Date): string {
    const s = this.store.value;
    const next = nextChanges(s.state.rotations, s.state.places, s.state.sleep, now);
    if (!next || dayDistance(next.at, now) < 1) return "";
    const frames = joinNames(next.groups.flatMap((g) => g.deviceIds).map((id) => s.frameName(id)));
    return t("sched.agenda.none", { when: whenPhrase(next.at, now), frames });
  }

  private renderSkeleton(): TemplateResult {
    return html`<div class="skel-card">${[0, 1, 2].map(() => html`<af-skeleton></af-skeleton>`)}</div>
      <div class="list">${[0, 1, 2].map(() => html`<div class="skel-row"><af-skeleton></af-skeleton><af-skeleton></af-skeleton><af-skeleton></af-skeleton></div>`)}</div>`;
  }

  /** "Als Nächstes 15:00: A und B aus Alte Meister, C aus Landschaften"; left out while away or on hold, where the banner speaks. */
  private fact(): string {
    const s = this.store.value;
    const now = new Date(this.tick);
    const next = nextChanges(s.state.rotations, s.state.places, s.state.sleep, now);
    if (!next) return "";
    const who = next.groups
      .map((g) => t("sched.sleep.nextWho", { frames: joinNames(g.deviceIds.map((id) => s.frameName(id))), album: this.album(g.albumId)?.name ?? "" }))
      .join(", ");
    return t("sched.sleep.next", { time: timeLabel(next.at, now), who });
  }

  private renderEditor(): TemplateResult {
    const s = this.store.value;
    const id = this.editorId;
    const open = !!id && s.state.isAdmin && (id === "new" || s.state.rotations.some((r) => r.id === id));
    const rotation = id && id !== "new" ? (s.state.rotations.find((r) => r.id === id) ?? this.lastRotation) : id === "new" ? null : this.lastRotation;
    const deps: EditorDeps = {
      preview: (r) => s.actions.previewRotationUsage(r),
      save: (r) => s.actions.upsertRotation(r),
      cover: (a) => this.coverOf(a),
      libraryTotal: () => s.library({})?.total ?? null,
      albumFromAll: () => this.albumFromAll(),
    };
    // "Diashow anlegen" on a frame's empty timeline row opens a new schedule for that frame.
    const frame = id === "new" ? this.route?.query.frame : undefined;
    return html`<af-schedule-editor
      ?open=${open}
      .rotation=${open && id === "new" ? null : rotation}
      .target=${frame && s.frame(frame) ? { type: "frame", id: frame } : null}
      .frames=${s.state.frames}
      .places=${s.state.places}
      .home=${s.state.home}
      .albums=${s.state.albums}
      .rotations=${s.state.rotations}
      .usage=${s.state.usage}
      .deps=${deps}
      @af-close=${() => this.go("/schedules")}
      @af-saved=${(e: CustomEvent<{ id: string; created: boolean }>) => this.onSaved(e)}
    ></af-schedule-editor>`;
  }

  /** The never runs line of a row, in quiet ink: the frames whose sleep plans cover every window. */
  private neverNote(r: Rotation): TemplateResult | typeof nothing {
    const s = this.store.value;
    const frames = s.state.sleep.frames.filter((f) => f.dead_rotation_ids.includes(r.id)).map((f) => s.frameName(f.device_id));
    const never = frames.length && r.enabled ? html`<span class="note">${t("sched.sleep.rotNever", { frames: joinNames(frames) })} <af-help topic="help.repair.rotationNeverRuns"></af-help></span>` : nothing;
    // a wall's frames that have an own setting do not follow it
    const own = r.target_type === "place" ? ownFrameIds(s.state.rotations) : new Set<string>();
    const reached = new Set(targetFrameIds(r, s.state.places, s.state.rotations));
    const skipped = s.state.places.find((p) => p.id === r.target_id)?.placements.map((x) => x.device_id).filter((id) => own.has(id) && !reached.has(id)) ?? [];
    const skips = skipped.length ? html`<span class="note">${t("shows.skips", { frames: joinNames(skipped.map((id) => s.frameName(id))) })}</span>` : nothing;
    return html`${never}${skips}`;
  }

  override render(): TemplateResult {
    const s = this.store.value;
    const state = s.state;
    const narrow = this.size.value === "narrow";
    this.toggleAttribute("admin", state.isAdmin);
    const booting = state.status !== "ready";
    const fact = booting || this.noMoreToday(new Date(this.tick)) ? "" : this.fact();
    const body = booting
      ? this.renderSkeleton()
      : html`<af-sleep-section .now=${new Date(this.tick)} ?suggested=${this.suggesting}>
          <section slot="schedules">
            ${state.rotations.length > 0
              ? html`<div class="sub-head">
                  <h2>${t("sched.sleep.schedules")}</h2>
                  ${state.isAdmin && !narrow ? html`<af-button size="sm" icon="plus" @click=${() => this.go("/schedules/new")}>${t("sched.new")}</af-button>` : nothing}
                </div>`
              : nothing}
            ${this.renderList()}
          </section>
        </af-sleep-section>`;
    return html`<af-page-header heading=${t("sched.title")} fact=${narrow ? "" : fact}><af-help topic="help.schedules" about=${t("sched.title")}></af-help></af-page-header>${body} ${state.isAdmin && !booting ? this.renderEditor() : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-view-schedules": AfViewSchedules;
  }
}
