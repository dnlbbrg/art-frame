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
import "../../components/af-image";
import "../../components/af-notice";
import "../../components/af-progress-line";
import "../../components/af-skeleton";
import "../../components/af-tooltip";
import { REAUTH_HREF } from "../../nav";
import { albumFill } from "./logic";
import { navClick } from "./ui";
import "./strings";

registerStrings({
  "load.album.title": ["Rahmen wird nach seinem Album gefragt", "Asking the frame for its album"],
});

export type AlbumLoad =
  | { status: "loading" }
  | { status: "ready"; entries: FrameAlbum["entries"]; capacity: number }
  | { status: "error"; code: string };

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
      .thumb {
        position: relative;
        aspect-ratio: 3 / 4;
        background: var(--af-surface-sunken);
        border-radius: var(--af-radius-xs);
        overflow: hidden;
        box-shadow: var(--af-shadow-thumb);
        transition: transform var(--af-dur-fast) var(--af-ease-std);
      }
      @media (hover: hover) {
        .cell:hover .thumb {
          transform: translateY(calc(-1 * var(--af-space-0)));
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
        .cell:hover .thumb {
          transform: none;
        }
      }
      /* the section rhythm: the blocks after the strip follow at the flow gap */
      af-notice,
      af-inline-error,
      af-skeleton-gate {
        margin-top: var(--af-info-flow);
      }
      af-notice {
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

  /** The one small action of a notice: a link to `href`, for admins only. */
  private action(label: string, href: string, icon?: string): TemplateResult | typeof nothing {
    return this.admin
      ? html`<af-button size="sm" href=${href} icon=${icon ?? nothing} @click=${(e: MouseEvent) => navClick(e, this, href)}>${label}</af-button>`
      : nothing;
  }

  private head(count: string, fill: "ok" | "almost" | "full" | null): TemplateResult {
    const note = fill === "almost" ? `, ${t("frames.album.almostFull")}` : fill === "full" ? `, ${t("frames.album.full")}` : "";
    return html`<div class="sec-head">
      <h2 class="section-heading">${t("frames.album.title")} <af-help topic="help.frame.album" about=${t("frames.album.title")}></af-help></h2>
      <span class="count ${fill ?? ""}">${count}${note}${fill === "full" ? html` <af-help topic="help.frame.full"></af-help>` : nothing}</span>
    </div>`;
  }

  override render(): TemplateResult | typeof nothing {
    const load = this.load;
    if (load.status === "error" && (load.code === "app_not_connected" || load.code === "app_auth_failed")) {
      // signed out and never connected: a notice in the section, the action only for those who can use it
      return load.code === "app_auth_failed"
        ? html`${this.head("", null)}<af-notice tone="warning" text=${t("frames.album.lost.title")} detail=${t("frames.album.lost.text")}
            >${this.action(t("frames.album.lost.action"), REAUTH_HREF, "external")}</af-notice
          >`
        : html`${this.head("", null)}<af-notice tone="neutral" text=${t("frames.album.connect.text")}
            >${this.action(t("frames.album.connect.action"), this.settingsHref)}</af-notice
          >`;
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
      return html`${this.head("", null)}<af-skeleton-gate loading
        ><af-progress-line slot="skeleton" text=${t("load.album.title")}></af-progress-line
      ></af-skeleton-gate>`;
    }
    const { entries, capacity } = load;
    const fill = albumFill(entries.length, capacity);
    const count = t("frames.album.count", { n: formatNumber(entries.length), max: formatNumber(capacity) });
    return html`${this.head(count, fill === "ok" ? null : fill)}
      <div class="strip" role="list">
        ${entries.map((e, i) => {
          const label = e.title ?? t("frames.album.slot", { n: i + 1 });
          const tip = e.on_frame ? `${label}, ${t("frames.album.showing")}` : label;
          return html`<af-tooltip text=${tip}>
            <div class="cell ${e.on_frame ? "on" : ""}" role="listitem" tabindex="0" aria-label=${tip}>
              <div class="thumb"><af-image src=${e.proxied_thumb_url} alt="" eager></af-image></div>
            </div>
          </af-tooltip>`;
        })}
      </div>
      ${fill === "full" && this.noApp()
        ? html`<af-notice tone="warning" text=${t("frames.album.full.title")} detail=${t("frames.album.full.text")}
            >${this.action(t("frames.album.full.action"), this.settingsHref)}</af-notice
          >`
        : nothing}
      ${this.gen1 ? html`<af-notice tone="neutral" text=${t("frames.album.gen1")}><af-help topic="help.frame.gen1Rotation"></af-help></af-notice>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-frame-album": AfFrameAlbum;
  }
}
