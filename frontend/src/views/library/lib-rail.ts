import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, query, state } from "lit/decorators.js";
import { customElement } from "../../define";
import type { Album } from "../../api/contract";
import { albumMenuItems, type FrameRailRow } from "./logic";
import { formatNumber, t } from "../../i18n";
import { AfElement, baseStyles, emit } from "../../styles/base";
import type { MenuItem } from "../../components/af-menu";
import "../../components/af-icon";
import "../../components/af-fields";
import type { AfField } from "../../components/af-fields";
import "../../components/af-icon-button";
import "../../components/af-list-item";
import "../../components/af-menu";
import "../../components/af-spinner";
import { dropTargetStyles, rectOf, type DropHit } from "../../components/af-drag-ghost";
import { DUR } from "../../styles/motion";
import { nameTaken } from "../wall/model";

interface RailRow {
  id: string;
  label: string;
  count?: number;
  album?: Album;
  /** A frame's row under "Von Rahmen": indented, a spinner while its pictures are copied. */
  sub?: boolean;
  busy?: boolean;
  /** The row's icon; it takes its filled form while the row is current. */
  icon?: string;
}

/**
 * The album rail: a list register with an ink rule under the current row,
 * group headings, albums that accept dragged tiles, an inline field to rename an album, a row that
 * asks the view for the new album dialog, and the trash alone at the bottom.
 */
