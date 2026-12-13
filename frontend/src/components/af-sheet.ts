import { html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, query, state } from "lit/decorators.js";
import { customElement } from "../define";
import { DOCK_EVENT, MODAL_EVENT, SizeController } from "../data/layout";
import { t } from "../i18n";
import { AfElement, baseStyles, emit } from "../styles/base";
import { deepActiveElement, deepFocusables } from "../styles/focus";
import { animate, DUR, EASE, exitDuration, prefersReducedMotion, SCALE, SHIFT } from "../styles/motion";
import { BANNER_EVENT, bannerBottom, bannerTopInSight } from "./af-banner";
import { sheetStyles } from "./af-sheet-styles";
import "./af-icon-button";
import { hasTopLayer, panelBox, TOP_LAYER_EVENT, topLayers, type Box } from "./top-layer";

type Mode = "side" | "docked" | "bottom" | "dialog";

/** Every open sheet, in opening order: the last one is on top. */
const openSheets: AfSheet[] = [];

/** True when `node` sits inside `host`, across shadow roots and slots. */
function within(host: Element, node: Node | null): boolean {
  for (let n: Node | null = node; n; n = (n as Element).assignedSlot ?? n.parentNode ?? (n as ShadowRoot).host ?? null) {
    if (n === host) return true;
  }
  return false;
}

/**
 * Where focus goes back when a sheet closes: the opener, or, when the opener is gone (a menu item, a
 * hover action), the first control that is still there in the opener's own component (the menu's
 * trigger, the tile). `path` holds the opener's ancestors as they were when the sheet opened.
 */
export function returnTarget(opener: HTMLElement | null, path: readonly ParentNode[]): HTMLElement | null {
  if (!opener || opener.isConnected) return opener;
  for (const node of path) {
    if (!(node as Node).isConnected) continue;
    const first = deepFocusables(node)[0];
    if (first) return first;
    // never search past the component that still holds the opener's place: a control elsewhere is no way back
    if (node instanceof ShadowRoot) break;
  }
  return null;
}

/** The ancestors of `el` across shadow roots, nearest first (the panel's own root ends the list). */
function ancestors(el: Element | null): ParentNode[] {
  const out: ParentNode[] = [];
  for (let n: Node | null = el?.parentNode ?? null; n; n = n instanceof ShadowRoot ? n.host : n.parentNode) {
    out.push(n as ParentNode);
    if (n instanceof ShadowRoot && !(n.host.getRootNode() instanceof ShadowRoot)) break;
  }
  return out;
}

/** The nearest sheet around `node` (across shadow roots and slots), other than `self`. */
function enclosingSheet(node: Node | null, self: AfSheet): AfSheet | null {
  for (let n: Node | null = node; n; n = (n as Element).assignedSlot ?? n.parentNode ?? (n as ShadowRoot).host ?? null) {
    if (n instanceof AfSheet && n !== self) return n;
  }
  return null;
}

/**
 * Resolves once the newest animation of `el` runs on screen: its start waits for the compositor
 * (`ready`, later than the next frame on a busy device), then one more frame is drawn with it.
 */
async function onScreen(el: Element): Promise<void> {
  const anim = typeof el.getAnimations === "function" ? el.getAnimations().at(-1) : undefined;
  await anim?.ready.catch(() => undefined);
  const frame = (ok: () => void): unknown => (typeof requestAnimationFrame === "function" ? requestAnimationFrame(() => ok()) : setTimeout(ok, 16));
  await new Promise<void>((ok) => frame(() => frame(ok)));
}

/** The main pointer is a finger (phones and tablets): a focused text field would open the keyboard. */
function touchFirst(): boolean {
  return typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
}

/** Focus on `el` opens the on-screen keyboard: a text input, a text area or editable text. */
export function raisesKeyboard(el: HTMLElement): boolean {
  if (el instanceof HTMLTextAreaElement || el.isContentEditable) return true;
  if (!(el instanceof HTMLInputElement)) return false;
  return !["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"].includes(el.type);
}

/** One Escape for all sheets: it closes the topmost one, never one underneath. */
function onWindowKey(e: KeyboardEvent): void {
  if (e.key !== "Escape" || e.defaultPrevented) return;
  const top = openSheets.at(-1);
  if (!top) return;
  // a docked sheet sits beside the page; Escape on the page itself does not close it
  if (top.isDocked && !within(top, e.composedPath()[0] as Node)) return;
  e.stopPropagation();
  top.requestClose();
}

