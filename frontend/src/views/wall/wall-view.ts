import { html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, query, state } from "lit/decorators.js";
import { customElement } from "../../define";
import { repeat } from "lit/directives/repeat.js";
import type { FrameEntry, Place, Placement } from "../../api/contract";
import { arrivalFor, orientationFor } from "../../data/delivery";
import { SizeController } from "../../data/layout";
import { StoreController, errorMessage, renameIsNoop } from "../../data/store";
import { ActivityController } from "../../data/activity";
import { layerOf, shellQuery } from "../nav-ready";
import { currentLanguage, formatNumber, t } from "../../i18n";
import { areaChoices } from "../../data/house";
import type { ParsedRoute } from "../../nav";
import { AfElement, baseStyles, emit } from "../../styles/base";
import { SIZE } from "../../styles/sizes";
import { animate, DUR, EASE, play, prefersReducedMotion } from "../../styles/motion";
import type { MenuItem } from "../../components/af-menu";
import "../../components/af-button";
import "../../components/af-tool-group";
import "../../components/af-confirm";
import "../../components/af-empty";
import "../../components/af-filter-register";
import "../../components/af-fields";
import "../../components/af-help";
import { frameLook, homeLongest, shapeOf, slotScale } from "../../data/frame-specs";
import "../../components/af-frame";
import "../../components/af-frame-label";
import "../../components/af-icon-button";
import "../../components/af-list-item";
import "../../components/af-notice";
import "../../components/af-menu";
import "../../components/af-sheet";
import "../../components/af-thumb";
import "./strings";
import { wallViewStyles } from "./wall-view-styles";
import { wallViewStylesRows } from "./wall-view-styles-rows";
import "./wall-first";
import "./wall-panels";
import "./wall-photos";
import type { AfWallPhotos } from "./wall-photos";
import "./wall-picker";
import "./wall-present";
import "./wall-stage";
import "./wall-tabs";
import "../mobile/m-actions";
import type { ActionItem } from "../mobile/m-actions";
import { TOOLBAR_EVENT, toolbarSignature, type ToolbarSpec } from "../mobile/chrome";
import { dragOffset, stepIndex, swipeDirection } from "../mobile/logic";
import { atWallScale, clampPlacement, DEFAULT_SHAPE, fitsWall, freeSlot, inSlot, nextMounting, rectOf, turnPlacement, WALL_OBJECTS, wallMm, wallScale, type Rect, type Shape, type WallObject } from "./geometry";
import { History } from "./history";
import { preloadPlaces } from "./preload";
import type { WallAction as StageAction } from "./wall-stage";
import { addableFrames, isOverview, nameTaken, PLAIN_BACKGROUND, reorderPlan, resolvePlaceId, sortedPlaces } from "./model";
import type { AfWallPicker, WallDrag } from "./wall-picker";
import { dropTargetStyles, pictureRectOf, type DropHit, type Rect as ScreenRect } from "../../components/af-drag-ghost";
import type { AfWallStage, WallAction, WallChange } from "./wall-stage";

/** One undo step: the placements plus the mountings of the frames on them (turning changes both). */
interface WallSnapshot {
  placements: Placement[];
  mountings: Record<string, number>;
}

/** The shell listens for this to hide the bottom navigation (imported from app-shell it would form a cycle). */
const CHROME_EVENT = "af-chrome-hide";
const SAVE_DELAY_MS = 600;
/** What the scale control offers, in metres of wall across the photo. */
const SCALE_MIN_M = 0.5;
const SCALE_MAX_M = 20;
const COALESCE_MS = 800;

type SaveState = "idle" | "saving" | "saved" | "error";

/**
 * The wall: places as tabs, the wall photo with the real frames on it, a tray
 * to send images, and the same canvas as a designer in edit mode. One element serves wide, medium
 * and narrow; narrow swaps the tray for a frame row and an image picker sheet.
 */
@customElement("af-view-wall")
export class AfViewWall extends AfElement {
  static override styles = [
    baseStyles,
    dropTargetStyles,
    wallViewStyles,
    wallViewStylesRows,
  ];

  @property({ attribute: false }) route!: ParsedRoute;
  @property() basePath = "";

  @state() private shownPlace = "";
  @state() private selectedId = "";
  @state() private editing = false;
  @state() private draft: Placement[] = [];
  /** The wall's width while it is edited (millimetres per photo width): set by the scale control or a resize. */
  @state() private draftMm: number | null = null;
  /** The scale control of a shipped photo is open for a correction. */
  @state() private scaleOpen = false;
  @state() private save: SaveState = "idle";
  /** Why the last save failed; the toolbar's status carries it as its title. */
  private saveReason = "";
  @state() private canUndo = false;
  @state() private canRedo = false;
  @state() private backgroundOpen = false;
  /** The wall photo that did not load, so the notice above the stage says so. */
  @state() private photoFailed = "";
  @state() private newPlaceOpen = false;
  @state() private renameOpen = false;
  @state() private orderOpen = false;
  @state() private deleteOpen = false;
  @state() private pickerOpen = false;
  /** The narrow picker owns its sheet: once opened it stays mounted, so the sheet can animate closed. */
  private pickerMounted = false;
  @state() private presenting = false;
  @state() private dropTarget = "";
  /** A tray picture is in the air (the stage hides its hover labels meanwhile). */
  @state() private carrying = false;
  /**
   * Narrow: a picture carried out of the picker sheet onto the wall. The sheet (and the frame's sheet under it)
   * steps aside for it and stays aside through the landing until the send closes both; a cancel or a failed send
   * brings them back.
   */
  @state() private sheetAside = false;
  @state() private nameDraft = "";
  @state() private backgroundDraft = "";
  @state() private busy = false;
  /** Narrow: the place actions and the options of one frame open as bottom sheets. */
  @state() private moreOpen = false;
  @state() private frameMenuFor = "";
  /** Height the collapsed dock bar covers at the bottom right; the stage keeps clear of it. */
  @state() private dockReserve = { h: 0 };
  /** Narrow edit mode: width over height of the box the stage fills. */
  @state() private editAspect = 0;

  @query("af-wall-stage") private stageEl?: AfWallStage;
  @query("af-wall-picker.tray") private pickerEl?: AfWallPicker;
  /** The statement bar that stands in the tray's place on a wall without frames. */
  @query(".place-empty") private placeBar?: HTMLElement;
  @query(".swap") private swapEl?: HTMLElement;
  @query(".add-trigger") private addTrigger?: HTMLElement;
  @query("af-wall-photos.place-photos") private photosEl?: AfWallPhotos;

  private readonly store = new StoreController(this);
  private readonly size = new SizeController(this);
  private readonly history = new History<WallSnapshot>(50);
  private committed: Placement[] = [];
  private saveTimer = 0;
  private dirty = false;
  private saveChain: Promise<void> = Promise.resolve();
  private lastCoalesce = { key: "", at: 0 };
  private mainObserver?: ResizeObserver;
  private skipFade = false;
  private swipe?: { x: number; y: number; dx: number; v: number; lastX: number; lastT: number; active: boolean };
  private dockObserver?: ResizeObserver;
  /** Watches the tray (or the statement bar in its place): its height moves the dock's lift whenever it changes. */
  private trayObserver?: ResizeObserver;
  private observedTray: Element | null = null;
  /** The lift currently applied to the dock (`--af-selbar-lift` on `af-dock`), "" when none. */
  private dockLift = "";
  /** The dock that carries the lift: kept, since a disconnected view can no longer find it. */
  private liftedDock: HTMLElement | null = null;
  private toolbarSent = "";
  private suppressClick = false;
  private fullscreenEntered = false;

  /* ---------------------------------------------------------------- lifecycle */

  /**
   * Kept alive by the router outlet: undo keys and fullscreen belong to the
   * wall only while it is on screen; leaving ends edit mode (saved) and the presentation.
   */
  private readonly activity = new ActivityController(this, {
    activate: () => {
      window.addEventListener("keydown", this.onKey);
      document.addEventListener("fullscreenchange", this.onFullscreen);
      this.syncDockLift();
    },
    deactivate: () => {
      window.removeEventListener("keydown", this.onKey);
      document.removeEventListener("fullscreenchange", this.onFullscreen);
      if (this.editing) void this.exitEdit();
      if (this.presenting) void this.exitPresent();
      this.selectedId = "";
      // the tray's search belongs to this visit: back on the wall it starts closed
      this.pickerEl?.closeSearch();
      // the lifted dock belongs to the page on screen
      this.setDockLift("");
    },
  });

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("af-shortcut", this.onShortcut as EventListener);
    // the wall fills its layer (the scroller); measured from the layer, never from its own size
    const scroller = layerOf(this);
    if (scroller) {
      this.mainObserver = new ResizeObserver(() => this.fit(scroller));
      this.mainObserver.observe(scroller);
      this.fit(scroller);
    }
    const dock = shellQuery(this, "af-dock");
    if (dock) {
      this.dockObserver = new ResizeObserver(() => this.measureDock());
      this.dockObserver.observe(dock);
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("af-shortcut", this.onShortcut as EventListener);
    this.mainObserver?.disconnect();
    this.dockObserver?.disconnect();
    this.trayObserver?.disconnect();
    this.observedTray = null;
    this.setDockLift("");
    window.clearTimeout(this.saveTimer);
    if (this.editing) {
      void this.flush();
      emit(this, CHROME_EVENT, false);
    }
    if (document.fullscreenElement && this.fullscreenEntered) void document.exitFullscreen().catch(() => undefined);
  }

