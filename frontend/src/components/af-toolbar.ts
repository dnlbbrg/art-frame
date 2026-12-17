import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../define";
import { DUR, EASE, play } from "../styles/motion";
import { CUT_IN } from "./outlet-engine";
import type { PanelSize } from "../data/layout";
import { t } from "../i18n";
import { navItemFor, SECTIONS, sectionHref, type RouteId } from "../nav";
import { AfElement, baseStyles, emit } from "../styles/base";
import { NavigateEvent, type NavMode } from "../events";
import { TOOLBAR_BACK_EVENT, type ToolbarBack } from "../views/mobile/chrome";
import "./af-button";
import "./af-icon-button";
import "./af-brand-mark";
import "./af-segmented-nav";

/** How the shell shows the request budget: hidden below 70 %, a quiet line to 85 %, then yellow, red when spent. */
export function budgetLineLevel(fraction: number): "hidden" | "watch" | "tight" | "over" {
  return fraction >= 1 ? "over" : fraction >= 0.85 ? "tight" : fraction >= 0.7 ? "watch" : "hidden";
}

/**
 * Toolbar. Wide and medium: brand, section navigation, upload and settings.
 * Upload is one icon button on every screen; files can also be dropped anywhere.
 * Narrow: HA menu button, page title and contextual actions (section navigation moves to the
 * bottom navigation). It follows the workbench look, not HA's app header.
 */