/**
 * Sheet and dialog. Side sheet on wide and medium (docked without scrim on
 * wide), bottom sheet with drag-to-dismiss on narrow, centred dialog with `variant="dialog"`
 * (a bottom sheet as tall as its content on narrow). The host controls `open` and listens for `af-close`.
 */
@customElement("af-sheet")
export class AfSheet extends AfElement {
  static override styles = [
    baseStyles,
    sheetStyles,
  ];

  @property({ type: Boolean, reflect: true }) open = false;
  @property() heading = "";
  /** Start with focus on the title instead of the first control (long forms and pickers). */
  @property({ type: Boolean, attribute: "focus-title" }) focusTitle = false;
  @property({ reflect: true }) variant: "sheet" | "dialog" = "sheet";
  /**
   * Bottom sheet height on narrow. Unset: as tall as the content (up to full), so a short form is
   * never cut while the screen above it is only scrim. `peek` stops at half height and is dragged
   * up to full; `full` takes the whole height; `fit` keeps a sized dialog at its content height on narrow.
   */
  @property({ reflect: true }) detent: "" | "peek" | "fit" | "full" = "";
  /**
   * Step aside while something is carried out of the sheet onto the page under it (a picture dragged from the
   * wall's picker onto a frame): the panel leaves the screen and the scrim clears, the sheet stays open. Closed
   * while aside, it goes without its exit animation (it is already out of sight).
   */
  @property({ type: Boolean, reflect: true }) aside = false;
  /** On wide a side sheet docks next to the content; set false to always overlay with a scrim. */
  @property({ type: Boolean }) dockable = true;
  /** Dialog width step: sm 420, md 560, lg 720, xl 960 x 720. Set it for a framed dialog. */
  @property({ reflect: true, attribute: "size" }) dialogSize: "" | "sm" | "md" | "lg" | "xl" = "";
  /** One meta line under the title (framed dialogs, and any sheet that sets it). */
  @property() sub = "";
  @state() private fadeTop = false;
  @state() private fadeBottom = false;
  @query(".body") private bodyEl?: HTMLElement;
  private bodyObserver?: ResizeObserver;

  @state() private rendered = false;
  /** The panel's box in the viewport and the banner edge inside it, while open. */
  @state() private box: Box | null = null;
  @state() private bannerEdge = 0;
  /** Where the banner band starts inside the panel's box (the scrim leaves the band undimmed). */
  @state() private bannerStart = 0;
  @query(".layer") private layerEl?: HTMLElement;
  @state() private hasFooter = false;
  @query(".panel") private panel?: HTMLElement;
  @query(".scrim") private scrim?: HTMLElement;
  @query("h2") private titleEl?: HTMLElement;

  private readonly size = new SizeController(this);
  private returnFocus: HTMLElement | null = null;
  private returnPath: ParentNode[] = [];
  /** Another sheet lay above this one when it closed. */
  private coveredOnClose = false;
  private lastDock = 0;
  private modalCounted = false;
  /** The entrance has finished (the modal count waits for it). */
  private entered = false;
  private closing = false;

  constructor() {
    super();
    // A sheet inside another sheet's content (the import's album menu on a phone) closes alone: its
    // af-close bubbles, and without this stop the host of the sheet around it closed that one too.
    // Registered before any host listener, so it runs first on this element.
    this.addEventListener("af-close", (e) => {
      const origin = e.composedPath()[0];
      if (origin !== this && origin instanceof AfSheet) e.stopImmediatePropagation();
    });
  }