  /**
   * On wide and medium the wall fills the shell's main area above the space it keeps for the dock
   * bar (its padding); on narrow it flows and scrolls. Uses the content box, so the wall's own
   * height never feeds back into the size it reads.
   */
  private fit(main: Element): void {
    const css = getComputedStyle(main);
    const top = Number.parseFloat(css.paddingTop) || 0;
    if (this.size.value === "narrow") {
      // narrow flows and scrolls; it fills at least the screen so the edit bar sits at the bottom
      this.style.height = "";
      const offset = this.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
      const inner = main.clientHeight - offset - (Number.parseFloat(css.paddingBottom) || 0);
      this.style.setProperty("--_fill", `${Math.max(0, Math.floor(inner))}px`);
      const area = this.editing ? this.renderRoot.querySelector<HTMLElement>(".stage-area") : null;
      const aspect = area && area.clientHeight > 0 ? Math.round((area.clientWidth / area.clientHeight) * 1000) / 1000 : 0;
      if (aspect !== this.editAspect) this.editAspect = aspect;
      return;
    }
    // the dock's bottom padding is cancelled by the host's negative margin (styles), so it is not subtracted
    this.style.removeProperty("--_fill");
    this.style.height = `${Math.max(0, Math.floor(main.clientHeight - top))}px`;
  }

  /**
   * Wide and medium: how tall the collapsed dock bar is with its 24 px inset and a 16 px gap, the
   * room the stage keeps free below itself (view mode: the bar floats 16 px above the tray, so the
   * stage ends 24 px above the bar). Measured from the bar itself, not from its popover or its
   * lifted position, so opening or lifting the dock never moves the wall.
   */
  private measureDock(): void {
    const dock = shellQuery(this, "af-dock");
    const bar = dock?.shadowRoot?.querySelector<HTMLElement>(".summary");
    let h = 0;
    if (bar && !this.narrow) {
      const r = bar.getBoundingClientRect();
      if (r.width > 0) h = Math.ceil(r.height) + 24 + 16;
    }
    if (h !== this.dockReserve.h) this.dockReserve = { h };
  }

  /**
   * Wide and medium: the dock floats above the tray instead of sharing its row (WALL-1, WALL-2), so
   * the tray keeps its full width for the strip and the send reason. Folded tray (edit mode), the
   * presentation, narrow and an inactive page put the dock back at the bottom.
   */
  private syncDockLift(): void {
    const tray = !this.narrow && !this.editing && !this.presenting && this.activity.interactive ? (this.pickerEl ?? this.placeBar) : null;
    this.watchTray(this.pickerEl ?? this.placeBar ?? null);
    const h = tray?.offsetHeight ?? 0;
    // the dock sits 24 px above the bottom edge: lift it so it floats 16 px above the tray's top
    this.setDockLift(h > 0 ? `${h - 24 + 16}px` : "");
  }

  /**
   * The tray renders its own contents after this view did, and its height changes with them (library loaded,
   * place switched): measuring only on this view's updates left the dock over the send button. Re-measure on
   * every resize of the tray itself.
   */
  private watchTray(el: Element | null): void {
    if (el === this.observedTray) return;
    this.observedTray = el;
    this.trayObserver ??= new ResizeObserver(() => this.syncDockLift());
    this.trayObserver.disconnect();
    if (el) this.trayObserver.observe(el);
  }

  private setDockLift(lift: string): void {
    if (lift === this.dockLift) return;
    this.dockLift = lift;
    if (lift) {
      this.liftedDock = shellQuery<HTMLElement>(this, "af-dock");
      this.liftedDock?.style.setProperty("--af-selbar-lift", lift);
    } else {
      this.liftedDock?.style.removeProperty("--af-selbar-lift");
      this.liftedDock = null;
    }
  }

  /**
   * A page that leaves (outgoing) or is kept hidden skips an update that changes nothing of its own:
   * the phase change itself and store ticks. Rendering then would only fit the wall and measure the
   * place rule inside the click's long task; the next phase change renders the current state.
   */
  protected override shouldUpdate(changed: PropertyValues<this>): boolean {
    const phase = this.activity.phase;
    return changed.size > 0 || (phase !== "outgoing" && phase !== "hidden");
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    // a sheet that opens again (the picker, or a frame's sheet for a new choice) comes up in place, not aside
    // where the last drag out of it left it
    const reopened = (changed.has("pickerOpen" as keyof AfViewWall) && this.pickerOpen) || (changed.has("selectedId" as keyof AfViewWall) && !!this.selectedId);
    if (reopened && !this.carrying) this.sheetAside = false;
    const wanted = resolvePlaceId(this.store.value.state.places, this.route?.params[0]);
    if (!this.shownPlace) this.shownPlace = wanted;
    this.setAttribute("size", this.size.value);
    if (this.pickerOpen) this.pickerMounted = true;
  }

  protected override updated(): void {
    const scroller = layerOf(this);
    if (scroller && this.activity.renders) this.fit(scroller);
    this.measureDock();
    this.syncDockLift();
    this.sendToolbar();
    const wanted = resolvePlaceId(this.store.value.state.places, this.route?.params[0]);
    if (wanted !== this.shownPlace) void this.showPlace(wanted);
    if (this.narrow && this.activity.renders) this.preloadBackgrounds();
  }

  /** Narrow: decode the neighbours' backgrounds now and the rest on idle, so a switch never waits. */
  private preloadBackgrounds(): void {
    const store = this.store.value;
    const places = this.places;
    const urls = places.map((p) => store.background(p.background_id)?.url ?? "");
    preloadPlaces(urls, Math.max(0, places.findIndex((p) => p.id === this.shownPlace)));
  }

  /** Switch the place on stage: cross-fade on wide and medium, the stage strip slides on narrow. */
  private async showPlace(id: string): Promise<void> {
    if (this.shownPlace === id || this.switching) return;
    this.switching = true;
    try {
      await this.switchPlace(id);
    } finally {
      this.switching = false;
    }
  }

  private switching = false;

  private async switchPlace(id: string): Promise<void> {
    if (this.editing) await this.flush();
    const swap = (): void => {
      this.shownPlace = id;
      this.selectedId = "";
      this.pickerEl?.closeSearch();
      if (this.editing) this.beginDraft(id);
    };
    const el = this.swapEl;
    const slide = this.pendingSlide;
    this.pendingSlide = null;
    if (el && this.narrow && !this.skipFade && !this.editing && !prefersReducedMotion()) {
      const from = this.places.findIndex((p) => p.id === this.shownPlace);
      const to = this.places.findIndex((p) => p.id === id);
      await this.slidePlace(el, swap, slide ? { ...slide, swiped: true } : { dir: to < from ? -1 : 1, dx: 0, swiped: false });
      return;
    }
    if (!el || this.skipFade || this.narrow) {
      this.skipFade = false;
      el?.style.removeProperty("transform");
      swap();
      return;
    }
    // Overlapping cross-fade: the old place stays on screen as a still stage
    // on top, the new place renders and decodes underneath, then the old one fades away. Each stage
    // shows exactly one place, so a photo never carries another place's frames, and no frame shows
    // an empty ground.
    const bg = this.background();
    this.ghost = { placements: this.placements, slots: bg.slots, areas: bg.areas, url: bg.url, name: this.place?.name ?? "", wallMm: this.stageWallMm() };
    await this.updateComplete;
    const ghostEl = this.renderRoot.querySelector<HTMLElement & { updateComplete?: Promise<unknown> }>("af-wall-stage.ghost");
    await ghostEl?.updateComplete;
    swap();
    await this.updateComplete;
    const stage = this.stageEl as (HTMLElement & { updateComplete?: Promise<unknown> }) | undefined;
    await stage?.updateComplete;
    const img = stage?.shadowRoot?.querySelector<HTMLImageElement>(".bg.current img, .bg img");
    await Promise.race([img?.decode?.().catch(() => undefined), new Promise((ok) => setTimeout(ok, DUR.hold))]);
    const fade = ghostEl ? play(ghostEl, [{ opacity: 1 }, { opacity: 0 }], { duration: DUR.nav, easing: EASE.out, fill: "forwards" }) : null;
    await fade?.finished.catch(() => undefined);
    this.ghost = null;
  }

  /** A released swipe hands its direction and offset to the slide (narrow). */
  private pendingSlide: { dir: 1 | -1; dx: number } | null = null;

  /**
   * Narrow place switch (WALL-4): the old place stays as a still stage and the new one renders next
   * to it, then both move as one strip by the stage width: a released swipe settles over
   * --af-dur-slow, a tab tap over --af-dur-base so the switch is settled inside
   * the 340 ms mobile tab budget (a tap only starts about 70 ms later on a slow phone). No opacity change:
   * the backgrounds are decoded ahead (preloadPlaces), and the stage box keeps its 4 : 3 aspect.
   * `dx` is where a released swipe left the strip.
   */
  private async slidePlace(el: HTMLElement, swap: () => void, { dir, dx, swiped }: { dir: 1 | -1; dx: number; swiped: boolean }): Promise<void> {
    const bg = this.background();
    const width = el.clientWidth || 1;
    const out = -dir * width;
    const stage = this.stageEl as (HTMLElement & { updateComplete?: Promise<unknown> }) | undefined;
    // The new place renders into the live stage beside the strip, where the slide starts it: its
    // photo and frames settle out of view, never under the still old place (that counted as a layout
    // shift of the whole stage, CLS 0.0575). The slide takes over from this inline offset.
    stage?.style.setProperty("transform", `translateX(${dx - out}px)`);
    // the list under the stage keeps the old place's frames until it has faded out. Its fade starts on
    // the tap itself, before the new place renders: the first visible change never waits for that
    // render and the photo's decode (it came at 79 to 97 ms on a loaded phone, the budget is 100)
    this.heldRow = this.placeFrames();
    const rowFade = this.crossFadeRow();
    // the still old place and the new one render in the same update: the slide starts one frame sooner
    this.ghost = { placements: this.placements, slots: bg.slots, areas: bg.areas, url: bg.url, name: this.place?.name ?? "", wallMm: this.stageWallMm() };
    swap();
    await this.updateComplete;
    const ghostEl = this.renderRoot.querySelector<HTMLElement & { updateComplete?: Promise<unknown> }>("af-wall-stage.ghost");
    await Promise.all([ghostEl?.updateComplete, stage?.updateComplete]);
    const img = stage?.shadowRoot?.querySelector<HTMLImageElement>(".bg.current img");
    // preloaded backgrounds are ready at once; a cold one may hold the slide for one short beat
    await Promise.race([img?.decode?.().catch(() => undefined), new Promise((ok) => setTimeout(ok, DUR.hold))]);
    // the swipe moved the whole strip; from here the two stages move on their own, starting where it was
    el.style.removeProperty("transform");
    // fill backwards only, so the new stage keeps no stacking context after the slide; the old one
    // holds its end position inline, so it never snaps back over the new place before it is removed
    const opts = { duration: swiped ? DUR.slow : DUR.base, easing: EASE.out, fill: "backwards" as const };
    if (ghostEl) ghostEl.style.transform = `translateX(${out}px)`;
    const slides = [
      ghostEl ? animate(ghostEl, [{ transform: `translateX(${dx}px)` }, { transform: `translateX(${out}px)` }], opts) : null,
      stage ? animate(stage, [{ transform: `translateX(${dx - out}px)` }, { transform: "none" }], opts) : null,
    ];
    stage?.style.removeProperty("transform");
    await Promise.all([...slides, rowFade]);
    this.ghost = null;
  }

