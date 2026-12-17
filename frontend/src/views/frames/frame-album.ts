import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../../define";
import type { FrameAlbum } from "../../api/contract";
import { StoreController } from "../../data/store";
import { formatNumber, t } from "../../i18n";
import { AfElement, baseStyles, sectionStyles } from "../../styles/base";
import { registerStrings } from "../mobile/m-common";
import { frameTokens } from "./frames-styles";
import "../../components/af-button";
import "../../components/af-empty";
import "../../components/af-help";
import "../../components/af-icon";
import "../../components/af-image";
import "../../components/af-notice";
import "../../components/af-progress-line";
import "../../components/af-skeleton";
import "../../components/af-tooltip";
import { REAUTH_HREF } from "../../nav";
import { withFrom } from "../../return-path";
import { imageHref } from "../library/logic";
import { albumFill } from "./logic";
import { navClick } from "./ui";
import "./strings";

registerStrings({
  "load.album.title": ["Rahmen wird nach seinem Album gefragt", "Asking the frame for its album"],
});

export type AlbumLoad = { status: "loading" } | { status: "ready"; entries: FrameAlbum["entries"]; capacity: number } | { status: "error"; code: string };

/**
 * "Auf dem Rahmen": the frame's own album from the SwitchBot app, as a strip of thumbnails (design
 * system 5.3.2). No captions under the thumbs: five columns cut every title, so each title lives in
 * the tooltip and the accessible name, the same on every model and in every state.
 */
@customElement("af-frame-album")
export class AfFrameAlbum extends AfElement {
  static override styles = [
    baseStyles,
    sectionStyles,
    frameTokens,
    css`
      :host {
        display: block;
      }
      .count {
        font: var(--af-type-meta);
        color: var(--af-text-2);
        font-variant-numeric: tabular-nums;
      }
      .count.almost,
      .count.full {
        color: var(--af-warning-text);
      }
      /* the album as its capacity: five columns across the section, only the stored pictures, free places are said in the count, never drawn */
      .strip {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: var(--af-space-4) var(--af-space-3);
      }
      .strip > af-tooltip {
        display: block;
        min-width: 0;
      }
      .cell {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: var(--af-space-2);
        min-width: 0;
        outline-offset: var(--af-focus-offset);
      }
      /* a picture with a copy in the library opens it: a link with the pointer */
      a.cell {
        color: inherit;
        text-decoration: none;
        cursor: pointer;
      }
      /* the copy is in the trash, the picture is still on the frame: dimmed, with the trash mark */
      .cell.trashed af-image {
        opacity: var(--af-trashed-opacity);
      }
      .mark {
        position: absolute;
        top: var(--af-space-1);
        right: var(--af-space-1);
        display: grid;
        place-items: center;
        padding: var(--af-space-0);
        border-radius: var(--af-radius-xs);
        background: var(--af-surface-raised);
        color: var(--af-text-2);
      }
      .thumb {
        position: relative;
        aspect-ratio: 3 / 4;
        background: var(--af-surface-sunken);
        border-radius: var(--af-radius-xs);
        overflow: hidden;
        box-shadow: var(--af-shadow-thumb);
        transition: transform var(--af-dur-fast) var(--af-ease-std);
      }
      /* the picture mask of every picture in the panel (af-thumb): one state layer over the thumb, the hover cue of a picture */
      a.cell::after {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: var(--af-radius-xs);
        background: var(--af-layer-hover);
        opacity: 0;
        pointer-events: none;
        transition: opacity var(--af-dur-state) var(--af-ease-state);
      }
      @media (hover: hover) {
        a.cell:hover::after {
          opacity: 1;
        }
      }
      .cell:active .thumb {
        transform: scale(var(--af-press-scale));
      }
      /* The proxy turns each thumb as the frame hangs, so a landscape frame shows landscape tiles. */
      :host([orientation="landscape"]) .thumb {
        aspect-ratio: 4 / 3;
      }
      .thumb af-image {
        width: 100%;
        height: 100%;
      }
      /* the shown picture's rule and the focus on a picture are neutral, never the red ink */
      .cell:focus-visible {
        outline: none;
      }
      .cell:focus-visible .thumb {
        box-shadow: var(--af-picture-focus-ring);
      }
      .cell.on .thumb::after {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: var(--af-sweep-w);
        background: var(--af-picture-select);
        transform-origin: left center;
        animation: draw var(--af-dur-slow) var(--af-ease-out) both;
      }
      @keyframes draw {
        from {
          transform: scaleX(0);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .cell.on .thumb::after {
          animation: none;
        }
      }
      /* the section rhythm: the blocks after the strip follow at the flow gap */
      af-notice,
      af-inline-error,
      af-skeleton-gate {
        margin-top: var(--af-info-flow);
      }
      :is(af-notice, af-inline-error) {
        padding-block: 0;
      }
      .sec-head + * {
        margin-top: 0;
      }
    `,
  ];

  @property({ attribute: false }) load: AlbumLoad = { status: "loading" };
  /** UPLOAD_JOINS_ROTATION is unsupported (Gen 1): one hint line. */
  @property({ type: Boolean }) gen1 = false;
  /** How the frame hangs; sets the tile shape. */
  @property({ reflect: true }) orientation: "portrait" | "landscape" = "portrait";
  @property({ type: Boolean }) admin = false;
  @property({ attribute: "settings-href" }) settingsHref = "";
  /** The panel's base path: a picture with a library copy links to it there. */
  @property({ attribute: "base-path" }) basePath = "";
  /** The frame page's own address, the way back of a picture opened from here. */
  @property() from = "";
  private readonly store = new StoreController(this);