@customElement("af-toolbar")
export class AfToolbar extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        position: relative;
        display: block;
        flex: none;
        z-index: var(--af-z-toolbar);
        height: var(--af-toolbar-h);
        background: var(--af-surface-raised);
        border-bottom: var(--af-border);
      }
      header {
        /* the current page rule of an icon button (settings) sits on the bar's bottom edge, where the
           section tabs draw theirs: from the centred button's bottom down to the 1 px border */
        --af-current-rule-bottom: calc((var(--af-control-h) + var(--af-line-w) - var(--af-toolbar-h)) / 2);
        display: flex;
        align-items: center;
        gap: var(--af-space-6);
        height: 100%;
        /* the page edges (--af-edge): the brand mark and the last icon's glyph meet every view's content */
        padding-inline: var(--af-edge);
      }
      :host([size="narrow"]) header {
        gap: var(--af-space-1);
      }
      /* an icon button at either end of the bar hangs by its glyph's inset, so the glyph (not the
         invisible button box) meets the page edge, the way the brand mark does */
      header > af-icon-button:first-child {
        margin-inline-start: calc((var(--af-icon-size) - var(--af-control-h)) / 2);
      }
      /* a back chevron draws only the middle of its box: it hangs by that blank too */
      header > af-icon-button[icon="previous"]:first-child {
        margin-inline-start: calc((var(--af-icon-size) - var(--af-control-h)) / 2 - var(--af-chevron-blank) * var(--af-icon-size));
      }
      .settings {
        margin-inline-end: calc((var(--af-icon-size) - var(--af-control-h)) / 2);
      }
      .brand {
        display: inline-flex;
        align-items: center;
        gap: var(--af-space-2);
        /* the hover layer reaches a step past the mark; the margin gives it back, so the mark stays on the gutter */
        padding: var(--af-space-1) var(--af-space-2);
        margin-inline-start: calc(-1 * var(--af-space-2));
        border-radius: var(--af-radius-sm);
        color: var(--af-text);
        font: var(--af-type-subhead);
        letter-spacing: var(--af-track-title);
        text-decoration: none;
        white-space: nowrap;
        transition: var(--af-state-transition);
      }
      /* the brand is a link home with the quiet button's cue: the hover layer, never an underline */
      @media (hover: hover) {
        .brand:hover:not(:active) {
          background-color: var(--af-layer-hover);
        }
      }
      .brand:active {
        background-color: var(--af-layer-pressed);
      }
      af-segmented-nav {
        flex: none;
        height: 100%;
      }
      .spacer {
        flex: 1;
      }
      /* a medium panel down to 600 px (a phone held sideways, a tablet beside Home Assistant's sidebar): the bar gives up
         the product's name first, then the air between the sections and the mark where Home Assistant's menu button
         stands before it. Upload and settings never leave the bar. */
      @container (width < 900px) {
        .brand .word {
          display: none;
        }
      }
      @container (width < 640px) {
        af-segmented-nav {
          --af-nav-gap: var(--af-space-1);
        }
        .brand.beside-menu {
          display: none;
        }
        .spacer {
          margin-inline-start: calc(-1 * var(--af-space-6));
        }
      }
      .actions {
        display: flex;
        align-items: center;
        gap: var(--af-space-1);
      }
      /* Narrow: the page's actions come and go with the page, so a box around them moved its left
         edge by 48 px per action on every page change (a layout shift). Without
         the box only the actions themselves move; the settings button stays at the end. The header
         gap equals the actions gap. */
      :host([size="narrow"]) .actions {
        display: contents;
      }
      /* Request budget in the shell: a 2 px line just under the bar, from 70 %. */
      .budget {
        position: absolute;
        left: 0;
        right: 0;
        top: 100%;
        height: var(--af-rule-w);
        background: var(--af-text-3);
        transform: scaleX(var(--f));
        transform-origin: left center;
        opacity: 0;
        cursor: pointer;
        transition:
          transform var(--af-dur-slow) var(--af-ease-out),
          opacity var(--af-dur-base) var(--af-ease-std),
          background-color var(--af-dur-color) var(--af-ease-std);
      }
      /* a 10 px strip to tap, centred on the line */
      .budget::after {
        content: "";
        position: absolute;
        inset: calc(-1 * var(--af-space-1)) 0;
      }
      .budget[data-level="watch"],
      .budget[data-level="tight"],
      .budget[data-level="over"] {
        opacity: 1;
      }
      .budget[data-level="tight"] {
        background: var(--af-warning);
      }
      .budget[data-level="over"] {
        background: var(--af-danger);
      }
      .settings {
        position: relative;
        display: inline-flex;
      }
      /* a dot on the settings button, never a pill */
      .settings::after {
        content: "";
        position: absolute;
        top: var(--af-space-2);
        right: var(--af-space-2);
        width: var(--af-mark);
        height: var(--af-mark);
        border-radius: var(--af-radius-round);
        box-shadow: var(--af-ring-cutout);
        background: var(--dot, transparent);
        transform: scale(0);
        pointer-events: none;
        transition: transform var(--af-dur-base) var(--af-ease-out);
      }
      .settings[data-level="tight"]::after {
        --dot: var(--af-warning);
        transform: none;
      }
      .settings[data-level="over"]::after {
        --dot: var(--af-danger);
        transform: none;
      }
      @media (prefers-reduced-motion: reduce) {
        .budget,
        .settings::after {
          transition: none;
        }
      }
      /* the title switches with the page (at commit) in place, never moving; one title at a time */
      .page-title {
        display: grid;
        flex: 1;
        min-width: 0;
        margin: 0 0 0 var(--af-space-1);
        font: var(--af-type-subhead);
      }
      /* the back chevron of a pushed page fades in where the menu button was */
      .back {
        animation: back-in var(--af-dur-title) var(--af-ease-out);
      }
      @keyframes back-in {
        from {
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .back {
          animation: none;
        }
      }
      .page-title > span {
        grid-area: 1 / 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    `,
  ];

  @property({ reflect: true }) size: PanelSize = "wide";
  @property({ attribute: "base-path" }) basePath = "/artframe-studio";
  @property() current: RouteId = "wall";
  /** HA's own menu button is needed (HA `narrow`). */
  @property({ type: Boolean, attribute: "ha-menu" }) haMenu = false;
  @property() pageTitle = "";
  @property({ type: Boolean, attribute: "can-upload" }) canUpload = true;
  /** The page's own name of the upload target ("In „Urlaub“ hochladen"); empty says "Hochladen". */
  @property({ attribute: false }) uploadLabel = "";
  /** Share of today's request budget in use, 0 to 1 (and above when spent). */
  @property({ type: Number }) budget = 0;
  /** Ways back announced by pushed pages, by their toolbar title. */
  @state() private backs = new Map<string, ToolbarBack>();

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener(TOOLBAR_BACK_EVENT, this.onBack as EventListener);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener(TOOLBAR_BACK_EVENT, this.onBack as EventListener);
  }

  private onBack = (e: CustomEvent<ToolbarBack>): void => {
    const next = new Map(this.backs);
    if (e.detail.href) next.set(e.detail.title, e.detail);
    else next.delete(e.detail.title);
    this.backs = next;
  };

  /**
   * A new title replaces the old one in its frame and settles in from a readable opacity, the same
   * way the page under it does (outlet-engine.ts CUT_IN). The old title never fades over it: two
   * names at once read as a double exposure ("Bibliothek" over "Rahmen" at once).
   */
  protected override updated(changed: PropertyValues<this>): void {
    const old = changed.get("pageTitle");
    if (!changed.has("pageTitle") || !old || old === this.pageTitle || this.size !== "narrow") return;
    const fresh = this.renderRoot.querySelector<HTMLElement>(".page-title > .in");
    if (fresh) play(fresh, [{ opacity: CUT_IN.from.narrow }, { opacity: 1 }], { duration: DUR.title, easing: EASE.out });
  }

  private navigate(href: string, mode?: NavMode): void {
    this.dispatchEvent(new NavigateEvent(href, mode));
  }

  override render(): TemplateResult {
    const narrow = this.size === "narrow";
    const items = SECTIONS.map((s) => ({ id: s.id, label: t(s.labelKey), href: sectionHref(this.basePath, s.id) }));
    const menu = this.haMenu ? html`<af-icon-button icon="menu" label=${t("nav.haMenu")} @click=${() => emit(this, "hass-toggle-menu")}></af-icon-button>` : nothing;
    const level = budgetLineLevel(this.budget);
    const settingsHref = sectionHref(this.basePath, "settings");
    const settings = html`<span class="settings" data-level=${level}
      ><af-icon-button
        icon="settings"
        label=${t(level === "over" ? "nav.settingsExhausted" : level === "tight" ? "nav.settingsTight" : "nav.settings")}
        shortcut="G"
        ?current=${this.current === "settings"}
        @click=${() => this.navigate(settingsHref)}
      ></af-icon-button
    ></span>`;
    const line = html`<div class="budget" data-level=${level} style="--f:${Math.min(1, Math.max(0, this.budget))}" aria-hidden="true" @click=${() => this.navigate(settingsHref)}></div>`;

    if (narrow) {
      // a pushed page (frame detail) whose title is shown: the chevron back replaces the menu button
      const back = this.backs.get(this.pageTitle);
      return html`<header role="banner">
        ${back?.href ? html`<af-icon-button class="back" icon="previous" label=${back.label ?? back.href} @click=${() => this.navigate(back.href!, "back")}></af-icon-button>` : menu}
        <div class="page-title" aria-hidden="true"><span class="in">${this.pageTitle}</span></div>
        <div class="actions"><slot name="actions"></slot>${settings}</div>
      </header>`;
    }
    return html`<header role="banner" style="container-type:inline-size">
        ${menu}
        <a
          class="brand ${this.haMenu ? "beside-menu" : ""}"
          aria-label=${t("brand")}
          href=${sectionHref(this.basePath, "wall")}
          @click=${(e: MouseEvent) => {
            if (e.button === 0 && !e.metaKey && !e.ctrlKey) {
              e.preventDefault();
              this.navigate(sectionHref(this.basePath, "wall"));
            }
          }}
          ><af-brand-mark></af-brand-mark><span class="word">${t("brand")}</span></a
        >
        <af-segmented-nav .items=${items} current=${navItemFor(this.current)} label=${t("nav.main")}></af-segmented-nav>
        <span class="spacer"></span>
        <div class="actions">
          <slot name="actions"></slot>
          ${this.canUpload ? html`<af-icon-button icon="upload" label=${this.uploadLabel || t("action.upload")} shortcut="U" @click=${() => emit(this, "af-upload")}></af-icon-button>` : nothing}
          ${settings}
        </div>
      </header>
      ${line}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-toolbar": AfToolbar;
  }
}
