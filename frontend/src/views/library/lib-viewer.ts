import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, query, state } from "lit/decorators.js";
import { customElement } from "../../define";
import { keyed } from "lit/directives/keyed.js";
import type { Album, FrameEntry, ImageCredit, ImageEntry } from "../../api/contract";
import { currentLanguage, formatNumber, t } from "../../i18n";
import { AfElement, baseStyles, emit } from "../../styles/base";
import "../../components/af-button";
import "../../components/af-empty";
import "../../components/af-fields";
import type { AfField } from "../../components/af-fields";
import "../../components/af-icon-button";
import "../../components/af-menu";
import "../../components/af-resize-handle";
import type { MenuItem } from "../../components/af-menu";
import { cropBox, cropStyles } from "./lib-crop";
import { trashable } from "./copies";
import { fitShares, fitWord, joinList, orientationOfMounting, sendAction, trashDaysLeft, trueAspect } from "./logic";
import "../../components/af-icon";

const SWIPE = 56;

/** "Foto: {name} auf {site}" with the photographer and the photo page as links. */
function creditLine(credit: ImageCredit): TemplateResult {
  const [before = "", between = "", after = ""] = t("lib.viewer.credit", { name: "\n", site: "\n" }).split("\n");
  const link = (href: string, text: string) => html`<a href=${href} target="_blank" rel="noopener noreferrer">${text}</a>`;
  return html`${before}${link(credit.url, credit.name)}${between}${link(credit.source_url, credit.site)}${after}`;
}

/**
 * Image viewer: the picture contained on the page ground with step buttons, an info
 * column with title (renameable in place), albums, frames showing it, what each frame shows of it (the crop
 * per orientation with the frames' names and whether it is cropped), and actions. On narrow panels it is a
 * full screen layer with swipe to step, pinch to zoom, swipe down to close and an info sheet.
 */