  /**
   * no app account is connected (the store says "none"). The backend sends "none" to every non admin, so only an
   * admin's "none" is a fact. Outside the panel there is no store: then nothing is claimed.
   */
  private noApp(): boolean {
    try {
      return this.admin && this.store.state.appConnection === "none";
    } catch {
      return false;
    }
  }

  /**
   * The entry as the library holds its copy now. The list was fetched when the page opened; a copy trashed, restored
   * or deleted since then (from its own page, its toast or another browser) shows without asking the cloud again.
   */
  private current(e: FrameAlbum["entries"][number]): FrameAlbum["entries"][number] {
    let fate: string | undefined;
    try {
      fate = e.image_id ? this.store.state.fates[e.image_id] : undefined;
    } catch {
      return e;
    }
    if (!fate) return e;
    return { ...e, image_id: fate === "deleted" ? null : e.image_id, in_trash: fate === "trashed" };
  }

  /** The one small action of a notice: a link to `href`, for admins only. */
  private action(label: string, href: string, icon?: string): TemplateResult | typeof nothing {
    return this.admin ? html`<af-button size="sm" href=${href} icon=${icon ?? nothing} @click=${(e: MouseEvent) => navClick(e, this, href)}>${label}</af-button>` : nothing;
  }

  private head(count: string, fill: "ok" | "almost" | "full" | null): TemplateResult {
    const note = fill === "almost" ? `, ${t("frames.album.almostFull")}` : fill === "full" ? `, ${t("frames.album.full")}` : "";
    return html`<div class="sec-head">
      <h2 class="section-heading">${t("frames.album.title")} <af-help topic="help.frame.album" about=${t("frames.album.title")}></af-help></h2>
      <span class="count ${fill ?? ""}">${count}${note}</span>
    </div>`;
  }

  /** Pictures whose copy is in the trash are still on the frame: say it once under the strip. */
  private trashNotice(entries: FrameAlbum["entries"]): TemplateResult | typeof nothing {
    const n = entries.filter((e) => e.in_trash).length;
    if (!n) return nothing;
    return html`<af-notice
      class="trash-note"
      tone="neutral"
      text=${n === 1 ? t("frames.album.trashed.single") : t("frames.album.trashed.several", { n: formatNumber(n) })}
      detail=${t("frames.album.trashed.text")}
    ></af-notice>`;
  }

  override render(): TemplateResult | typeof nothing {
    const load = this.load;
    if (load.status === "error" && (load.code === "app_not_connected" || load.code === "app_auth_failed")) {
      // signed out and never connected: a notice in the section, the action only for those who can use it
      return load.code === "app_auth_failed"
        ? html`${this.head("", null)}<af-notice tone="warning" text=${t("frames.album.lost.title")} detail=${t("frames.album.lost.text")}
              >${this.action(t("frames.album.lost.action"), REAUTH_HREF, "external")}</af-notice
            >`
        : html`${this.head("", null)}<af-notice tone="neutral" text=${t("frames.album.connect.text")}>${this.action(t("frames.album.connect.action"), this.settingsHref)}</af-notice>`;
    }
    if (load.status === "error") {
      // the inline error's own af-retry bubbles out to the detail
      return html`${this.head("", null)}<af-inline-error
          headline=${t("frames.album.unavailable")}
          message=${t("frames.album.unavailable.text")}
          retry-label=${t("frames.album.unavailable.action")}
        ></af-inline-error>`;
    }
    if (load.status === "loading") {
      // the line only after 150 ms, then for at least 300 ms
      return html`${this.head("", null)}<af-skeleton-gate loading><af-progress-line slot="skeleton" text=${t("load.album.title")}></af-progress-line></af-skeleton-gate>`;
    }
    const { capacity } = load;
    const entries = load.entries.map((e) => this.current(e));
    const fill = albumFill(entries.length, capacity);
    const count = t("frames.album.count", { n: formatNumber(entries.length), max: formatNumber(capacity) });
    return html`${this.head(count, fill === "ok" ? null : fill)}
      <div class="strip" role="list">
        ${entries.map((e, i) => {
          const label = e.title ?? t("frames.album.slot", { n: i + 1 });
          const said = [label, e.on_frame ? t("frames.album.showing") : "", e.in_trash ? t("frames.album.inTrash") : ""].filter(Boolean).join(", ");
          const tip = e.image_id ? `${said}. ${t("frames.album.open")}` : said;
          const cls = `cell ${e.on_frame ? "on" : ""} ${e.in_trash ? "trashed" : ""}`;
          const thumb = html`<div class="thumb">
            <af-image src=${e.proxied_thumb_url} alt="" eager></af-image>
            ${e.in_trash ? html`<span class="mark" aria-hidden="true"><af-icon name="trash" size="16"></af-icon></span>` : nothing}
          </div>`;
          // the tooltip is the list item: a list owns its items directly
          if (!e.image_id) return html`<af-tooltip role="listitem" text=${tip}><div class=${cls} tabindex="0" aria-label=${tip}>${thumb}</div></af-tooltip>`;
          const href = withFrom(imageHref(this.basePath, e.image_id), this.from);
          return html`<af-tooltip role="listitem" text=${tip}><a class=${cls} href=${href} aria-label=${tip} @click=${(ev: MouseEvent) => navClick(ev, this, href)}>${thumb}</a></af-tooltip>`;
        })}
      </div>
      ${this.trashNotice(entries)}
      ${
        fill === "full" && this.noApp()
          ? html`<af-notice tone="warning" text=${t("frames.album.full.title")} detail=${t("frames.album.full.text")}>${this.action(t("frames.album.full.action"), this.settingsHref)}</af-notice>`
          : nothing
      }
      ${this.gen1 ? html`<af-notice tone="neutral" text=${t("frames.album.gen1")} help="help.frame.gen1Rotation"></af-notice>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-frame-album": AfFrameAlbum;
  }
}
