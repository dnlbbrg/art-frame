import type { PropertyValues } from "lit";
import { property, state } from "lit/decorators.js";
import type { Album, ImageEntry, Rotation, RotationDraft, RotationPreview, RotationWindow } from "../../api/contract";
import { errorMessage, StoreController } from "../../data/store";
import { t } from "../../i18n";
import { AfElement, emit } from "../../styles/base";
import { minIntervalMinutes, overlappingWindows, parseClock, WEEK } from "../schedules/logic";
import { albumIdsOf, DEFAULT_WINDOW, normalizeRotation, PRESET_INTERVALS, showsFor, type Shows } from "./shows-logic";
import "./shows-strings";

/** The backend's largest library page (`MAX_PAGE` in websocket.py). */
export const MAX_PAGE = 200;
/** How long the line that says the mode switched stays (ms). */
const SWITCHED_MS = 4000;
/** The library is read in full for the picture count of the pool, up to this many pictures. */
const POOL_MAX = 2000;

export type ModeId = "static" | "shuffle" | "sequential";

/** What this editor works on: the draft fields, in the shape the backend stores. */
export type Draft = Omit<Rotation, "id"> & { id?: string };

/**
 * State and logic of the shows editor: what the draft starts from, the draft itself, the preview and saving. The
 * rendering lives in `shows-editor-source.ts` and `shows-editor.ts`.
 */
export class AfShowsEditorDraft extends AfElement {
  @property({ type: Boolean }) open = false;
  @property({ attribute: "device-id" }) deviceId = "";
  @property({ attribute: "base-path" }) basePath = "";
  /** Pictures on the frame's own album, null while unknown. */
  @property({ attribute: false }) frameAlbumCount: number | null = null;