  private get mode(): Mode {
    const size = this.size.value;
    if (size === "narrow") return "bottom";
    if (this.variant === "dialog") return "dialog";
    return size === "wide" && this.dockable ? "docked" : "side";
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("open") && this.open) {
      this.rendered = true;
      this.closing = false;
    }
    if (this.rendered) this.placing();
  }

  protected override async updated(changed: PropertyValues<this>): Promise<void> {
    // into the top layer before the first paint, so the sheet never shows trapped inside the page
    const layer = this.layerEl;
    if (layer && hasTopLayer(layer) && !layer.matches(":popover-open")) {
      layer.showPopover();
      topLayers.add(layer);
      window.dispatchEvent(new Event(TOP_LAYER_EVENT));
    }
    if (changed.has("open")) {
      if (this.open) await this.opened();
      else if (changed.get("open") === true) await this.closed();
    }
    if (changed.has("detent") && this.open && changed.get("detent") !== undefined) void this.settleDetent();
    // keep dock inset in sync when the mode changes while open
    if (this.open) this.announce();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.bodyObserver?.disconnect();
    this.unplace();
    this.unstack();
    this.release();
  }

  /* ---------------------------------------------------------------- placement over the panel */

  private placeObserver?: ResizeObserver;
  private placed = false;

  /** Measure the panel's box and the banner edge; the layer follows both while it is shown. */
  private readonly place = (): void => {
    const box = panelBox(this);
    const prev = this.box;
    if (!prev || prev.top !== box.top || prev.left !== box.left || prev.width !== box.width || prev.height !== box.height) this.box = box;
    const edge = Math.max(0, Math.min(box.height, bannerBottom() - box.top));
    if (edge !== this.bannerEdge) this.bannerEdge = edge;
    const start = edge ? this.bannerBand(edge, box) : 0;
    if (start !== this.bannerStart) this.bannerStart = start;
  };

  /**
   * Where the undimmed banner band starts inside the panel's box; `edge` (no band) when no banner is
   * in sight. The sheets' own scrims leave the hit test for that moment.
   */
  private bannerBand(edge: number, box: Box): number {
    for (const l of topLayers) l.style.setProperty("--_hit", "none");
    try {
      const top = bannerTopInSight();
      return top === null ? edge : Math.max(0, Math.min(edge, top - box.top));
    } finally {
      for (const l of topLayers) l.style.removeProperty("--_hit");
    }
  }

  private placing(): void {
    if (this.placed || !this.rendered) return;
    this.placed = true;
    this.place();
    window.addEventListener("resize", this.place);
    window.addEventListener("scroll", this.place, { capture: true, passive: true });
    window.addEventListener(BANNER_EVENT, this.place);
    this.placeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(this.place) : undefined;
    let host: Node = this;
    for (let root = host.getRootNode(); root instanceof ShadowRoot; root = root.host.getRootNode()) host = root.host;
    if (host !== this) this.placeObserver?.observe(host as Element);
  }

  private unplace(): void {
    if (this.layerEl) topLayers.delete(this.layerEl);
    window.removeEventListener("resize", this.place);
    window.removeEventListener("scroll", this.place, { capture: true });
    window.removeEventListener(BANNER_EVENT, this.place);
    this.placeObserver?.disconnect();
    this.placeObserver = undefined;
    this.placed = false;
  }

  private get framed(): boolean {
    return this.variant === "dialog" && this.dialogSize !== "";
  }

  /** Show the fades only on the side that has more content to scroll to. */
  private measureFades = (): void => {
    const b = this.bodyEl;
    if (!b || !this.framed) return;
    this.fadeTop = b.scrollTop > 2;
    this.fadeBottom = b.scrollHeight - b.clientHeight - b.scrollTop > 2;
  };

  private observeBody(): void {
    const b = this.bodyEl;
    if (!b || !this.framed || typeof ResizeObserver !== "function") return;
    this.bodyObserver?.disconnect();
    this.bodyObserver = new ResizeObserver(this.measureFades);
    this.bodyObserver.observe(b);
    for (const el of b.querySelector("slot")?.assignedElements() ?? []) this.bodyObserver.observe(el);
    this.measureFades();
  }

  /**
   * Tell the shell about the open sheet. The modal count (it hides the bottom navigation and locks
   * the page) waits until the entrance has finished: the page never shifts or loses its navigation
   * before the sheet shows, and the relayout it costs never stalls the slide.
   */
  private announce(): void {
    const modal = this.mode !== "docked";
    if (modal && !this.modalCounted && this.open && this.entered) {
      this.modalCounted = true;
      emit(this, MODAL_EVENT, 1);
    }
    const docked = this.mode === "docked" && this.open;
    if (!docked && !this.lastDock) return;
    // A screen may widen its side sheet with --af-side-sheet; the content makes room for that width.
    const width = Number.parseFloat(getComputedStyle(this).getPropertyValue("--af-side-sheet")) || 420;
    // the docked panel floats one gap off the panel edge: the page makes room for both
    const gap = (this.layerEl && Number.parseFloat(getComputedStyle(this.layerEl).getPropertyValue("--_gap"))) || 24;
    const dock = docked ? width + gap : 0;
    if (dock !== this.lastDock) {
      this.lastDock = dock;
      emit(this, DOCK_EVENT, dock);
    }
  }

  private release(): void {
    this.releaseModal();
    this.releaseDock();
  }

  /** The shell may bring its navigation back: called once the exit shows on screen. */
  private releaseModal(): void {
    this.entered = false;
    if (this.modalCounted) {
      this.modalCounted = false;
      emit(this, MODAL_EVENT, -1);
    }
  }

  private releaseDock(): void {
    if (this.lastDock) {
      this.lastDock = 0;
      emit(this, DOCK_EVENT, 0);
    }
  }

  /** The sheet sits docked beside the page (wide), not modal. */
  get isDocked(): boolean {
    return this.mode === "docked";
  }

  private async opened(): Promise<void> {
    this.returnFocus = deepActiveElement();
    this.returnPath = ancestors(this.returnFocus);
    // Opened from a sheet that closes in the same moment ("Aus Medien" in the add sheet opens the
    // import): that sheet may have left the stack before this one joined it, so take over where its
    // focus goes back to now. Its own control vanishes with it.
    const from = enclosingSheet(this.returnFocus, this);
    if (from && !from.open && from.returnFocus) {
      this.returnFocus = from.returnFocus;
      this.returnPath = from.returnPath;
    }
    if (!openSheets.includes(this)) openSheets.push(this);
    if (openSheets.length === 1) window.addEventListener("keydown", onWindowKey);
    await this.updateComplete;
    const panel = this.panel;
    if (!panel) return;
    const mode = this.mode;
    // the slide starts in this frame; measuring and the shell's reaction come after it
    // backwards, not both: a finished entrance leaves no transform on the panel
    const dur = DUR.slow;
    void animate(this.scrim ?? panel, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base, easing: EASE.out, fill: "backwards" });
    const entrance =
      mode === "bottom"
        ? animate(panel, [{ transform: "translateY(100%)" }, { transform: "none" }], { duration: dur, fill: "backwards" })
        : mode === "dialog"
          ? animate(panel, [{ opacity: 0, transform: `scale(${SCALE.dialog})` }, { opacity: 1, transform: "none" }], { duration: DUR.base, fill: "backwards" })
          : animate(panel, [{ opacity: 0, transform: `translateX(${SHIFT.push}px)` }, { opacity: 1, transform: "none" }], { duration: dur, fill: "backwards" });
    this.announce();
    this.observeBody();
    this.focusFirst();
    // the shell's reaction (navigation gone, page locked) costs a relayout: never inside the slide
    await entrance;
    if (!this.open || this.closing || this.entered) return;
    this.entered = true;
    this.announce();
  }

  /** Leave the stack. A sheet opened from this one inherits where focus goes back to. */
  private unstack(): void {
    const i = openSheets.indexOf(this);
    if (i < 0) return;
    this.coveredOnClose = i < openSheets.length - 1;
    openSheets.splice(i, 1);
    if (!openSheets.length) window.removeEventListener("keydown", onWindowKey);
    for (const other of openSheets) {
      if (other.returnFocus && (within(this, other.returnFocus) || !other.returnFocus.isConnected)) {
        other.returnFocus = this.returnFocus;
        other.returnPath = this.returnPath;
      }
    }
  }

  private async closed(): Promise<void> {
    this.closing = true;
    this.unstack();
    const panel = this.panel;
    const mode = this.mode;
    // the page gets its room back at once; the navigation returns once the sheet is gone
    this.releaseDock();
    // a drag dismiss already threw the panel out: closing must not bring it back to play the exit again
    const thrown = this.thrown;
    this.thrown = false;
    if (panel && !thrown && !this.aside) {
      const dur = mode === "dialog" ? DUR.exit : DUR.exitSheet;
      const out =
        mode === "bottom"
          ? [{ transform: "none" }, { transform: "translateY(100%)" }]
          : mode === "dialog"
            ? [{ opacity: 1 }, { opacity: 0, transform: `scale(${SCALE.dialog})` }]
            : [{ opacity: 1 }, { opacity: 0, transform: `translateX(${SHIFT.push}px)` }];
      void animate(this.scrim ?? panel, [{ opacity: 1 }, { opacity: 0 }], { duration: dur, easing: EASE.in });
      const exit = animate(panel, out, { duration: prefersReducedMotion() ? DUR.exit : dur, easing: EASE.in });
      // the navigation comes back while the sheet leaves, never in the exit's first frame
      void onScreen(panel).then(() => !this.open && this.releaseModal());
      await exit;
    }
    if (thrown && panel) {
      panel.style.transform = "";
      if (this.scrim) this.scrim.style.opacity = "";
    }
    if (!this.open) this.releaseModal();
    if (!this.open && this.closing) {
      this.rendered = false;
      this.unplace();
      this.closing = false;
      const back = returnTarget(this.returnFocus, this.returnPath);
      this.returnFocus = null;
      this.returnPath = [];
      // another sheet opened from this one owns the focus now: never pull it back behind that sheet
      if (back?.isConnected && !this.coveredOnClose) back.focus({ preventScroll: true });
    }
  }

  private focusFirst(): void {
    const panel = this.panel;
    if (!panel) return;
    if (this.focusTitle) {
      this.titleEl?.focus({ preventScroll: true });
      return;
    }
    // a control marked `autofocus` wins (the safe action of a confirmation), body first, footer second
    const slots = [...panel.querySelectorAll<HTMLSlotElement>("slot")];
    const all = slots.flatMap((s) => deepFocusables(s));
    const marked = all.find((el) => el.hasAttribute("autofocus") || (el.getRootNode() as ShadowRoot).host?.hasAttribute("autofocus"));
    const body = panel.querySelector<HTMLSlotElement>("slot:not([name])");
    // On a phone or a tablet the sheet starts on its heading: focusing a field would raise the
    // keyboard over the form. A marked button still takes the focus there (it raises no keyboard).
    const touch = this.mode === "bottom" || touchFirst();
    const first = touch ? (marked && !raisesKeyboard(marked) ? marked : undefined) : (marked ?? (body ? deepFocusables(body)[0] : undefined));
    if (first) first.focus({ preventScroll: true });
    else this.titleEl?.focus({ preventScroll: true });
  }

  readonly requestClose = (): void => {
    emit(this, "af-close");
  };

  private onKeydown(e: KeyboardEvent): void {
    if (e.key !== "Tab" || this.mode === "docked") return;
    const panel = this.panel;
    if (!panel) return;
    const items = deepFocusables(panel);
    if (!items.length) return;
    const active = deepActiveElement();
    const idx = active ? items.indexOf(active) : -1;
    const next = e.shiftKey ? (idx <= 0 ? items.length - 1 : idx - 1) : idx === items.length - 1 ? 0 : idx + 1;
    e.preventDefault();
    items[next]?.focus();
  }

  /* ---------------------------------------------------------------- bottom sheet drag */

  private drag?: { y0: number; t0: number; lastY: number; lastT: number; v: number; height: number; pointer: number };
  /** The panel left by a drag dismiss and waits off screen, scrim gone, for the host to close it. */
  private thrown = false;

  private onDragStart = (e: PointerEvent): void => {
    if (this.mode !== "bottom" || !this.panel) return;
    if ((e.target as HTMLElement).closest("af-icon-button")) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.drag = { y0: e.clientY, t0: e.timeStamp, lastY: e.clientY, lastT: e.timeStamp, v: 0, height: this.panel.offsetHeight, pointer: e.pointerId };
  };

  private onDragMove = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || !this.panel) return;
    const dy = e.clientY - d.y0;
    const dt = Math.max(1, e.timeStamp - d.lastT);
    d.v = (e.clientY - d.lastY) / dt;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    // rubber-band above the top: offset x 0.3
    const y = dy < 0 ? dy * 0.3 : dy;
    this.panel.style.transform = `translateY(${y}px)`;
    if (this.scrim) this.scrim.style.opacity = String(Math.max(0, 1 - Math.max(0, dy) / d.height));
  };

  private onDragEnd = async (e: PointerEvent): Promise<void> => {
    const d = this.drag;
    this.drag = undefined;
    if (!d || !this.panel) return;
    const dy = e.clientY - d.y0;
    const panel = this.panel;
    const scrim = this.scrim;
    if (dy > d.height * 0.3 || d.v > 0.6) {
      const remaining = Math.max(0, d.height - dy);
      const duration = Math.min(DUR.exitSheet, d.v > 0 ? remaining / d.v : DUR.exitSheet);
      this.closing = true;
      this.releaseDock();
      if (scrim) void animate(scrim, [{ opacity: scrim.style.opacity || "1" }, { opacity: 0 }], { duration, easing: EASE.in });
      const thrownOut = animate(panel, [{ transform: panel.style.transform }, { transform: "translateY(100%)" }], { duration, easing: EASE.in });
      void onScreen(panel).then(() => this.closing && this.releaseModal());
      await thrownOut;
      // stay where the throw ended (off screen, no scrim) until closed() takes the sheet down
      panel.style.transform = "translateY(100%)";
      if (scrim) scrim.style.opacity = "0";
      this.thrown = true;
      this.requestClose();
      await this.updateComplete;
      await new Promise((ok) => setTimeout(ok, 0));
      if (this.open && this.thrown) {
        // the host kept the sheet open: bring it back
        this.thrown = false;
        this.closing = false;
        this.entered = true;
        this.announce();
        panel.style.transform = "";
        if (scrim) scrim.style.opacity = "";
        await animate(panel, [{ transform: "translateY(100%)" }, { transform: "none" }], { duration: DUR.base, easing: EASE.out, fill: "backwards" });
      }
      return;
    }
    if (dy < -60 || d.v < -0.5) {
      if (this.detent === "peek") this.detent = "full";
    }
    const from = panel.style.transform || "none";
    panel.style.transform = "";
    if (scrim) scrim.style.opacity = "";
    if (prefersReducedMotion()) return;
    await animate(panel, [{ transform: from }, { transform: "none" }], { duration: DUR.base, easing: EASE.out });
  };

  private async settleDetent(): Promise<void> {
    // The bottom edge stays put, the top edge moves: FLIP the panel from its old top.
    await this.updateComplete;
  }

  override render(): TemplateResult | typeof nothing {
    if (!this.rendered) return nothing;
    const mode = this.mode;
    const modal = mode !== "docked";
    const framed = this.framed;
    // A sized dialog is a full-height sheet on narrow, whatever detent the host set.
    const full = mode === "bottom" && (this.detent === "full" || (framed && this.dialogSize !== "sm" && this.detent !== "fit"));
    const fit = mode === "bottom" && !full && this.detent !== "peek";
    const b = this.box;
    const place = b ? `top:${b.top}px;left:${b.left}px;width:${b.width}px;height:${b.height}px;--_top:${this.bannerEdge}px;--_bt:${this.bannerStart}px` : nothing;
    return html`<div class="layer mode-${mode} ${framed ? "framed" : ""}" popover="manual" style=${place} @keydown=${this.onKeydown}>
      ${modal ? html`<div class="scrim" @click=${this.requestClose}></div>` : nothing}
      <section
        class="panel ${full ? "full" : ""} ${fit ? "fit" : ""}"
        role=${modal ? "dialog" : "complementary"}
        aria-modal=${modal ? "true" : nothing}
        aria-labelledby="title"
      >
        <div
          class="grip"
          @pointerdown=${this.onDragStart}
          @pointermove=${this.onDragMove}
          @pointerup=${this.onDragEnd}
          @pointercancel=${this.onDragEnd}
        >
          <div class="handle" aria-hidden="true"></div>
          <header>
            ${framed || this.sub
              ? html`<div class="titles">
                  <h2 id="title" tabindex="-1">${this.heading}</h2>
                  ${this.sub ? html`<div class="sub">${this.sub}</div>` : nothing}
                </div>`
              : html`<h2 id="title" tabindex="-1">${this.heading}</h2>`}
            <slot name="header-actions"></slot>
            <af-icon-button class="close" icon="close" label=${t("action.close")} @click=${this.requestClose}></af-icon-button>
          </header>
        </div>
        ${framed
          ? html`<div class="well">
              <div class="body" @scroll=${this.measureFades}><slot @slotchange=${() => this.observeBody()}></slot></div>
              <div class="fade top ${this.fadeTop ? "on" : ""}" aria-hidden="true"></div>
              <div class="fade bottom ${this.fadeBottom ? "on" : ""}" aria-hidden="true"></div>
            </div>`
          : html`<div class="body"><slot></slot></div>`}
        <footer ?hidden=${!this.hasFooter}>
          <slot name="footer" @slotchange=${(e: Event) => (this.hasFooter = (e.target as HTMLSlotElement).assignedNodes().length > 0)}></slot>
        </footer>
      </section>
    </div>`;
  }
}

/** Centred dialog (on narrow a bottom sheet as tall as its content). */
@customElement("af-dialog")
export class AfDialog extends AfSheet {
  constructor() {
    super();
    this.variant = "dialog";
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-sheet": AfSheet;
    "af-dialog": AfDialog;
  }
}