  /** Narrow: the frames the list under the stage still shows while a place switch fades it out. */
  @state() private heldRow: FrameEntry[] | null = null;

  /**
   * Narrow place switch, the list under the stage: it fades out over 100 ms as the
   * stage starts to slide, takes the new place's frames and fades in over 140 ms. Its height is held
   * at the old one meanwhile, so nothing below jumps; a taller new list simply grows.
   */
  private async crossFadeRow(): Promise<void> {
    const section = (): HTMLElement | null => this.renderRoot.querySelector<HTMLElement>("section.frames-here");
    const old = section();
    if (old) {
      old.style.minHeight = `${old.offsetHeight}px`;
      // the fade starts before the held row renders: the old cards stop taking taps right away
      old.inert = true;
    }
    const fadeOut = old ? play(old, [{ opacity: 1 }, { opacity: 0 }], { duration: DUR.fadeOut, easing: EASE.in, fill: "forwards" }) : null;
    await fadeOut?.finished.catch(() => undefined);
    this.heldRow = null;
    await this.updateComplete;
    const next = section();
    // a list that was scrolled sideways starts the new place at its first frame
    const row = next?.querySelector<HTMLElement>(".row");
    if (row) row.scrollLeft = 0;
    const fadeIn = next ? play(next, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR.fast, easing: EASE.out }) : null;
    fadeOut?.cancel();
    await fadeIn?.finished.catch(() => undefined);
    (next ?? old)?.style.removeProperty("min-height");
  }

  /** The place that is fading out during a place switch (desktop and medium). */
  @state() private ghost: { placements: Placement[]; slots: { x: number; y: number; width: number }[]; areas: readonly Rect[]; url: string; name: string; wallMm: number | null } | null = null;

  /** The wall width the live stage draws at: the place's one scale, none while it is edited (the draft carries it). */
  private stageWallMm(): number | null {
    return this.editing ? null : this.placeMm();
  }

  /** The shown place's one scale: its photo's width, or the one the user set. */
  private placeMm(): number | null {
    const place = this.place;
    return place ? wallScale(place, this.store.value.background(place.background_id)) : null;
  }

  /** The scale the wall is drawn at now: the draft's while editing. */
  private currentMm(): number | null {
    return this.editing ? (this.draftMm ?? wallMm(this.draft, this.shapeById)) : this.placeMm();
  }

  /* ---------------------------------------------------------------- data */

  private get places(): Place[] {
    return sortedPlaces(this.store.value.state.places);
  }

  private get place(): Place | undefined {
    return this.places.find((p) => p.id === this.shownPlace);
  }

  private get isAdmin(): boolean {
    return this.store.value.state.isAdmin;
  }

  private get narrow(): boolean {
    return this.size.value === "narrow";
  }

  private get placements(): Placement[] {
    return this.editing ? this.draft : (this.place?.placements ?? []);
  }

  /** Frames of the shown place that exist, in the order they hang (left to right). */
  private placeFrames(): FrameEntry[] {
    const store = this.store.value;
    return [...this.placements]
      .sort((a, b) => a.x - b.x || a.y - b.y)
      .map((p) => store.frame(p.device_id))
      .filter((f): f is FrameEntry => !!f);
  }

  private background(): { url: string; slots: { x: number; y: number; width: number }[]; objects: readonly WallObject[]; areas: readonly Rect[] } {
    const bg = this.place ? this.store.value.background(this.place.background_id) : undefined;
    return { url: bg?.url ?? "", slots: bg?.default_slots ?? [], objects: (bg && WALL_OBJECTS[bg.id]) ?? [], areas: bg?.free_areas ?? [] };
  }

  /** The frame the tray sends to: the selected one, or the only one on the wall. */
  private target(): string {
    if (this.selectedId) return this.selectedId;
    const frames = this.place ? this.placeFrames() : this.store.value.state.frames;
    return frames.length === 1 ? (frames[0]?.info.device_id ?? "") : "";
  }

  private targetOrientation(): "portrait" | "landscape" {
    const id = this.target();
    const entry = this.store.value.frame(id);
    if (!entry) return "portrait";
    return orientationFor(entry.info.mounting);
  }

  private navigate(href: string): void {
    emit(this, "af-navigate", href);
  }

  /* ---------------------------------------------------------------- keyboard, shortcuts */

  private onShortcut = (e: CustomEvent<string>): void => {
    if (this.presenting) return;
    if (e.detail === "e" && this.isAdmin && this.place) void (this.editing ? this.exitEdit() : this.enterEdit());
    else if (e.detail === "f" && this.places.length) void this.present();
    else if (e.detail === "/" && !this.editing) this.pickerEl?.focusSearch();
  };

  private onKey = (e: KeyboardEvent): void => {
    if (this.presenting || !this.activity.interactive) return;
    const typing = e.composedPath().some((n) => n instanceof HTMLElement && (n.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(n.tagName)));
    if (typing) return;
    if (this.editing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if (e.key === "Escape" && !e.defaultPrevented && this.selectedId && !this.anyDialogOpen()) {
      this.selectedId = "";
    }
  };

  private anyDialogOpen(): boolean {
    return this.backgroundOpen || this.newPlaceOpen || this.renameOpen || this.orderOpen || this.deleteOpen || this.pickerOpen;
  }

  /* ---------------------------------------------------------------- selection */

  private onSelect = (e: CustomEvent<string>): void => {
    if (this.suppressClick) return;
    const id = e.detail;
    this.selectedId = id;
  };

  private selectFromRow(id: string): void {
    this.selectedId = this.selectedId === id ? "" : id;
  }

  /* ---------------------------------------------------------------- edit mode */

  private beginDraft(placeId: string): void {
    const place = this.places.find((p) => p.id === placeId);
    // a legacy wall or a frame resized in its settings: the draft starts on the wall's one scale
    const mm = place ? wallScale(place, this.store.value.background(place.background_id)) : null;
    const bg = place ? this.store.value.background(place.background_id) : undefined;
    this.draft = atWallScale(structuredClone(place?.placements ?? []), this.shapeById, mm, false, bg?.free_areas ?? []);
    this.draftMm = mm ?? wallMm(this.draft, this.shapeById);
    this.scaleOpen = false;
    this.committed = this.draft;
    this.history.clear();
    this.syncHistory();
    this.save = "idle";
    this.dirty = false;
  }

  private syncHistory(): void {
    this.canUndo = this.history.canUndo;
    this.canRedo = this.history.canRedo;
  }

  private async enterEdit(): Promise<void> {
    if (!this.isAdmin || !this.place || this.editing) return;
    this.selectedId = "";
    this.beginDraft(this.shownPlace);
    // a picture still in the air goes home: the tray folds away
    this.pickerEl?.finishDrag();
    this.editing = true;
    emit(this, CHROME_EVENT, true);
    await this.updateComplete;
    this.stageEl?.focusFrame();
  }

  private async exitEdit(): Promise<void> {
    if (!this.editing) return;
    await this.flush();
    this.editing = false;
    this.selectedId = "";
    emit(this, CHROME_EVENT, false);
  }

  private onChange = (e: CustomEvent<WallChange>): void => {
    const { placements, commit, coalesce } = e.detail;
    this.draft = placements;
    this.followScale();
    if (!commit) return;
    this.commit(coalesce);
  };

  /** Close one change: it becomes one undo step (key presses on one frame within a moment join one). */
  private commit(coalesce?: string): void {
    const now = Date.now();
    const joined = !!coalesce && coalesce === this.lastCoalesce.key && now - this.lastCoalesce.at < COALESCE_MS;
    this.lastCoalesce = { key: coalesce ?? "", at: now };
    if (!joined) this.history.record(this.snapshot(this.committed));
    this.committed = this.draft;
    this.syncHistory();
    this.scheduleSave();
  }

  private undo = (): void => {
    const prev = this.history.undo(this.snapshot(this.draft));
    if (!prev) return;
    this.restore(prev);
    this.lastCoalesce = { key: "", at: 0 };
  };

  private redo = (): void => {
    const next = this.history.redo(this.snapshot(this.draft));
    if (!next) return;
    this.restore(next);
  };

  /** The placements plus the current mounting of every frame on them. */
  private snapshot(placements: Placement[]): WallSnapshot {
    const mountings: Record<string, number> = {};
    for (const p of placements) {
      const entry = this.store.value.frame(p.device_id);
      if (entry) mountings[p.device_id] = entry.info.mounting;
    }
    return { placements, mountings };
  }

  private restore(snap: WallSnapshot): void {
    this.draft = snap.placements;
    this.committed = snap.placements;
    this.followScale();
    for (const [id, mounting] of Object.entries(snap.mountings)) {
      if (this.store.value.frame(id)?.info.mounting !== mounting) void this.setMounting(id, mounting);
    }
    this.syncHistory();
    this.scheduleSave();
  }

  /** Orientation is a setting of the frame itself; turning it on the wall changes that setting. */
  private async setMounting(id: string, mounting: number): Promise<void> {
    try {
      await this.store.value.actions.updateFrame(id, { mounting });
    } catch (err) {
      this.store.value.toast(t("wall.saveError", { reason: errorMessage(err) }), { tone: "red" });
    }
  }

  private scheduleSave(): void {
    this.dirty = true;
    this.save = "saving";
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.flush(), SAVE_DELAY_MS);
  }

  /** Save now (optimistic through the store); several calls queue up behind each other. */
  private flush(): Promise<void> {
    window.clearTimeout(this.saveTimer);
    this.saveChain = this.saveChain.then(async () => {
      if (!this.dirty || !this.place) return;
      this.dirty = false;
      const placeId = this.shownPlace;
      this.save = "saving";
      try {
        await this.store.value.actions.setPlacements(placeId, this.draft, this.draftMm ?? undefined);
        if (!this.dirty) this.save = "saved";
      } catch (err) {
        this.dirty = true;
        this.save = "error";
        // the toolbar says it once, with the retry beside it; a second toast would repeat it
        this.saveReason = errorMessage(err);
      }
    });
    return this.saveChain;
  }

  private retrySave = (): void => {
    this.dirty = true;
    void this.flush();
  };

  /** A corner drag or an undo may have changed the draft's scale: the control follows it. */
  private followScale(): void {
    const drawn = wallMm(this.draft, this.shapeById);
    if (drawn && (!this.draftMm || Math.abs(drawn / this.draftMm - 1) >= 0.005)) this.draftMm = drawn;
  }

  /** The scale control: the wall in the photo is `metres` wide; every frame keeps its centre at its real size. */
  private setWallWidth(metres: number): void {
    if (!Number.isFinite(metres) || metres <= 0) return;
    const mm = Math.round(Math.min(SCALE_MAX_M, Math.max(SCALE_MIN_M, metres)) * 10) * 100;
    if (mm === this.draftMm) return;
    this.draftMm = mm;
    this.draft = atWallScale(this.draft, this.shapeById, mm, true, this.background().areas);
    this.commit("scale");
    this.hintNoRoom(this.draft.map((p) => p.device_id));
  }

  private onAction = (e: CustomEvent<{ action: WallAction; id: string }>): void => {
    const { action, id } = e.detail;
    if (action === "pick") {
      this.selectedId = id;
      if (this.narrow) this.pickerOpen = true;
      else void this.updateComplete.then(() => this.pickerEl?.focusSearch());
      return;
    }
    if (action === "details") {
      this.navigate(`${this.basePath}/frames/${encodeURIComponent(id)}`);
      return;
    }
    if (!this.isAdmin) return;
    if (action === "move") {
      void this.enterEdit().then(() => (this.selectedId = id));
      return;
    }
    // in view mode the wall changes straight away: a draft of the shown place, saved at once
    const live = !this.editing;
    if (live) this.beginDraft(this.shownPlace);
    const p = this.draft.find((x) => x.device_id === id);
    const entry = this.store.value.frame(id);
    if (!p || !entry) return;
    const m = entry.info.mounting;
    if (action === "rotate") {
      const next = nextMounting(m);
      const others = this.draft.filter((x) => x.device_id !== id).map((x) => rectOf(x, this.shapeById(x.device_id) ?? DEFAULT_SHAPE));
      this.draft = this.draft.map((x) => (x.device_id === id ? turnPlacement(x, shapeOf(entry.info), shapeOf(entry.info, next), others, this.background().areas) : x));
      // Record the step while the store still holds the old mounting, then turn the frame.
      this.commit();
      this.hintNoRoom([id], (x) => (x === id ? shapeOf(entry.info, next) : this.shapeById(x)));
      void this.setMounting(id, next);
    } else if (action === "slot") {
      const slot = freeSlot(this.background().slots, this.draft.filter((x) => x.device_id !== id), this.background().objects);
      this.draft = this.draft.map((x) => (x.device_id === id ? inSlot(x, slot, this.draft, this.shapeById, this.currentMm(), this.background().areas) : x));
      this.commit();
      this.hintNoRoom([id]);
    } else {
      const placeId = this.shownPlace;
      this.draft = this.draft.filter((x) => x.device_id !== id);
      this.selectedId = "";
      this.commit();
      // the toast undoes this removal, not whatever changed last: a later change would otherwise be undone instead
      this.store.value.toast(t("wall.removed", { frame: entry.info.name, place: this.place?.name ?? "" }), {
        action: { label: t("action.undo"), run: () => void this.restoreRemoved(placeId, p) },
      });
    }
    if (live) void this.flush();
  };

  /** The undo of a removal toast: `p` hangs on its place again where it hung, whatever changed since. */
  private async restoreRemoved(placeId: string, p: Placement): Promise<void> {
    if (this.editing && this.shownPlace === placeId) {
      if (this.draft.some((x) => x.device_id === p.device_id)) return;
      this.draft = [...this.draft, p];
      this.commit();
      return;
    }
    const place = this.places.find((x) => x.id === placeId);
    if (!place || place.placements.some((x) => x.device_id === p.device_id)) return;
    try {
      await this.store.value.actions.setPlacements(placeId, [...place.placements, p], wallScale(place, this.store.value.background(place.background_id)) ?? undefined);
    } catch (err) {
      this.store.value.toast(t("wall.saveError", { reason: errorMessage(err) }), { tone: "red" });
    }
  }

  private readonly shapeById = (id: string): Shape | undefined => {
    const info = this.store.value.frame(id)?.info;
    return info ? shapeOf(info) : undefined;
  };

  /**
   * After the wall placed frames by itself: say so when one of `ids` found no free wall (it then hangs where it covers
   * the least, see geometry.freeSpot), so the user drags it where it belongs. `shape` gives the shapes when the store
   * still holds a turned frame's old mounting.
   */
  private hintNoRoom(ids: readonly string[], shape: (id: string) => Shape | undefined = this.shapeById): void {
    const box = (p: Placement): Rect => rectOf(p, shape(p.device_id) ?? DEFAULT_SHAPE);
    const id = ids.find((one) => {
      const p = this.draft.find((x) => x.device_id === one);
      return p && !fitsWall(box(p), this.background().areas, this.draft.filter((x) => x !== p).map(box));
    });
    const name = id ? this.store.value.frame(id)?.info.name : undefined;
    if (name) this.store.value.toast(t("wall.noRoom", { frame: name }));
  }

  private addFrame(deviceId: string): void {
    const entry = this.store.value.frame(deviceId);
    if (!entry || this.draft.some((p) => p.device_id === deviceId)) return;
    const slot = freeSlot(this.background().slots, this.draft, this.background().objects);
    const placement = inSlot({ device_id: deviceId, x: slot.x, y: slot.y, width: slot.width, rotation: 0 }, slot, this.draft, this.shapeById, this.currentMm(), this.background().areas);
    this.draft = [...this.draft, placement];
    this.commit();
    this.hintNoRoom([deviceId]);
    this.selectedId = deviceId;
  }

  private addItems(): MenuItem[] {
    const store = this.store.value;
    const { unplaced, others } = addableFrames(store.state.frames, store.state.places, this.shownPlace);
    const items: MenuItem[] = [...unplaced, ...others]
      .filter((f) => !this.draft.some((p) => p.device_id === f.info.device_id))
      .map((f) => ({ id: f.info.device_id, label: f.info.name }));
    return items.length ? items : [{ id: "", label: t("wall.addFrameNone"), disabled: true }];
  }

  /* ---------------------------------------------------------------- places */

  private goToPlace(id: string): void {
    this.navigate(`${this.basePath}/wall/${encodeURIComponent(id)}`);
  }

  private async submitRename(): Promise<void> {
    const place = this.place;
    const name = this.nameDraft.trim();
    if (!place || !name || nameTaken(name, this.places, place.id)) return;
    // nothing changed (or the default place got its own default back): close without a request
    if (renameIsNoop(place, name)) {
      this.renameOpen = false;
      return;
    }
    this.busy = true;
    try {
      await this.store.value.actions.updatePlace(place.id, { name });
      this.renameOpen = false;
    } catch (err) {
      this.store.value.toast(t("wall.placeError", { reason: errorMessage(err) }), { tone: "red" });
    } finally {
      this.busy = false;
    }
  }

  private async submitNewPlace(): Promise<void> {
    const name = this.nameDraft.trim();
    if (!name || nameTaken(name, this.places)) return;
    // the chosen own photo may have been deleted meanwhile: then the first wall; the plain wall has no photo to lose
    const kept = this.backgroundDraft === PLAIN_BACKGROUND || this.store.value.background(this.backgroundDraft);
    const background = (kept ? this.backgroundDraft : "") || this.store.value.state.backgrounds[0]?.id;
    if (!background) return;
    this.busy = true;
    try {
      const place = await this.store.value.actions.createPlace(name, background);
      this.newPlaceOpen = false;
      this.goToPlace(place.id);
      if (this.isAdmin) {
        this.skipFade = true;
        await this.updateComplete;
        await this.enterEdit();
      }
    } catch (err) {
      this.store.value.toast(t("wall.placeError", { reason: errorMessage(err) }), { tone: "red" });
    } finally {
      this.busy = false;
    }
  }

  private async chooseBackground(id: string): Promise<void> {
    const place = this.place;
    if (!place || id === place.background_id) {
      this.backgroundOpen = false;
      return;
    }
    this.backgroundOpen = false;
    try {
      await this.store.value.actions.updatePlace(place.id, { background_id: id });
    } catch (err) {
      this.store.value.toast(t("wall.placeError", { reason: errorMessage(err) }), { tone: "red" });
    }
  }

  private async movePlace(id: string, dir: -1 | 1): Promise<void> {
    this.busy = true;
    try {
      for (const step of reorderPlan(this.places, id, dir)) {
        await this.store.value.actions.updatePlace(step.id, { order: step.order });
      }
    } catch (err) {
      this.store.value.toast(t("wall.placeError", { reason: errorMessage(err) }), { tone: "red" });
    } finally {
      this.busy = false;
    }
  }

  private async deletePlace(): Promise<void> {
    const place = this.place;
    if (!place) return;
    this.busy = true;
    try {
      if (this.editing) {
        this.dirty = false;
        await this.exitEdit();
      }
      const next = this.places.find((p) => p.id !== place.id)?.id;
      await this.store.value.actions.deletePlace(place.id);
      this.deleteOpen = false;
      this.skipFade = true;
      this.navigate(next ? `${this.basePath}/wall/${encodeURIComponent(next)}` : `${this.basePath}/wall`);
    } catch (err) {
      this.store.value.toast(t("wall.placeError", { reason: errorMessage(err) }), { tone: "red" });
    } finally {
      this.busy = false;
    }
  }

  private onMore = (e: CustomEvent<{ id: string }>): void => {
    const place = this.place;
    if (!place) return;
    switch (e.detail.id) {
      case "rename":
        this.nameDraft = place.name;
        this.renameOpen = true;
        break;
      case "background":
        this.backgroundOpen = true;
        break;
      case "photo-upload":
        this.photosEl?.pick();
        break;
      case "photo-edit":
        this.photosEl?.edit(place.background_id);
        break;
      case "order":
        this.orderOpen = true;
        break;
      case "delete":
        this.deleteOpen = true;
        break;
    }
  };

  /** Whether the shown place hangs on an own photo (its "…" menu then edits it). */
  private ownPhoto(): boolean {
    const bg = this.place ? this.store.value.background(this.place.background_id) : undefined;
    return !!bg && !bg.shipped;
  }

  /** The place menu; the overview keeps its name and stays, so it offers neither rename nor delete. */
  private moreItems(): MenuItem[] {
    const overview = isOverview(this.place);
    return [
      ...(overview ? [] : [{ id: "rename", label: t("wall.rename") }]),
      { id: "background", label: t("wall.changeBackground") },
      ...(this.ownPhoto() ? [{ id: "photo-edit", label: t("wall.photo.menuEdit") }] : []),
      { id: "photo-upload", label: t("wall.photo.menuUpload") },
      ...(this.places.length > 1 ? [{ id: "order", label: t("wall.reorder") }] : []),
      ...(overview ? [] : [{ id: "delete", label: t("wall.delete"), destructive: true }]),
    ];
  }

  /* ---------------------------------------------------------------- narrow: toolbar and sheets */

  /**
   * Narrow: edit, present and the place actions live in the shell's toolbar so the place register gets the full width under it.
   */
  private toolbarSpec(): ToolbarSpec | null {
    if (!this.narrow || this.presenting) return null;
    const actions: ToolbarSpec["actions"] = [];
    const hasPlace = !!this.place;
    if (this.isAdmin && hasPlace) {
      actions.push({ id: "edit", icon: "edit", label: t("wall.edit"), pressed: this.editing, onSelect: () => void (this.editing ? this.exitEdit() : this.enterEdit()) });
    }
    if (this.places.length && !this.editing) actions.push({ id: "present", icon: "fullscreen", label: t("wall.present"), onSelect: () => void this.present() });
    if (this.isAdmin && hasPlace && !this.editing) actions.push({ id: "more", icon: "more", label: t("wall.more"), onSelect: () => (this.moreOpen = true) });
    return { actions };
  }

  private sendToolbar(): void {
    const spec = this.toolbarSpec();
    const signature = toolbarSignature(spec);
    if (signature === this.toolbarSent) return;
    this.toolbarSent = signature;
    emit(this, TOOLBAR_EVENT, spec);
  }

  private moreActions(): ActionItem[] {
    const icons: Record<string, string> = { rename: "pencil", background: "camera", "photo-edit": "crop", "photo-upload": "upload", order: "menu", delete: "trash" };
    return this.moreItems().map((m) => ({ id: m.id, label: m.label, icon: icons[m.id], destructive: m.destructive }));
  }

  private frameActions(): ActionItem[] {
    const items = this.stageEl?.frameMenu() ?? [];
    return items.map((m) => ({ id: m.id, label: m.label, icon: m.icon, destructive: m.destructive }));
  }

  /* ---------------------------------------------------------------- presentation */

  private async present(): Promise<void> {
    this.selectedId = "";
    this.presenting = true;
    await this.updateComplete;
    const el = this.renderRoot.querySelector<HTMLElement>("af-wall-present");
    try {
      await el?.requestFullscreen?.();
      this.fullscreenEntered = !!document.fullscreenElement;
    } catch {
      /* no Fullscreen API (iOS Safari): the fixed full-viewport layer is the presentation */
    }
  }

  private async exitPresent(): Promise<void> {
    const el = this.renderRoot.querySelector<HTMLElement>("af-wall-present");
    if (el && !prefersReducedMotion()) await animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: DUR.exit, easing: EASE.in });
    this.presenting = false;
    if (document.fullscreenElement && this.fullscreenEntered) await document.exitFullscreen().catch(() => undefined);
    this.fullscreenEntered = false;
  }

  private onFullscreen = (): void => {
    // the browser's own Esc leaves fullscreen: leave the presentation with it
    if (this.presenting && this.fullscreenEntered && !document.fullscreenElement) {
      this.fullscreenEntered = false;
      this.presenting = false;
    }
  };

  /* ---------------------------------------------------------------- image drag onto a frame */

  private onDrag = (e: CustomEvent<WallDrag>): void => {
    const d = e.detail;
    const stage = this.stageEl;
    // the tray on wide and medium, the picker sheet on narrow: the drag comes from the picker that sent it
    const picker = (e.currentTarget as AfWallPicker | null) ?? this.pickerEl;
    const fromSheet = picker?.getAttribute("layout") === "grid";
    this.carrying = (d.phase === "move" || d.phase === "start") && !this.editing;
    if (fromSheet) this.sheetAside = this.carrying || (d.phase === "drop" && !this.editing);
    if (!stage || this.editing) return;
    if (this.carrying) this.dropTarget = this.frameUnder(d.x, d.y)?.id ?? "";
    else {
      const target = d.phase === "drop" ? (this.frameUnder(d.x, d.y)?.id ?? null) : null;
      this.dropTarget = "";
      if (!picker) return;
      if (!target) {
        if (fromSheet) this.sheetAside = false;
        return;
      }
      // the drag engine drops the picture into the frame's picture area; the send is the same as a click on send.
      // From the sheet a sent picture closes it (wall-sent); a failed send brings the sheet back.
      void picker.send(d.imageId, target).then((sent) => {
        if (!sent && fromSheet) this.sheetAside = false;
      });
    }
  };

  /**
   * The frame under a screen point and its picture area: on the wall's photo, or (narrow) a card of the frame row
   * under it, whose frames are drawn larger than the wall's and take a picture from the picker sheet as well.
   */
  private frameUnder(x: number, y: number): { id: string; shape: ScreenRect | null } | null {
    const stage = this.stageEl;
    const id = stage?.frameAt(x, y);
    if (stage && id) return { id, shape: stage.pictureRect(id) };
    if (!this.narrow) return null;
    for (const card of this.renderRoot.querySelectorAll<HTMLElement>(".frames-here .card[data-id]")) {
      const r = card.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { id: card.dataset.id ?? "", shape: pictureRectOf(card.querySelector("af-frame")) };
    }
    return null;
  }

  /** The frame under a dragged picture: its picture area, and a note when it is offline (the job waits). */
  private dropHit = (x: number, y: number): DropHit | null => {
    if (!this.stageEl || this.editing || this.presenting) return null;
    const under = this.frameUnder(x, y);
    if (!under?.id) return null;
    const { id, shape } = under;
    const store = this.store.value;
    const offline = store.frame(id)?.status?.online === false;
    return { id, accepts: true, shape, land: shape, reason: offline ? t("targets.noteOffline", { name: store.frameName(id) }) : undefined };
  };

  /* ---------------------------------------------------------------- narrow: swipe between places */

  private onSwipeDown = (e: PointerEvent): void => {
    if (!this.narrow || this.editing || e.pointerType !== "touch" || this.places.length < 2) return;
    this.swipe = { x: e.clientX, y: e.clientY, dx: 0, v: 0, lastX: e.clientX, lastT: e.timeStamp, active: false };
  };

  private onSwipeMove = (e: PointerEvent): void => {
    const s = this.swipe;
    const el = this.swapEl;
    if (!s || !el) return;
    const dx = e.clientX - s.x;
    if (!s.active) {
      if (Math.abs(e.clientY - s.y) > 10 && Math.abs(e.clientY - s.y) > Math.abs(dx)) {
        this.swipe = undefined;
        return;
      }
      if (Math.abs(dx) < 8) return;
      s.active = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    s.v = (e.clientX - s.lastX) / Math.max(1, e.timeStamp - s.lastT);
    s.lastX = e.clientX;
    s.lastT = e.timeStamp;
    const index = this.places.findIndex((p) => p.id === this.shownPlace);
    s.dx = dragOffset(dx, index > 0, index < this.places.length - 1);
    el.style.transform = `translateX(${s.dx}px)`;
  };

  /** Release: a far or fast swipe goes to the neighbour, anything else settles back. */
  private onSwipeEnd = async (e: PointerEvent): Promise<void> => {
    const s = this.swipe;
    const el = this.swapEl;
    this.swipe = undefined;
    if (!s || !el || !s.active) return;
    (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    this.suppressClick = true;
    window.setTimeout(() => (this.suppressClick = false), 0);
    const width = el.clientWidth || 1;
    const index = this.places.findIndex((p) => p.id === this.shownPlace);
    const dir = swipeDirection(s.dx, s.v, width);
    const next = this.places[stepIndex(index, dir, this.places.length)];
    const reduced = prefersReducedMotion();
    if (next && dir !== 0 && next.id !== this.shownPlace) {
      // the strip carries on from the finger to the next place (slidePlace); reduced motion cuts
      this.pendingSlide = { dir: dir === 1 ? 1 : -1, dx: s.dx };
      this.goToPlace(next.id);
      await this.showPlace(next.id);
    } else {
      if (!reduced) await animate(el, [{ transform: `translateX(${s.dx}px)` }, { transform: "none" }], { duration: DUR.base, easing: EASE.out });
      el.style.transform = "";
    }
  };

  /* ---------------------------------------------------------------- render */

  private renderSave(): TemplateResult | typeof nothing {
    if (this.save === "idle") return nothing;
    const text = this.save === "saving" ? t("wall.saving") : this.save === "error" ? t("wall.saveFailed") : t("wall.saved");
    return html`<span class="save ${this.save}" role="status" title=${this.save === "error" ? t("wall.saveError", { reason: this.saveReason }) : nothing} aria-live="polite">
      <span class="swatch" aria-hidden="true"></span>${text}
      ${this.save === "error" ? html`<af-button variant="link" size="sm" @click=${this.retrySave}>${t("wall.saveRetry")}</af-button>` : nothing}
    </span>`;
  }

  /** "Rahmen hinzufügen"; the overview already holds every frame, so it has nothing to add. */
  private renderAdd(): TemplateResult | typeof nothing {
    if (isOverview(this.place)) return nothing;
    const compact = this.size.value !== "wide";
    return html`<af-menu .items=${this.addItems()} label=${t("wall.addFrame")} @af-select=${(e: CustomEvent<{ id: string }>) => e.detail.id && this.addFrame(e.detail.id)}>
      ${compact
        ? html`<af-icon-button class="add-trigger" slot="trigger" icon="plus" label=${t("wall.addFrame")}></af-icon-button>`
        : html`<af-button class="add-trigger" slot="trigger" variant="quiet" icon="plus">${t("wall.addFrame")}</af-button>`}
    </af-menu>`;
  }

  /** The edit hint, one piece per sentence so a tight line wraps between sentences instead of cutting words. */
  private renderHint(cls: string): TemplateResult {
    const text = t("wall.hint");
    return html`<p class="hint ${cls}" role="note" title=${text}>${text.split(/(?<=\.)\s+/).map((s) => html`<span>${s}</span>`)}</p>`;
  }

  /**
   * How wide the wall in the photo is, the one scale of every frame on it (admins edit, so only they see it). A shipped
   * photo shows its estimate as a quiet button that opens the same field to correct it; an own photo shows the field.
   */
  private renderScale(): TemplateResult | typeof nothing {
    const mm = this.currentMm();
    if (!this.isAdmin || !this.place || !mm) return nothing;
    const metres = Math.round(mm / 100) / 10;
    // a shipped photo and a measured own photo bring their width: the control first shows it as a quiet estimate
    const known = !!this.store.value.background(this.place.background_id)?.width_mm;
    if (known && !this.scaleOpen) {
      const about = t("wall.scaleAbout", { m: formatNumber(metres, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) });
      return html`<div class="scale"><af-button variant="quiet" size="sm" title=${t("wall.scale")} @click=${() => (this.scaleOpen = true)}>${about}</af-button></div>`;
    }
    return html`<div class="scale">
      <span class="scale-label">${t("wall.scale")}</span>
      <af-field
        variant="value"
        chars="4"
        type="decimal"
        stepper
        unit="m"
        aria-name=${t("wall.scale")}
        .min=${SCALE_MIN_M}
        .max=${SCALE_MAX_M}
        .step=${0.1}
        .value=${String(metres)}
        @af-input=${(e: CustomEvent<string>) => this.setWallWidth(Number(e.detail))}
      ></af-field>
    </div>`;
  }

  private renderEditTools(): TemplateResult {
    const compact = this.size.value !== "wide";
    return html`<div class="edit-tools">
      ${this.renderScale()}
      <af-tool-group label=${t("wall.edit")}>
        ${this.renderAdd()}
        ${compact
          ? html`<af-icon-button icon="camera" label=${t("wall.background")} @click=${() => (this.backgroundOpen = true)}></af-icon-button>`
          : html`<af-button variant="quiet" @click=${() => (this.backgroundOpen = true)}>${t("wall.background")}</af-button>`}
      </af-tool-group>
      <af-tool-group label=${t("wall.history")}>
        <af-icon-button icon="undo" label=${t("wall.undo")} shortcut="⌘Z" ?disabled=${!this.canUndo} @click=${this.undo}></af-icon-button>
        <af-icon-button class="redo" icon="redo" label=${t("wall.redo")} shortcut="⇧⌘Z" ?disabled=${!this.canRedo} @click=${this.redo}></af-icon-button>
      </af-tool-group>
      ${this.renderSave()}
      <af-help topic="help.wall.edit" about=${t("wall.edit")}></af-help>
      <af-button @click=${() => void this.exitEdit()}>${t("wall.done")}</af-button>
    </div>`;
  }

  private renderTools(): TemplateResult {
    const hasPlace = !!this.place;
    if (!this.places.length && !(this.isAdmin && hasPlace)) return html`<div class="tools"></div>`;
    return html`<div class="tools"><af-tool-group label=${t("wall.tools")}>
      ${this.isAdmin && hasPlace
        ? html`<af-icon-button toggle icon="edit" ?pressed=${this.editing} label=${t("wall.edit")} shortcut="E" @click=${() => void (this.editing ? this.exitEdit() : this.enterEdit())}></af-icon-button>`
        : nothing}
      ${this.places.length
        ? html`<af-icon-button icon="fullscreen" label=${t("wall.present")} shortcut="F" @click=${() => void this.present()}></af-icon-button>`
        : nothing}
      ${this.isAdmin && hasPlace
        ? html`<af-menu .items=${this.moreItems()} label=${t("wall.more")} @af-select=${this.onMore}>
            <af-icon-button slot="trigger" icon="more" label=${t("wall.more")}></af-icon-button>
          </af-menu>`
        : nothing}
    </af-tool-group></div>`;
  }

  private renderBar(): TemplateResult {
    const store = this.store.value;
    const placeTab = (p: Place) => ({ id: p.id, label: p.name, count: p.placements.filter((x) => store.frame(x.device_id)).length });
    // one row: the walls, in their order. Rooms in Home Assistant do not regroup them: a
    // wall is a picture of a real wall the owner named, and its frames may stand in several rooms.
    const tabs = this.places.map(placeTab);
    const current = resolvePlaceId(store.state.places, this.route?.params[0]);
    // narrow: "+" stays pinned beside the tabs in edit mode too (a new place leaves the edit first)
    const addPlace = this.isAdmin && (!this.editing || this.narrow);
    return html`<div class="bar ${this.editing && !this.narrow ? "editing" : ""}">
      <div class="places">
        ${tabs.length
          ? html`<af-wall-tabs label=${t("wall.places")} .tabs=${tabs} value=${current} @af-change=${(e: CustomEvent<string>) => this.goToPlace(e.detail)}>
              ${addPlace && !this.narrow ? this.renderAddPlace() : nothing}
            </af-wall-tabs>${addPlace && this.narrow ? this.renderAddPlace() : nothing}`
          : this.isAdmin
            ? this.renderAddPlace()
            : nothing}
        ${this.editing ? nothing : html`<af-help topic="help.wall.places" about=${t("wall.places")}></af-help>`}
      </div>
      ${this.narrow ? nothing : this.editing ? this.renderEditTools() : this.renderTools()}
    </div>`;
  }

  private renderAddPlace(): TemplateResult {
    return this.narrow
      ? html`<span class="add-place pinned"><af-icon-button icon="plus" label=${t("wall.newPlace")} @click=${() => void this.openNewPlace()}></af-icon-button></span>`
      : html`<af-button class="add-place" variant="quiet" size="sm" icon="plus" @click=${() => void this.openNewPlace()}>${t("wall.addPlace")}</af-button>`;
  }

  /**
   * One tap fills the name with a Home Assistant room no place is named after yet; nothing when HA has none. Each room
   * is a button (pressed while it is the name), so the rooms read as something to tap, not as plain text.
   */
  private renderAreaChoices(): TemplateResult | typeof nothing {
    const groups = areaChoices(this.store.value.state.home, this.places);
    if (!groups.length) return nothing;
    const headings = groups.length > 1 || !!groups[0]?.floor;
    const chosen = this.nameDraft.trim().toLocaleLowerCase();
    return html`<div class="areas-group" role="group" aria-labelledby="areas-label">
      <span class="group-hint" id="areas-label">${t("wall.areasLabel")}</span>
      ${groups.map(
        (g) => html`${headings ? html`<span class="floor">${g.floor?.name ?? t("wall.areasOther")}</span>` : nothing}
          <div class="areas">
            ${g.areas.map(
              (a) => {
                const on = a.name.trim().toLocaleLowerCase() === chosen;
                return html`<af-button size="sm" icon=${on ? "check" : "plus-small"} toggle ?pressed=${on} @click=${() => (this.nameDraft = a.name)}>${a.name}</af-button>`;
              },
            )}
          </div>`,
      )}
    </div>`;
  }

  private async openNewPlace(): Promise<void> {
    // the draft of the wall being edited is saved before a new place takes over
    if (this.editing) await this.exitEdit();
    this.nameDraft = "";
    this.backgroundDraft = this.store.value.state.backgrounds[0]?.id ?? "";
    this.newPlaceOpen = true;
  }

  /** Narrow send path: open the image picker for the selected frame, or the first one. */
  private pickFromRow(frames: FrameEntry[]): void {
    if (!this.selectedId) this.selectedId = frames[0]?.info.device_id ?? "";
    this.pickerOpen = true;
  }

  private renderRow(frames: FrameEntry[], plain: boolean): TemplateResult {
    return html`<section class="frames-here ${plain ? "plain-wall" : ""}" aria-labelledby="row-head" ?inert=${!plain && !!this.heldRow}>
      <div class="row-head">
        <h2 id="row-head">${t(plain ? "wall.framesAll" : "wall.framesHere")} <af-help topic="help.wall.send"></af-help></h2>
        <af-button size="sm" icon="library" @click=${() => this.pickFromRow(frames)}>${t("wall.pickTitle")}</af-button>
      </div>
      <div class="row">
        ${repeat(
          frames,
          // keyed: another place's frames get their own cards, so no card cross-fades one frame's picture into another's
          (f) => f.info.device_id,
          (f) => html`<af-thumb
            class="card"
            data-id=${f.info.device_id}
            data-drop=${this.dropTarget === f.info.device_id ? "over" : nothing}
            bare
            pressed
            ?selected=${this.selectedId === f.info.device_id}
            @click=${() => this.selectFromRow(f.info.device_id)}
          >
            <span class="frame-wrap" slot="media">${this.renderCardFrame(f)}</span>
            <af-frame-label slot="caption" device-id=${f.info.device_id}></af-frame-label>
          </af-thumb>`,
        )}
      </div>
    </section>`;
  }

  private renderCardFrame(f: FrameEntry): TemplateResult {
    const store = this.store.value;
    const delivery = store.activeDelivery(f.info.device_id);
    const online = f.status?.online;
    const imageState = !f.status ? "loading" : online === false ? "offline" : f.current_url ? "idle" : "empty";
    return html`<af-frame
      shadow
      ?selected=${this.selectedId === f.info.device_id}
      orientation=${orientationFor(f.info.mounting)}
      .scale=${slotScale(frameLook(f.info), SIZE.frameMini, homeLongest(store.state.frames))}
      gen=${frameLook(f.info).gen}
      size=${frameLook(f.info).size}
      color=${frameLook(f.info).color}
      src=${f.current_url ?? ""}
      avg-color=${f.avg_color ?? ""}
      alt=${f.current_title ?? ""}
      .mat=${f.info.mat_percent}
      state=${imageState}
      hairline=${delivery ? "var(--af-text-2)" : ""}
      .arrival=${arrivalFor(store.lastDelivery(f.info.device_id), f.confirm_stats, Date.now())}
    ></af-frame>`;
  }

  private renderEmpty(): TemplateResult {
    const store = this.store.value;
    const frames = store.state.frames;
    if (frames.length === 0) {
      // nothing to hang yet: say where frames come from and how to get help (no buttons without admin rights)
      return html`<div class="empty-wrap wide"><af-empty headline=${t("term.noFrames")} text=${t("wall.noFramesText")}>
        <!-- the buttons go straight into af-empty's actions row: on a phone af-empty stacks them full width like every page empty -->
        ${this.isAdmin ? html`<af-button variant="primary" trailing-icon="external" href="/config/integrations/integration/artframe_studio">${t("wall.checkIntegration")}</af-button>` : nothing}
        ${this.isAdmin ? html`<af-help slot="help" text topic="help.setup.noFrames">${t("wall.setupHelp")}</af-help>` : html`<af-help slot="help" text topic="help.wall"></af-help>`}
      </af-empty></div>`;
    }
    // frames and no wall: only an admin gets here (everyone else sees the plain row, renderEmptyPlain)
    return html`<af-wall-first></af-wall-first>`;
  }

  private renderStage(frames: FrameEntry[]): TemplateResult {
    const place = this.place;
    const bg = this.background();
    const narrow = this.narrow;
    return html`${bg.url && bg.url === this.photoFailed ? this.renderPhotoMissing() : nothing}<div
      class="swap"
      @pointerdown=${this.onSwipeDown}
      @pointermove=${this.onSwipeMove}
      @pointerup=${this.onSwipeEnd}
      @pointercancel=${this.onSwipeEnd}
    >
      <af-wall-stage
        ?fill=${!narrow}
        ?touch=${narrow}
        .crop=${narrow && !this.editing}
        .zoom=${narrow && this.editing}
        .aspect=${narrow && this.editing && this.editAspect ? this.editAspect : 4 / 3}
        .labels=${!this.presenting}
        .editing=${this.editing}
        .slots=${bg.slots}
        .areas=${bg.areas}
        .placements=${this.placements}
        .wallMm=${this.stageWallMm()}
        .interactive=${true}
        .removable=${!isOverview(place)}
        selected=${this.selectedId}
        drop-target=${this.dropTarget}
        .carrying=${this.carrying}
        background=${bg.url}
        place-name=${place?.name ?? ""}
        @wall-photo-failed=${(e: CustomEvent<string>) => (this.photoFailed = e.detail)}
        @wall-select=${this.onSelect}
        @wall-change=${this.onChange}
        @wall-action=${this.onAction}
        @wall-menu=${(e: CustomEvent<string>) => (this.frameMenuFor = e.detail)}
      ></af-wall-stage>
      ${this.ghost
        ? html`<af-wall-stage
            class="ghost"
            aria-hidden="true"
            inert
            ?fill=${!narrow}
            .crop=${narrow}
            .aspect=${4 / 3}
            .labels=${false}
            .slots=${this.ghost.slots}
            .areas=${this.ghost.areas}
            .placements=${this.ghost.placements}
            .wallMm=${this.ghost.wallMm}
            .interactive=${false}
            background=${this.ghost.url}
            place-name=${this.ghost.name}
          ></af-wall-stage>`
        : nothing}
      ${!bg.url && this.isAdmin && !this.editing
        ? html`<div class="corner"><af-button variant="secondary" size="sm" icon="camera" @click=${() => (this.backgroundOpen = true)}>${t("wall.chooseBackground")}</af-button></div>`
        : nothing}
    </div>`;
  }

  /** The wall photo does not load: the notice sits above the stage, the frames hang on the plain ground below it. */
  private renderPhotoMissing(): TemplateResult {
    return html`<af-notice class="photo-note" tone="danger" text=${t("wall.photoMissing")}>
      ${this.isAdmin ? html`<af-button variant="secondary" size="sm" icon="camera" @click=${() => (this.backgroundOpen = true)}>${t("wall.choosePhoto")}</af-button>` : nothing}
    </af-notice>`;
  }

  /** A wall without frames: a statement bar in the tray's place (same height), never in the stage column. */
  private renderPlaceEmpty(): TemplateResult {
    return html`<div class="place-empty">
      <p class="say"><strong>${t("wall.placeEmpty")}</strong><span>${t("wall.placeEmptyText")}</span></p>
      ${this.isAdmin && !isOverview(this.place)
        ? html`<af-button variant="primary" icon="plus" @click=${async () => {
            await this.enterEdit();
            await this.updateComplete;
            this.addTrigger?.click();
          }}>${t("wall.placeEmptyAction")}</af-button>`
        : nothing}
    </div>`;
  }

  /** The wall exists, shows no frames and is not being edited: the statement replaces the tray. */
  private get showsPlaceEmpty(): boolean {
    return !!this.place && !this.editing && this.placeFrames().length === 0;
  }

  private renderTray(): TemplateResult {
    if (this.showsPlaceEmpty) return this.renderPlaceEmpty();
    // stays mounted while editing (no refetch, keeps its scroll), folded away and inert
    return html`<div class="tray-wrap ${this.editing ? "folded" : ""}" ?inert=${this.editing}>
      <div class="clip">
        <af-wall-picker
          class="tray"
          frame-id=${this.target()}
          orientation=${this.targetOrientation()}
          ?no-wall=${!this.place}
          .dropAt=${this.dropHit}
          @wall-drag=${this.onDrag}
          @wall-schedule=${() => this.navigate(`${this.basePath}/schedules`)}
        ></af-wall-picker>
      </div>
    </div>`;
  }

  private renderEditBar(): TemplateResult {
    return html`<p class="hint" role="note">${t("wall.hintTouch")}</p>
      ${this.renderScale()}
      <div class="edit-bar" role="toolbar" aria-label=${t("wall.edit")}>
        <af-tool-group label=${t("wall.edit")}>
          ${this.renderAdd()}
          <af-icon-button icon="camera" label=${t("wall.background")} @click=${() => (this.backgroundOpen = true)}></af-icon-button>
        </af-tool-group>
        <af-tool-group label=${t("wall.history")}>
          <af-icon-button icon="undo" label=${t("wall.undo")} ?disabled=${!this.canUndo} @click=${this.undo}></af-icon-button>
          <af-icon-button icon="redo" label=${t("wall.redo")} ?disabled=${!this.canRedo} @click=${this.redo}></af-icon-button>
        </af-tool-group>
        <span class="grow">${this.renderSave()}</span>
        <af-help topic="help.wall.edit" about=${t("wall.edit")}></af-help>
        <af-button @click=${() => void this.exitEdit()}>${t("wall.done")}</af-button>
      </div>`;
  }

  private renderSheets(): TemplateResult {
    const place = this.place;
    const store = this.store.value;
    const narrow = this.narrow;
    const selected = this.selectedId ? store.frame(this.selectedId) : undefined;
    const sheetOpen = !!selected && !this.editing && !this.presenting;
    const taken = this.nameDraft.trim() !== "" && nameTaken(this.nameDraft, this.places, this.renameOpen ? place?.id : "");
    const nameField = html`<af-field
      label=${t("wall.name")}
      placeholder=${t("wall.namePlaceholder")}
      .value=${this.nameDraft}
      ?error=${taken}
      helper=${taken ? t("wall.nameTaken") : ""}
      @af-input=${(e: CustomEvent<string>) => (this.nameDraft = e.detail)}
      @keydown=${(e: KeyboardEvent) => {
        if (e.key === "Enter") void (this.renameOpen ? this.submitRename() : this.submitNewPlace());
      }}
    ></af-field>`;
    const nameOk = this.nameDraft.trim() !== "" && !taken;
    return html`
      <af-sheet heading=${selected?.info.name ?? ""} ?open=${sheetOpen} ?aside=${this.sheetAside} @af-close=${() => (this.selectedId = "")}>
        ${selected
          ? html`<af-wall-frame-detail
              device-id=${selected.info.device_id}
              base-path=${this.basePath}
              ?narrow=${narrow}
              ?can-pick=${narrow}
              ?can-remove=${!isOverview(place) && this.placements.some((p) => p.device_id === selected.info.device_id)}
              @wall-action=${this.onAction}
              @wall-pick=${() => (this.pickerOpen = true)}
            ></af-wall-frame-detail>`
          : nothing}
      </af-sheet>

      ${narrow && (this.pickerOpen || this.pickerMounted)
        ? html`<af-wall-picker
            layout="grid"
            ?open=${this.pickerOpen}
            ?aside=${this.sheetAside}
            ?no-wall=${!this.place}
            frame-id=${this.target()}
            orientation=${this.targetOrientation()}
            .dropAt=${this.dropHit}
            .dragHost=${this.renderRoot}
            @wall-drag=${this.onDrag}
            @wall-close=${() => (this.pickerOpen = false)}
            @wall-schedule=${() => this.navigate(`${this.basePath}/schedules`)}
            @wall-sent=${() => {
              this.pickerOpen = false;
              this.selectedId = "";
            }}
          ></af-wall-picker>`
        : nothing}

      ${narrow
        ? html`<af-m-actions
              heading=${place?.name ?? t("wall.title")}
              ?open=${this.moreOpen}
              .items=${this.moreActions()}
              @af-close=${() => (this.moreOpen = false)}
              @af-action=${(e: CustomEvent<{ id: string }>) => {
                this.moreOpen = false;
                this.onMore(e);
              }}
            ></af-m-actions>
            <af-m-actions
              heading=${this.frameMenuFor ? t("wall.frameOptions", { frame: store.frameName(this.frameMenuFor) }) : ""}
              ?open=${!!this.frameMenuFor}
              .items=${this.frameMenuFor ? this.frameActions() : []}
              @af-close=${() => (this.frameMenuFor = "")}
              @af-action=${(e: CustomEvent<{ id: string }>) => {
                const id = this.frameMenuFor;
                this.frameMenuFor = "";
                this.onAction(new CustomEvent("wall-action", { detail: { action: e.detail.id as StageAction, id } }));
              }}
            ></af-m-actions>`
        : nothing}

      <af-sheet heading=${t("wall.backgroundTitle")} ?open=${this.backgroundOpen} .dockable=${false} @af-close=${() => (this.backgroundOpen = false)}>
        <af-help slot="header-actions" topic="help.wall.background" about=${t("wall.backgroundTitle")}></af-help>
        <af-wall-backgrounds
          label=${t("wall.backgroundTitle")}
          ?manage=${this.isAdmin}
          .backgrounds=${store.state.backgrounds}
          plain
          value=${place?.background_id ?? ""}
          @af-change=${(e: CustomEvent<string>) => void this.chooseBackground(e.detail)}
        ></af-wall-backgrounds>
      </af-sheet>

      <af-dialog heading=${t("wall.renameTitle")} ?open=${this.renameOpen} @af-close=${() => (this.renameOpen = false)}>
        ${this.renameOpen ? nameField : nothing}
        <af-button slot="footer" variant="quiet" @click=${() => (this.renameOpen = false)}>${t("action.cancel")}</af-button>
        <af-button slot="footer" variant="primary" ?disabled=${!nameOk || (!!place && renameIsNoop(place, this.nameDraft))} ?loading=${this.busy} @click=${() => void this.submitRename()}>${t("action.save")}</af-button>
      </af-dialog>

      <af-dialog heading=${t("wall.newPlace")} ?open=${this.newPlaceOpen} @af-close=${() => (this.newPlaceOpen = false)}>
        ${this.newPlaceOpen
          ? html`<div class="new-place">
              ${nameField} ${this.renderAreaChoices()}
              <div role="group" aria-labelledby="photo-label" aria-describedby="photo-hint">
                <span class="group-label" id="photo-label">${t("wall.photoLabel")}</span>
                <span class="group-hint" id="photo-hint">${t("wall.photoHint")}</span>
                <af-wall-backgrounds
                  label=${t("wall.photoLabel")}
                  ?manage=${this.isAdmin}
                  .backgrounds=${store.state.backgrounds}
                  plain
                  value=${this.backgroundDraft}
                  @af-change=${(e: CustomEvent<string>) => (this.backgroundDraft = e.detail)}
                ></af-wall-backgrounds>
              </div>
            </div>`
          : nothing}
        <af-button slot="footer" variant="quiet" @click=${() => (this.newPlaceOpen = false)}>${t("action.cancel")}</af-button>
        <af-button slot="footer" variant="primary" ?disabled=${!nameOk} ?loading=${this.busy} @click=${() => void this.submitNewPlace()}>${t("wall.create")}</af-button>
      </af-dialog>

      <af-dialog heading=${t("wall.reorderTitle")} ?open=${this.orderOpen} @af-close=${() => (this.orderOpen = false)}>
        <ul class="names">
          ${this.places.map(
            (p, i) => html`<li>
              <span>${p.name}</span>
              <af-icon-button icon="next" style="rotate:-90deg" label=${t("wall.moveUp", { name: p.name })} ?disabled=${i === 0 || this.busy} @click=${() => void this.movePlace(p.id, -1)}></af-icon-button>
              <af-icon-button icon="next" style="rotate:90deg" label=${t("wall.moveDown", { name: p.name })} ?disabled=${i === this.places.length - 1 || this.busy} @click=${() => void this.movePlace(p.id, 1)}></af-icon-button>
            </li>`,
          )}
        </ul>
        <af-button slot="footer" @click=${() => (this.orderOpen = false)}>${t("wall.done")}</af-button>
      </af-dialog>

      ${this.isAdmin ? html`<af-wall-photos class="place-photos" @wall-photo-ready=${(e: CustomEvent<string>) => void this.chooseBackground(e.detail)}></af-wall-photos>` : nothing}

      <af-confirm
        ?open=${this.deleteOpen}
        heading=${t("wall.deleteTitle", { name: place?.name ?? "" })}
        text=${t("wall.deleteText")}
        confirm-label=${t("wall.delete")}
        ?busy=${this.busy}
        @af-cancel=${() => (this.deleteOpen = false)}
        @af-confirm=${() => void this.deletePlace()}
      ></af-confirm>
    `;
  }

  private renderBody(): TemplateResult {
    const store = this.store.value;
    const place = this.place;
    const noPlaceFrames = !place ? store.state.frames : [];
    const frames = this.placeFrames();
    if (!place) {
      // no places: the empty state carries the next step (set up frames, or create the first place),
      // so there is no place bar; non-admins get a plain row so sending still works
      const showRow = noPlaceFrames.length > 0 && !this.isAdmin;
      return html`<div class="page">
        <div class="body">${showRow ? html`<div class="empty-wrap wide top">${this.renderEmptyPlain(noPlaceFrames)}</div>` : this.renderEmpty()}</div>
        ${showRow && !this.narrow ? this.renderTray() : nothing}
      </div>`;
    }
    if (this.narrow) {
      // during a place switch the list keeps the old place's frames until its fade out ends
      const rowFrames = this.heldRow ?? frames;
      return html`<div class="page ${this.editing ? "editing" : ""}">
        ${this.renderBar()}
        <div class="stage-area">${this.renderStage(frames)}</div>
        ${this.editing ? this.renderEditBar() : rowFrames.length ? this.renderRow(rowFrames, false) : this.showsPlaceEmpty ? this.renderPlaceEmpty() : nothing}
      </div>`;
    }
    // the collapsed dock bar floats over the stage's bottom right (above the tray, or at the bottom
    // while editing): the stage ends above it in both modes, so no frame or label hides under it
    // before the first delivery there is no bar to measure: the same strip is kept free from the start (the bar is
    // space-12 high, plus its 24 px inset and 16 px gap), so the stage never jumps when the dock appears
    const keepClear = `padding-bottom:max(var(--af-space-6), ${this.dockReserve.h > 0 ? `${this.dockReserve.h}px` : "calc(var(--af-space-12) + 40px)"})`;
    return html`<div class="page">
      ${this.renderBar()}
      <div class="stage-area" style=${keepClear}>
        ${this.editing ? this.renderHint("stage-hint") : nothing}
        ${this.renderStage(frames)}
      </div>
      ${this.renderTray()}
    </div>`;
  }

  private renderEmptyPlain(frames: FrameEntry[]): TemplateResult {
    return html`<af-empty headline=${t("wall.emptyTitle")} text=${t("wall.emptyNonAdmin")}>
        <af-button @click=${() => this.navigate(`${this.basePath}/frames`)}>${t("wall.toFrames")}</af-button>
      </af-empty>${this.renderRow(frames, true)}`;
  }

  override render(): TemplateResult {
    const present = this.presenting
      ? html`<af-wall-present
          .places=${this.places}
          .backgrounds=${this.store.value.state.backgrounds}
          .index=${Math.max(0, this.places.findIndex((p) => p.id === this.shownPlace))}
          @wall-present-exit=${() => void this.exitPresent()}
          @wall-present-change=${(e: CustomEvent<{ index: number }>) => {
            const next = this.places[e.detail.index];
            if (next) {
              this.skipFade = true;
              this.goToPlace(next.id);
            }
          }}
        ></af-wall-present>`
      : nothing;
    return html`<h1 class="sr-only">${t("wall.title")}</h1>${this.renderBody()}${this.renderSheets()}${present}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-view-wall": AfViewWall;
  }
}