@customElement("lib-viewer")
export class LibViewer extends AfElement {
  static override styles = [
    baseStyles,
    cropStyles,
    css`
      :host {
        position: absolute;
        inset: 0;
        z-index: var(--af-z-sheet);
        display: grid;
        grid-template-columns: minmax(0, 1fr) var(--af-side-sheet);
        background: var(--af-surface-ground);
        animation: viewer-in var(--af-dur-base) var(--af-ease-out) both;
      }
      /* Narrow: a full screen layer (the library places it over the shell toolbar and the dock). */
      :host([narrow]) {
        display: flex;
        flex-direction: column;
        grid-template-columns: none;
        overflow: hidden;
        --bar-h: calc(var(--af-bottom-nav-h) + var(--af-safe-bottom));
        --peek: var(--af-target-min);
      }
      @keyframes viewer-in {
        from {
          opacity: 0;
          transform: scale(var(--af-press-scale));
        }
      }
      .stage {
        position: relative;
        display: grid;
        place-items: center;
        min-width: 0;
        min-height: 0;
        padding: var(--af-toolbar-h) var(--af-space-8) var(--af-space-8);
        overflow: hidden;
        touch-action: none;
        container-type: size;
      }
      :host([narrow]) .stage {
        flex: 1;
        padding: var(--af-space-3);
        padding-top: calc(var(--af-toolbar-h) + var(--af-space-3));
        padding-bottom: calc(var(--bar-h) + var(--peek) + var(--af-space-3));
      }
      .photo {
        position: relative;
        display: block;
        /* As large as the stage allows at the picture's own proportion, small sources included. */
        width: min(100cqw, calc(100cqh * var(--ar, 1)));
        height: auto;
        object-fit: contain;
        box-shadow: var(--af-shadow-float);
        transform: translate(var(--tx, 0px), var(--ty, 0px)) scale(var(--zoom, 1));
        transition: transform var(--af-dur-base) var(--af-ease-out);
        -webkit-user-drag: none;
      }
      /* a picture in the trash: the statement's object, dimmed through the stale token, no shadow, no panel */
      .photo.trashed {
        width: calc(var(--af-thumb-lg) * 3);
        max-width: 100%;
        box-shadow: none;
        opacity: var(--af-dim-stale);
        transition: none;
      }
      af-empty.trashed {
        grid-column: 1;
        grid-row: 1;
        width: 100%;
      }
      .photo.dragging {
        transition: none;
      }
      .photo.in-next {
        animation: slide-next var(--af-dur-slow) var(--af-ease-out) both;
      }
      .photo.in-prev {
        animation: slide-prev var(--af-dur-slow) var(--af-ease-out) both;
      }
      @keyframes slide-next {
        from {
          opacity: 0;
          transform: translateX(var(--af-shift-push));
        }
      }
      @keyframes slide-prev {
        from {
          opacity: 0;
          transform: translateX(calc(-1 * var(--af-shift-push)));
        }
      }
      .holder {
        position: relative;
        display: grid;
        place-items: center;
        width: 100%;
        height: 100%;
        background-size: contain;
      }
      .holder .ground {
        position: absolute;
        inset: 50% auto auto 50%;
        width: var(--af-frame-mini);
        height: calc(var(--af-frame-mini) * 4 / 3);
        translate: -50% -50%;
        border-radius: var(--af-radius-xs);
        background: var(--ground, var(--af-surface-sunken));
        opacity: var(--af-dim-stale);
      }
      /* one toolbar high header row: close, then where we are in the list */
      .head {
        position: absolute;
        inset: 0 0 auto 0;
        z-index: var(--af-z-local-2);
        display: flex;
        align-items: center;
        gap: var(--af-space-2);
        height: var(--af-toolbar-h);
        padding: 0 var(--af-space-3);
        pointer-events: none;
      }
      .head > * {
        pointer-events: auto;
      }
      .head .name {
        display: none;
      }
      :host([narrow]) .head {
        padding: 0 var(--af-space-4) 0 var(--af-space-1);
        background: var(--af-surface-ground);
        border-bottom: var(--af-border);
      }
      :host([narrow]) .head .name {
        display: block;
        flex: 1;
        min-width: 0;
        overflow: hidden;
        font: var(--af-type-subhead);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .step {
        position: absolute;
        top: 50%;
        z-index: var(--af-z-local-2);
        translate: 0 -50%;
      }
      .step.prev {
        left: var(--af-space-3);
      }
      .step.next {
        right: var(--af-space-3);
      }
      .step[hidden] {
        display: none;
      }
      .counter {
        color: var(--af-text-2);
        font: var(--af-type-meta);
        font-variant-numeric: tabular-nums;
      }
      aside {
        display: flex;
        flex-direction: column;
        gap: var(--af-space-5);
        min-height: 0;
        padding: var(--af-space-6);
        overflow: auto;
        background: var(--af-surface-raised);
        border-left: var(--af-border);
      }
      :host([narrow]) aside {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: var(--af-z-local-3);
        max-height: 78%;
        padding: 0 var(--af-space-4) var(--af-space-4);
        border: 0;
        border-radius: var(--af-radius-lg) var(--af-radius-lg) 0 0;
        box-shadow: var(--af-shadow-overlay);
        bottom: var(--bar-h);
        /* closed, only the grabber shows above the action bar */
        transform: translateY(calc(100% - var(--peek)));
        transition: transform var(--af-dur-slow) var(--af-ease-out);
      }
      :host([narrow]) aside.open {
        transform: none;
      }
      /* closed, the content behind the action bar is neither seen nor reached by Tab */
      :host([narrow]) aside:not(.open) > :not(.grabber) {
        visibility: hidden;
        transition: visibility 0s var(--af-ease-linear) var(--af-dur-slow);
      }
      .grabber {
        display: none;
      }
      :host([narrow]) .grabber {
        display: flex;
        flex: none;
        flex-direction: column;
        align-items: center;
        width: 100%;
        height: var(--peek);
        color: var(--af-text-2);
        font: var(--af-type-meta);
        text-align: center;
        cursor: pointer;
      }
      /* the handle takes what the label leaves of the peek: at its own hit height it pushed the label under the bar */
      .grabber af-resize-handle {
        flex: 1 1 0;
        min-height: 0;
      }
      .grabber span {
        display: block;
      }
      /* the title is renamed where it stands: the shared in-place field in the picture font. It hangs by its padding
         and border, so the title sits on the column edge at rest, on hover and while typing; a
         picture without a title shows "Ohne Titel" as the placeholder, in the third grey */
      af-field.title {
        font: var(--af-type-picture-lg);
      }
      .meta {
        margin-top: var(--af-space-1);
        color: var(--af-text-2);
        font: var(--af-type-meta);
      }
      /* a sub-heading of the info column, its content at the sub-heading gap */
      h3 {
        margin: 0 0 var(--af-info-sub-gap);
        color: var(--af-text);
        font: var(--af-type-sub);
      }
      .albums {
        display: grid;
        gap: 0;
      }
      .album-row {
        display: flex;
        align-items: center;
        gap: var(--af-space-2);
        min-height: var(--af-control-h);
        border-bottom: var(--af-border);
        font: var(--af-type-ui);
      }
      .album-row a {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        text-decoration: none;
      }
      @media (hover: hover) {
        .album-row a:hover {
          text-decoration: underline;
        }
      }
      /* the quiet button's icon lines up with the album names (sm padding plus the 1 px border) */
      .albums + af-button,
      .crops + af-button {
        margin-inline-start: calc(-1 * (var(--af-button-pad-x) + var(--af-line-w)));
      }
      /* the previews line up at the top, captions of any length hang below */
      .crops {
        display: flex;
        align-items: flex-start;
        gap: var(--af-space-4);
      }
      .crops figure {
        margin: 0;
      }
      .crops figcaption {
        margin-top: var(--af-space-1);
        color: var(--af-text-2);
        font: var(--af-type-meta);
      }
      .crops figcaption .word {
        display: block;
        color: var(--af-text);
      }
      .crops + af-button {
        margin-top: var(--af-space-2);
      }
      .crops .p {
        width: var(--af-thumb-lg);
      }
      .crops .l {
        width: var(--af-frame-mini);
      }
      .actions {
        display: grid;
        gap: var(--af-space-2);
        margin-top: auto;
      }
      .actions .row {
        display: flex;
        gap: var(--af-space-2);
      }
      .actions .row af-button {
        flex: 1;
      }
      /* the body step under a sub-heading: regular, so the sub-heading reads above it */
      .on,
      .album-row a {
        font: var(--af-type-ui);
        font-weight: var(--af-weight-regular);
      }
      .bar {
        display: none;
      }
      :host([narrow]) .bar {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: var(--af-z-local-4);
        display: flex;
        gap: var(--af-space-2);
        align-items: center;
        height: calc(var(--af-bottom-nav-h) + var(--af-safe-bottom));
        padding: 0 var(--af-space-3) var(--af-safe-bottom);
        background: var(--af-surface-ground);
        border-top: var(--af-border);
      }
      :host([narrow]) .bar > af-button,
      :host([narrow]) .bar > af-menu {
        flex: 1;
      }
      /* the bar carries edit and more on narrow */
      :host([narrow]) aside .actions {
        display: none;
      }
      @media (prefers-reduced-motion: reduce) {
        :host,
        .photo.in-next,
        .photo.in-prev {
          animation: none;
        }
        .photo,
        :host([narrow]) aside {
          transition: none;
        }
      }
    `,
  ];