@customElement("lib-rail")
export class LibRail extends AfElement {
  static override styles = [
    baseStyles,
    dropTargetStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        min-height: 0;
      }
      /* one grid: headings, hint and icons at the row inset, every label (sub rows too) at the
         label column, the current rule and the divider on the rail's own edge */
      h2 {
        margin: var(--af-group-gap) var(--af-row-inset) var(--af-group-head-gap);
        color: var(--af-text-2);
        font: var(--af-type-meta);
      }
      h2:first-child {
        margin-top: 0;
      }
      .none {
        margin: 0 var(--af-row-inset) var(--af-group-head-gap);
        color: var(--af-text-2);
        font: var(--af-type-meta);
      }
      .row {
        position: relative;
        display: flex;
        align-items: center;
        border-radius: var(--af-radius-sm);
        transition: var(--af-state-transition);
      }
      /* no fill of its own: the list item inside carries the state; a drag target gets the shared drop ring
         (af-drag-ghost) on its own edge, the rail has no room outside it */
      .row[data-drop] {
        --_drop-out: 0;
      }
      /* the album took the dragged pictures: it steps forward once */
      .row.took af-list-item {
        animation: took var(--af-dur-slow) var(--af-ease-out);
      }
      @keyframes took {
        from {
          transform: scale(var(--af-lift-scale));
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .row.took af-list-item {
          animation: none;
        }
      }
      af-list-item {
        flex: 1;
        min-width: 0;
      }
      .row.sub .name {
        display: block;
        padding-inline-start: calc(var(--af-lead-w) + var(--af-lead-gap));
      }
      .count {
        color: var(--af-text-3);
        font: var(--af-type-meta);
      }
      .more {
        position: absolute;
        right: var(--af-space-0);
        top: 50%;
        translate: 0 -50%;
        opacity: 0;
        transition: opacity var(--af-dur-fast) var(--af-ease-std);
      }
      .row:hover .more,
      .row:focus-within .more {
        opacity: 1;
      }
      .row:hover .count,
      .row:focus-within .count {
        opacity: 0;
      }
      /* renaming an album keeps the row: its icon stays in the icon column and the in-place field's text starts on
         the label column, so the name does not move when it turns editable */
      .row.editing {
        gap: var(--af-lead-gap);
        min-height: var(--af-control-h);
        padding-inline: var(--af-row-inset);
      }
      .row.editing > af-icon {
        flex: none;
        inline-size: var(--af-lead-w);
      }
      af-field.edit {
        flex: 1;
        min-width: 0;
        font: var(--af-type-ui);
      }
      .spacer {
        flex: 1;
        min-height: var(--af-space-6);
      }
      /* the rule starts on the page edge, not where the hung rail's hover layer begins */
      .trash-wrap {
        margin-inline-start: var(--af-row-inset);
        padding-top: var(--af-group-head-gap);
        border-top: var(--af-border);
      }
      .trash-wrap > * {
        margin-inline-start: calc(-1 * var(--af-row-inset));
      }
    `,
  ];

  @property() current = "all";
  @property({ attribute: false }) albums: Album[] = [];
  @property({ type: Number }) total: number | null = null;
  @property({ type: Number }) trashCount: number | null = null;
  @property({ type: Boolean }) admin = false;
  /** Per frame rows under "Von Rahmen" (empty with fewer than two frames). */
  @property({ attribute: false }) frames: FrameRailRow[] = [];
  /** Total of the "Von Rahmen" scope, and whether any frame is copying right now. */
  @property({ type: Number }) importsCount: number | null = null;
  @property({ type: Boolean }) importsBusy = false;
  @property({ attribute: false }) selectedOne: string | null = null;
  @property({ type: Boolean }) canZip = false;
  @state() private editing: string | null = null; // the album id being renamed
  /** The rename field's text while it is typed: a name another album has shows the error under the field. */
  @state() private draft = "";
  @state() private dropOn = "";
  @query("af-field.edit") private field?: AfField;

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("editing" as keyof LibRail) && this.editing) {
      this.field?.focus();
      this.field?.shadowRoot?.querySelector("input")?.select();
    }
  }

  private go(id: string): void {
    emit(this, "lib-go", id);
  }

  private commit(): void {
    const value = this.field?.value.trim() ?? "";
    const target = this.editing;
    this.editing = null;
    // a taken name goes back to the old one, the same rule as the new album dialog
    if (!value || !target || nameTaken(value, this.albums, target)) return;
    if (value !== this.albums.find((a) => a.id === target)?.name) emit(this, "lib-album-rename", { id: target, name: value });
  }

  /** The album row that just took a drop (it steps forward once). */
  @state() private took = "";

  /**
   * The album row under a dragged selection, for the drag engine: it shrinks the pictures over the row and lands
   * them on its icon; the drop fires `lib-drop` with the album and the ids, as the menu's "to album" does.
   */
  dropAt(x: number, y: number, ids: readonly string[]): DropHit | null {
    let found: DropHit | null = null;
    for (const row of this.renderRoot.querySelectorAll<HTMLElement>(".row[data-album]")) {
      const r = row.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      const id = row.dataset.album ?? "";
      const icon = rectOf(row.querySelector("af-icon")) ?? rectOf(row);
      found = {
        id,
        accepts: true,
        shape: null,
        land: icon,
        commit: () => {
          this.took = id;
          window.setTimeout(() => this.took === id && (this.took = ""), DUR.slow);
          emit(this, "lib-drop", { album: id, ids: [...ids] });
        },
      };
      break;
    }
    const over = found?.id ?? "";
    if (over !== this.dropOn) this.dropOn = over;
    return found;
  }

  /** A drag ended: no row stays marked. */
  endDrop(): void {
    this.dropOn = "";
  }

  /** An empty album has nothing to download, so its menu offers no ZIP. */
  private albumMenu(album: Album): MenuItem[] {
    return albumMenuItems(this.admin, !!this.selectedOne, this.canZip && album.image_ids.length > 0);
  }

  private renderRow(r: RailRow, droppable = false): TemplateResult {
    if (r.album && this.editing === r.album.id) return html`<div class="row editing">${r.icon ? html`<af-icon name=${r.icon}></af-icon>` : nothing}<af-field class="edit" variant="inline" .value=${r.album.name} placeholder=${t("lib.rail.rename")} aria-name=${t("lib.rail.rename")} maxlength="60" ?error=${this.taken(r.album.id)} helper=${this.taken(r.album.id) ? t("lib.album.nameTaken") : ""} @af-input=${(e: CustomEvent<string>) => (this.draft = e.detail)} @blur=${() => this.commit()}></af-field></div>`;
    const menu = r.album ? this.albumMenu(r.album) : [];
    return html`<div
      class="row ${r.sub ? "sub" : ""} ${this.current === r.id ? "current" : ""} ${this.took === r.id ? "took" : ""}"
      data-album=${droppable ? r.id : nothing}
      data-drop=${droppable ? (this.dropOn === r.id ? "over" : "") : nothing}
    >
      <af-list-item density="compact" ?selected=${this.current === r.id} aria-current=${this.current === r.id ? "page" : "false"} @af-activate=${() => this.go(r.id)}>
        ${r.icon ? html`<af-icon slot="leading" name=${r.icon} ?filled=${this.current === r.id}></af-icon>` : nothing}
        <span class="name" title=${r.label}>${r.label}</span>
        ${r.busy
          ? html`<af-spinner slot="trailing" class="count"></af-spinner>`
          : r.count !== undefined
            ? html`<span slot="trailing" class="count">${formatNumber(r.count)}</span>`
            : nothing}
      </af-list-item>
      ${menu.length && r.album
        ? html`<af-menu class="more" .items=${menu} label=${r.album.name} @af-select=${(e: CustomEvent<{ id: string }>) => emit(this, "lib-album-menu", { id: e.detail.id, album: r.album })}>
            <af-icon-button slot="trigger" size="sm" icon="more" label=${t("lib.rail.albumActions", { name: r.album.name })}></af-icon-button>
          </af-menu>`
        : nothing}
    </div>`;
  }

  /** Start renaming an album (called by the view from the album menu). */
  startRename(id: string): void {
    this.draft = this.albums.find((a) => a.id === id)?.name ?? "";
    this.editing = id;
  }

  private taken(id: string): boolean {
    return this.draft.trim() !== "" && nameTaken(this.draft, this.albums, id);
  }

  override render(): TemplateResult {
    const rows: RailRow[] = [{ id: "all", icon: "library", label: t("lib.rail.all"), count: this.total ?? undefined }, ...this.albums.map((a) => ({ id: `album:${a.id}`, label: a.name, icon: "album", count: a.image_ids.length, album: a }))];
    const sources: RailRow[] = [
      { id: "source:upload", icon: "upload", label: t("lib.rail.uploaded") },
      { id: "source:media_source", icon: "media", label: t("lib.rail.mediaSources") },
      { id: "imports", icon: "download", label: t("lib.rail.imports"), count: this.importsCount ?? undefined, busy: this.importsBusy },
      ...this.frames.map((f) => ({ id: f.id, label: f.label, count: f.count, busy: f.busy, sub: true })),
    ];
    return html`<nav aria-label=${t("lib.rail.title")} style="display:contents">
      <h2>${t("lib.rail.title")}</h2>
      ${this.albums.length ? nothing : html`<p class="none">${t("lib.rail.none")}</p>`}
      ${rows.map((r) => this.renderRow(r.album ? { ...r, id: r.id } : r, !!r.album))}
      ${this.admin
        ? html`<af-list-item class="add" density="compact" @af-activate=${() => emit(this, "lib-album-new")}><af-icon slot="leading" name="plus"></af-icon>${t("lib.rail.newAlbum")}</af-list-item>`
        : nothing}
      <h2>${t("lib.rail.sources")}</h2>
      ${sources.map((r) => this.renderRow(r))}
      <div class="spacer"></div>
      ${this.admin ? html`<div class="trash-wrap">${this.renderRow({ id: "trash", icon: "trash", label: t("lib.rail.trash"), count: this.trashCount ?? undefined })}</div>` : nothing}
    </nav>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "lib-rail": LibRail;
  }
}