  protected readonly store = new StoreController(this);
  @state() protected draft: Draft = blank();
  /** The draft as it was when the editor opened: what Abbrechen compares with. */
  protected baseline = "";
  /** The record the draft starts from and what saving replaces. */
  protected origin: { shows: Shows; ownId: string | undefined; replaceIds: string[]; before: Rotation[]; windowsLocked: boolean } = {
    shows: { kind: "none" },
    ownId: undefined,
    replaceIds: [],
    before: [],
    windowsLocked: false,
  };
  @state() protected preview: RotationPreview | null = null;
  @state() protected previewing = false;
  @state() protected saving = false;
  @state() protected error = "";
  @state() protected custom = false;
  @state() protected unit: "min" | "h" = "min";
  @state() protected discardOpen = false;
  @state() protected pickerOpen = false;
  @state() protected switched = false;
  @state() protected creatingAlbum = false;
  protected debounce = 0;
  protected previewSeq = 0;
  protected switchedTimer = 0;
  protected requested = new Set<string>();

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("open") && this.open) this.begin();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearTimeout(this.debounce);
    window.clearTimeout(this.switchedTimer);
  }

  /* ---------------------------------------------------------------- what the draft starts from */

  protected begin(): void {
    const { state: s } = this.store.value;
    const shows = showsFor(this.deviceId, s);
    let draft: Draft;
    let ownId: string | undefined;
    let replaceIds: string[] = [];
    let before: Rotation[] = [];
    let windowsLocked = false;
    if (shows.kind === "own") {
      draft = structuredClone({ ...shows.rotation, id: undefined } as Draft);
      ownId = shows.rotation.id;
      before = [shows.rotation];
    } else if (shows.kind === "several") {
      const mine = shows.rotations.filter((r) => r.target_type === "frame");
      const first = mine[0] ?? shows.rotations[0]!;
      draft = structuredClone({ ...first, id: undefined } as Draft);
      ownId = mine[0]?.id;
      replaceIds = mine.slice(1).map((r) => r.id);
      before = mine;
    } else if (shows.kind === "wall") {
      draft = structuredClone({ ...shows.rotations[0]!, id: undefined } as Draft);
    } else {
      const first = s.albums.find((a) => a.image_ids.length > 0) ?? s.albums[0];
      draft = { ...blank(), album_id: first?.id ?? "", album_ids: first ? [first.id] : [], mode: "static" };
    }
    draft = { ...draft, ...normalizeRotation(draft), target_type: "frame", target_id: this.deviceId, replaces_place: true, enabled: true } as Draft;
    // a window that holds an album of its own (outside the source) is the schedules editor's business
    const ids = albumIdsOf(draft);
    windowsLocked = draft.windows.length > 1 || (draft.source === "albums" && draft.windows.some((w) => !!w.album_id && !ids.includes(w.album_id)));
    this.origin = { shows, ownId, replaceIds, before, windowsLocked };
    this.draft = draft;
    this.baseline = this.signature(draft);
    this.custom = !(PRESET_INTERVALS as readonly number[]).includes(draft.interval_minutes);
    this.unit = draft.interval_minutes % 60 === 0 ? "h" : "min";
    this.error = "";
    this.preview = null;
    this.saving = false;
    this.discardOpen = false;
    this.pickerOpen = false;
    this.switched = false;
    this.queuePreview(true);
    void this.ensureLibrary();
  }

  protected signature(d: Draft): string {
    const { id: _id, ...rest } = d;
    return JSON.stringify(rest);
  }

  protected dirty(): boolean {
    return this.signature(this.draft) !== this.baseline;
  }

  /** Cover pictures of the albums and the pictures behind the pool line, read from the library cache. */
  protected async ensureLibrary(): Promise<void> {
    const store = this.store.value;
    try {
      let cache = store.library({}) ?? (await store.loadLibrary({}, false, MAX_PAGE));
      while (!cache.done && !cache.error && !cache.loading && cache.images.length < POOL_MAX) cache = await store.loadLibrary({}, true, MAX_PAGE);
      for (const album of store.state.albums) {
        if (this.requested.has(album.id) || this.coverOf(album) || album.image_ids.length === 0) continue;
        this.requested.add(album.id);
        void store.loadLibrary({ album: album.id }, false, 1).catch(() => undefined);
      }
    } catch {
      // the counts stay unknown and the lines say so
    }
    this.requestUpdate();
  }

  protected coverOf(album: Album): ImageEntry | undefined {
    const s = this.store.value;
    return (album.cover_image_id ? s.image(album.cover_image_id) : undefined) ?? s.library({ album: album.id })?.images[0];
  }

  /* ---------------------------------------------------------------- the draft */

  protected patch(change: Partial<Draft>): void {
    this.draft = { ...this.draft, ...change };
    this.error = "";
    this.queuePreview();
  }

  protected modeId(): ModeId {
    return this.draft.mode === "static" ? "static" : this.draft.order === "shuffle" ? "shuffle" : "sequential";
  }

  protected setMode(id: ModeId): void {
    if (id === "static") this.patch({ mode: "static" });
    else this.patch({ mode: "rotate", order: id });
  }

  protected setSource(source: Draft["source"]): void {
    if (source === "frame") {
      const was = this.draft.mode === "rotate" && this.draft.order === "shuffle";
      this.patch({ source, order: "sequential" });
      if (was) this.flagSwitched();
      return;
    }
    this.patch({ source });
  }

  protected flagSwitched(): void {
    this.switched = true;
    window.clearTimeout(this.switchedTimer);
    this.switchedTimer = window.setTimeout(() => (this.switched = false), SWITCHED_MS);
  }

  protected toggleAlbum(id: string): void {
    const ids = this.draft.album_ids.includes(id) ? this.draft.album_ids.filter((x) => x !== id) : [...this.draft.album_ids, id];
    this.patch({ album_ids: ids, album_id: ids[0] ?? "" });
  }

  protected removeAlbum(id: string): void {
    const ids = this.draft.album_ids.filter((x) => x !== id);
    this.patch({ album_ids: ids, album_id: ids[0] ?? "" });
  }

  protected setTime(between: boolean): void {
    if (this.origin.windowsLocked) return;
    if (!between) this.patch({ windows: [] });
    else if (this.draft.windows.length === 0) this.patch({ windows: [{ days: [...WEEK], ...DEFAULT_WINDOW, album_id: this.draft.album_ids[0] ?? "" }] });
  }

  protected setWindow(change: Partial<RotationWindow>): void {
    this.patch({ windows: this.draft.windows.map((w, i) => (i === 0 ? { ...w, ...change } : w)) });
  }

  protected setUnit(unit: "min" | "h"): void {
    this.unit = unit;
    const min = this.draft.interval_minutes;
    if (unit === "h" && min % 60 !== 0) this.patch({ interval_minutes: Math.max(1, Math.round(min / 60)) * 60 });
  }

  /** The albums that exist and the stored ids that do not. */
  protected albums(): Album[] {
    return this.store.value.state.albums;
  }

  /* ---------------------------------------------------------------- preview */

  protected payload(): RotationDraft {
    const albums = this.albums();
    const known = new Set(albums.map((a) => a.id));
    const ids = this.draft.album_ids.filter((id) => known.has(id));
    const w = this.draft.windows;
    // a single window that spans the whole source follows the first album, so a changed source never narrows it
    const windows = this.origin.windowsLocked ? w : w.map((x) => ({ ...x, album_id: ids[0] ?? "" }));
    const own = this.origin.before.find((r) => r.id === this.origin.ownId);
    return {
      ...(this.origin.ownId ? { id: this.origin.ownId } : {}),
      target_type: "frame",
      target_id: this.deviceId,
      replaces_place: true,
      mode: this.draft.mode,
      source: this.draft.source,
      album_ids: ids,
      album_id: ids[0] ?? "",
      order: this.draft.source === "frame" ? "sequential" : this.draft.order,
      interval_minutes: this.draft.interval_minutes,
      windows,
      enabled: true,
      ...(own?.name ? { name: own.name } : {}),
    };
  }

  protected queuePreview(immediate = false): void {
    window.clearTimeout(this.debounce);
    this.previewing = true;
    const run = async (): Promise<void> => {
      const seq = ++this.previewSeq;
      try {
        const result = await this.store.value.actions.previewRotationUsage(this.payload());
        if (seq === this.previewSeq) this.preview = result;
      } catch {
        if (seq === this.previewSeq) this.preview = null;
      } finally {
        if (seq === this.previewSeq) this.previewing = false;
      }
    };
    this.debounce = window.setTimeout(() => void run(), immediate ? 0 : 300);
  }

  /* ---------------------------------------------------------------- what saving needs */

  protected costOf(): RotationPreview["per_interval"][number] | null {
    return this.preview?.per_interval.find((c) => c.minutes === this.draft.interval_minutes) ?? null;
  }

  /** Why Save is off, as text, or "". An empty source is not blocking: it is a state the section tells. */
  protected blocked(): string {
    const d = this.draft;
    if (d.mode === "static") return "";
    if (d.source === "albums" && this.draft.album_ids.filter((id) => this.albums().some((a) => a.id === id)).length === 0) return t("shows.source.albumsNone");
    if (!(d.interval_minutes >= minIntervalMinutes(1))) return t("sched.ed.block.interval");
    if (d.windows.some((w) => w.days.length === 0)) return t("sched.ed.noDays");
    if (d.windows.some((w) => Number.isNaN(parseClock(w.start)) || Number.isNaN(parseClock(w.end)) || w.start === w.end) || overlappingWindows(d.windows).size > 0) return t("sched.ed.block.window");
    if (this.costOf()?.fits === false) return t("sched.ed.block.budget");
    return "";
  }

  protected close(): void {
    emit(this, "af-close");
  }

  protected cancel(): void {
    if (this.saving) return;
    if (this.dirty()) this.discardOpen = true;
    else this.close();
  }

  protected async save(): Promise<void> {
    if (this.blocked() || this.saving) return;
    const store = this.store.value;
    // Statisch with nothing that runs and nothing stored changes nothing
    if (this.draft.mode === "static" && this.origin.shows.kind === "none") return this.close();
    this.saving = true;
    this.error = "";
    try {
      const saved = await store.actions.saveFrameShows(this.deviceId, this.payload(), this.origin.replaceIds);
      const undo = this.origin.replaceIds.length > 0 ? { label: t("shows.ed.undo"), run: () => void this.restore(this.origin.before) } : undefined;
      store.toast(t("term.saved"), { tone: "green", ...(undo ? { action: undo } : {}) });
      void saved;
      this.close();
    } catch (e) {
      this.error = e instanceof Error && e.message ? t("sched.ed.saveFailedWhy", { reason: e.message }) : t("sched.ed.saveFailed");
      this.saving = false;
    }
  }

  protected async restore(rotations: Rotation[]): Promise<void> {
    const store = this.store.value;
    try {
      await store.actions.restoreRotations(rotations);
    } catch (err) {
      store.toast(t("sched.toast.saveFailed"), { tone: "red" });
      void err;
    }
  }

  /** "Wieder wie die Wand": the own setting goes, the wall decides again. */
  protected async backToWall(): Promise<void> {
    const store = this.store.value;
    const own = this.origin.before;
    const walls = this.origin.shows.kind === "own" ? this.origin.shows.replacesWalls : [];
    if (own.length === 0 || this.saving) return;
    this.saving = true;
    try {
      for (const r of own) await store.actions.deleteRotation(r.id);
      store.toast(t("shows.ed.backToWallDone", { frame: store.frameName(this.deviceId), wall: walls.map((p) => p.name).join(", ") }), {
        tone: "green",
        action: { label: t("shows.ed.undo"), run: () => void this.restore(own) },
      });
      this.close();
    } catch (e) {
      this.error = e instanceof Error && e.message ? t("sched.ed.saveFailedWhy", { reason: errorMessage(e) }) : t("sched.ed.saveFailed");
      this.saving = false;
    }
  }
}

export function blank(): Draft {
  return {
    target_type: "frame",
    target_id: "",
    album_id: "",
    album_ids: [],
    source: "albums",
    mode: "rotate",
    replaces_place: true,
    interval_minutes: 180,
    windows: [],
    order: "shuffle",
    enabled: true,
  };
}