  @property({ attribute: false }) image?: ImageEntry;
  @property({ attribute: false }) neighbours: { prev: ImageEntry | null; next: ImageEntry | null; index: number; total: number } = { prev: null, next: null, index: 0, total: 0 };
  @property({ attribute: false }) albums: Album[] = [];
  @property({ attribute: false }) frameNames: string[] = [];
  /** Every frame, for what each orientation shows of the picture. */
  @property({ attribute: false }) frames: readonly FrameEntry[] = [];
  @property({ type: Boolean }) admin = false;
  @property({ type: Boolean, reflect: true }) narrow = false;
  @property({ attribute: false }) base = "";
  @property({ type: Boolean }) trashed = false;

  @state() private infoOpen = false;
  @state() private slideDir: "" | "next" | "prev" = "";
  @state() private zoom = 1;
  @state() private pan = { x: 0, y: 0 };
  @state() private gesture = false;
  @query("af-field.title") private titleInput?: AfField;
  @query(".stage") private stage?: HTMLElement;
  private pointers = new Map<number, { x: number; y: number }>();
  private start = { x: 0, y: 0, dist: 0, zoom: 1, pan: { x: 0, y: 0 } };

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("keydown", this.onKey);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("keydown", this.onKey);
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("image")) {
      const prev = changed.get("image") as ImageEntry | undefined;
      if (prev && this.image && prev.id !== this.image.id) {
        this.zoom = 1;
        this.pan = { x: 0, y: 0 };
      }
      for (const n of [this.neighbours.prev, this.neighbours.next]) if (n) new Image().src = n.image_url;
    }
  }

  private onKey = (e: KeyboardEvent): void => {
    const path = e.composedPath();
    if (path.some((n) => n instanceof HTMLElement && (n.isContentEditable || ["INPUT", "TEXTAREA"].includes(n.tagName)))) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape") {
      if (this.zoom > 1) this.zoom = 1;
      else emit(this, "lib-close");
    } else if (e.key === "ArrowLeft") this.step(-1);
    else if (e.key === "ArrowRight") this.step(1);
  };

  /** Step to a neighbour; remembers the direction for the slide-in. */
  step(delta: 1 | -1): void {
    const target = delta > 0 ? this.neighbours.next : this.neighbours.prev;
    if (!target) return;
    this.slideDir = delta > 0 ? "next" : "prev";
    emit(this, "lib-step", target.id);
  }

  /** Enter or leaving the field keeps a changed title; Escape has put the old one back before the field blurs. */
  private commitRename(): void {
    const value = this.titleInput?.value.trim() ?? "";
    if (this.image && value !== (this.image.title ?? "")) emit(this, "lib-rename", { id: this.image.id, title: value || null });
  }

  /* ---------------------------------------------------------------- touch gestures */

  private onDown(e: PointerEvent): void {
    if ((e.target as HTMLElement).closest("af-icon-button, button")) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.stage?.setPointerCapture(e.pointerId);
    const pts = [...this.pointers.values()];
    this.start = { x: e.clientX, y: e.clientY, dist: pts.length === 2 ? Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y) : 0, zoom: this.zoom, pan: { ...this.pan } };
    this.gesture = true;
  }

  private onMove(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...this.pointers.values()];
    if (pts.length === 2 && this.start.dist) {
      const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
      this.zoom = Math.min(4, Math.max(1, (this.start.zoom * dist) / this.start.dist));
    } else if (this.zoom > 1) {
      this.pan = { x: this.start.pan.x + (e.clientX - this.start.x) / this.zoom, y: this.start.pan.y + (e.clientY - this.start.y) / this.zoom };
    }
  }

  private onUp(e: PointerEvent): void {
    if (!this.pointers.has(e.pointerId)) return;
    const wasSingle = this.pointers.size === 1;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 0) this.gesture = false;
    if (this.zoom <= 1.02) {
      this.zoom = 1;
      this.pan = { x: 0, y: 0 };
    }
    if (!wasSingle || this.zoom > 1 || e.pointerType === "mouse") return;
    const dx = e.clientX - this.start.x;
    const dy = e.clientY - this.start.y;
    if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.4) this.step(dx < 0 ? 1 : -1);
    else if (dy > SWIPE * 1.6 && dy > Math.abs(dx) * 1.4) emit(this, "lib-close");
  }

  /* ---------------------------------------------------------------- render */

  private dateText(iso: string): string {
    return new Intl.DateTimeFormat(currentLanguage(), { day: "numeric", month: "long" }).format(new Date(iso));
  }

  private moreItems(image: ImageEntry): MenuItem[] {
    const items: MenuItem[] = [{ id: "download", label: t("lib.menu.download"), icon: "download" }];
    if (!this.trashed && this.admin && trashable(image)) items.push({ id: "trash", label: t("lib.menu.trash"), icon: "trash", destructive: true });
    return items;
  }

  /**
   * What the frames show of the picture: one crop per orientation they hang in, captioned with their names and
   * "Ganz zu sehen", "Fast ganz zu sehen" or "Beschnitten", and a way into the editor when one is cropped. Without
   * frames both orientations show, captioned by orientation.
   */
  private renderFit(image: ImageEntry): TemplateResult {
    const aspect = trueAspect(image);
    const groups = fitShares(aspect, this.frames);
    if (!groups.length) {
      return html`<div>
        <h3>${t("lib.viewer.crops")}</h3>
        <div class="crops">
          <figure class="p">${cropBox(image, 3 / 4, { label: t("lib.viewer.portrait") })}<figcaption>${t("lib.viewer.portrait")}</figcaption></figure>
          <figure class="l">${cropBox(image, 4 / 3, { label: t("lib.viewer.landscape") })}<figcaption>${t("lib.viewer.landscape")}</figcaption></figure>
        </div>
      </div>`;
    }
    return html`<div>
      <h3>${t("lib.fit.heading", { n: this.frames.length })}</h3>
      <div class="crops">
        ${groups.map((g) => {
          const names = joinList(this.frames.filter((f) => orientationOfMounting(f.info.mounting) === g.orientation).map((f) => f.info.name));
          const word = fitWord(aspect, g.orientation);
          return html`<figure class=${g.orientation === "portrait" ? "p" : "l"}>
            ${cropBox(image, g.orientation === "portrait" ? 3 / 4 : 4 / 3, { label: `${names}: ${word}` })}
            <figcaption aria-hidden="true"><span class="word">${word}</span>${names}</figcaption>
          </figure>`;
        })}
      </div>
      ${groups.some((g) => !g.fits) && !this.trashed ? html`<af-button variant="quiet" size="sm" @click=${() => emit(this, "lib-edit", image.id)}>${t("lib.fit.adjust")}</af-button>` : nothing}
    </div>`;
  }

  override render(): TemplateResult | typeof nothing {
    const image = this.image;
    if (!image) return nothing;
    const title = image.title || t("common.untitled");
    const inAlbums = this.albums.filter((a) => image.albums.includes(a.id));
    const added = image.source === "starter" ? t("lib.viewer.included") : t("lib.viewer.uploaded", { date: this.dateText(image.created_at) });
    const meta = `${formatNumber(image.width)} × ${formatNumber(image.height)}, ${added}`;
    const { prev, next, index, total } = this.neighbours;
    // restoring is an admin command; a non-admin sees the trashed picture without it
    const restore = this.admin ? html`<af-button variant="primary" icon="restore" @click=${() => emit(this, "lib-restore", [image.id])}>${t("lib.trash.restore")}</af-button>` : nothing;
    // the same words as the tile: "An Büro senden" sends at once, "Senden an …" opens the dialog; without a
    // frame the dialog says why nothing can be sent
    const sendLabel = sendAction(this.frames).label;
    const send = this.trashed
      ? restore
      : html`<af-button variant="primary" icon="send" block @click=${() => emit(this, "lib-send", [image.id])}>${sendLabel || t("lib.viewer.sendTo")}</af-button>`;
    return html`
      <div
        class="stage"
        @pointerdown=${this.onDown}
        @pointermove=${this.onMove}
        @pointerup=${this.onUp}
        @pointercancel=${this.onUp}
        @dblclick=${() => ((this.zoom = this.zoom > 1 ? 1 : 2.4), (this.pan = { x: 0, y: 0 }))}
      >
        <div class="head">
          <af-icon-button class="close" icon="close" label=${t("action.close")} shortcut="Esc" @click=${() => emit(this, "lib-close")}></af-icon-button>
          <span class="name">${title}</span>
          ${total > 1 ? html`<span class="counter" aria-live="polite">${formatNumber(index + 1)} / ${formatNumber(total)}</span>` : nothing}
        </div>
        ${this.trashed
          ? html`<af-empty
              class="trashed"
              headline=${t("lib.viewer.trashed")}
              text=${t("lib.viewer.trashedText", { date: this.dateText(image.trashed_at ?? image.created_at), n: trashDaysLeft(image.trashed_at, Date.now()) })}
            >
              <img
                slot="object"
                class="photo trashed"
                style="--ar:${image.width / image.height};aspect-ratio:${image.width}/${image.height};background:${image.avg_color}"
                src=${image.image_url}
                alt=${title}
                draggable="false"
              />
              <af-button variant="quiet" @click=${() => emit(this, "lib-close")}>${t("lib.viewer.toLibrary")}</af-button>
            </af-empty>`
          : html`<div class="holder" style="--ground:${image.avg_color}">
          ${keyed(
            image.id,
            html`<img
              class="photo ${this.slideDir ? `in-${this.slideDir}` : ""} ${this.gesture ? "dragging" : ""}"
              style="--zoom:${this.zoom};--tx:${this.pan.x}px;--ty:${this.pan.y}px;--ar:${image.width / image.height};aspect-ratio:${image.width}/${image.height};background:${image.avg_color}"
              src=${image.image_url}
              alt=${title}
              draggable="false"
            />`,
          )}
        </div>`}
        <af-icon-button class="step prev" icon="previous" label=${t("lib.viewer.prev")} shortcut="←" ?hidden=${!prev || this.narrow} @click=${() => this.step(-1)}></af-icon-button>
        <af-icon-button class="step next" icon="next" label=${t("lib.viewer.next")} shortcut="→" ?hidden=${!next || this.narrow} @click=${() => this.step(1)}></af-icon-button>
      </div>
      <aside class=${this.infoOpen ? "open" : ""} aria-label=${t("lib.viewer.info")}>
        <div class="grabber" @click=${() => (this.infoOpen = !this.infoOpen)}><af-resize-handle expandable ?expanded=${this.infoOpen} label=${t("lib.viewer.info")}></af-resize-handle><span aria-hidden="true">${t("lib.viewer.info")}</span></div>
        <div>
          <af-field
            class="title"
            variant="inline"
            .value=${image.title ?? ""}
            placeholder=${t("common.untitled")}
            aria-name=${t("lib.viewer.rename")}
            title=${t("lib.viewer.rename")}
            @focusout=${() => this.commitRename()}
          ></af-field>
          <div class="meta">${meta}</div>
          ${image.credit ? html`<div class="meta credit">${creditLine(image.credit)}</div>` : nothing}
        </div>
        ${this.frameNames.length ? html`<div><h3>${t("lib.viewer.onFrames")}</h3><div class="on">${this.frameNames.join("; ")}</div></div>` : nothing}
        ${this.trashed && !inAlbums.length
          ? nothing
          : html`<div>
              <h3>${t("lib.viewer.albums")}</h3>
              <div class="albums">
                ${inAlbums.map(
                  (a) => html`<div class="album-row">
                    <a href="${this.base}/library/album/${encodeURIComponent(a.id)}" @click=${(e: Event) => { e.preventDefault(); emit(this, "lib-open-album", a.id); }}>${a.name}</a>
                    ${this.trashed ? nothing : html`<af-icon-button size="sm" icon="close" label=${t("lib.viewer.removeFrom", { album: a.name })} @click=${() => emit(this, "lib-album-remove", { id: image.id, album: a.id })}></af-icon-button>`}
                  </div>`,
                )}
              </div>
              ${this.trashed ? nothing : html`<af-button variant="quiet" size="sm" icon="plus" @click=${() => emit(this, "lib-albums", [image.id])}>${t("lib.viewer.toAlbum")}</af-button>`}
            </div>`}
        ${this.renderFit(image)}
        <div class="actions">
          ${this.narrow ? nothing : send}
          <div class="row">
            ${this.trashed ? nothing : html`<af-button @click=${() => emit(this, "lib-edit", image.id)}>${t("lib.viewer.edit")}</af-button>`}
            <af-menu .items=${this.moreItems(image)} label=${t("action.more")} @af-select=${(e: CustomEvent<{ id: string }>) => emit(this, "lib-menu", { id: e.detail.id, image })}>
              <af-button slot="trigger" icon="more" aria-label=${t("action.more")}>${t("action.more")}</af-button>
            </af-menu>
          </div>
        </div>
      </aside>
      <div class="bar">
        ${this.trashed
          ? restore
          : html`<af-button variant="primary" icon="send" @click=${() => emit(this, "lib-send", [image.id])}>${sendLabel || t("action.send")}</af-button>
              <af-button @click=${() => emit(this, "lib-edit", image.id)}>${t("lib.viewer.edit")}</af-button>`}
        <af-menu .items=${this.moreItems(image)} label=${t("action.more")} @af-select=${(e: CustomEvent<{ id: string }>) => emit(this, "lib-menu", { id: e.detail.id, image })}>
          <af-button slot="trigger" icon="more" block>${t("action.more")}</af-button>
        </af-menu>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "lib-viewer": LibViewer;
  }
}
