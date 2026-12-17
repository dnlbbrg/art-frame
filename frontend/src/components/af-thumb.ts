import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import type { ImageEntry } from "../api/contract";
import { AfElement, baseStyles, emit } from "../styles/base";
import { pictureFocus } from "../styles/focus";
import "./af-icon";
import "./af-image";
import { radioStops, rovingNext } from "./roving";

/**
 * A selectable picture tile. The host is the tile: it takes the neutral picture focus,
 * settles on press and, when `selected`, steps the picture in with the neutral ring (never red, no wash).
 * `selectable` adds the check; in `selecting` mode a click toggles, otherwise it fires `af-activate`.
 * Slots: `media` (anything but a picture: a frame, an icon), `overlay` (chips, on top), `caption` and `meta` (below).
 * `radio` makes it one choice of a `role="radiogroup"` (arrows move and choose, one tab stop), `pressed` a toggle
 * (`aria-pressed`), `bare` only the interactive surface around slotted content (a frame on the wall, a bar of a
 * chart): no box, check or hover layer. Clicks, double clicks and pointer events are the host's own: a view listens
 * on `af-thumb` for `@dblclick`, `@pointerdown` or `@dragstart`.
 * `<af-thumb .image=${entry} selectable ?selected=${on} ratio="3/4"><af-chip slot="overlay">…</af-chip></af-thumb>`
 */
@customElement("af-thumb")
export class AfThumb extends AfElement {
  static override styles = [
    baseStyles,
    pictureFocus(":host"),
    css`
      :host {
        position: relative;
        display: block;
        border-radius: var(--af-radius-xs);
        cursor: pointer;
        transition: var(--af-state-transition);
        -webkit-tap-highlight-color: transparent;
      }
      :host(:active:not([bare], [still])) .media {
        transform: scale(var(--af-press-scale));
      }
      :host([disabled]) {
        opacity: var(--af-disabled-opacity);
        cursor: not-allowed;
      }
      :host([still]) {
        cursor: default;
      }
      :host([bare]) {
        border-radius: 0;
      }
      :host([bare]) .media {
        aspect-ratio: auto;
        overflow: visible;
        background: none;
      }
      :host([bare]) .media::after,
      :host([bare]) .check,
      :host([bare]) .overlay {
        display: none;
      }
      ::slotted([slot="media"]) {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      :host([bare]) ::slotted([slot="media"]) {
        position: static;
      }
      .media {
        position: relative;
        aspect-ratio: var(--_ratio, 1);
        border-radius: inherit;
        overflow: hidden;
        background: var(--af-surface-sunken);
        transition: transform var(--af-dur-fast) var(--af-ease-std);
      }
      af-image {
        position: absolute;
        inset: 0;
      }
      .media::after {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: inherit;
        background: var(--af-layer-hover);
        opacity: 0;
        pointer-events: none;
        transition: opacity var(--af-dur-state) var(--af-ease-state);
      }
      @media (hover: hover) {
        :host(:hover:not([disabled], [still])) .media::after {
          opacity: 1;
        }
      }
      :host([selected]:not([bare])) .media {
        transform: scale(var(--af-select-scale));
      }
      /* the picture area: the ring sits on its edge, round the stepped in picture, and a caption stays outside it */
      .frame {
        position: relative;
        border-radius: inherit;
      }
      .frame::after {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: inherit;
        box-shadow: var(--af-ring-select);
        opacity: 0;
        pointer-events: none;
        transition: opacity var(--af-dur-state) var(--af-ease-state);
      }
      :host([selected]:not([bare])) .frame::after {
        opacity: 1;
      }
      :host([dim]) .media {
        opacity: var(--af-dim-stale);
      }
      :host([dragging]) .media {
        opacity: var(--af-ghost-opacity);
      }
      .check {
        position: absolute;
        z-index: var(--af-z-local-3);
        left: var(--af-space-2);
        top: var(--af-space-2);
        display: grid;
        place-items: center;
        width: var(--af-check-size);
        height: var(--af-check-size);
        border: var(--af-rule-w) solid var(--af-on-image);
        border-radius: var(--af-radius-xs);
        background: var(--af-on-image-edge);
        color: transparent;
        pointer-events: none;
        opacity: 0;
        transition: var(--af-state-transition);
        --af-icon-px: var(--af-icon-sm);
      }
      :host([selecting]) .check,
      :host([selected]) .check {
        opacity: 1;
      }
      /* choosing answers in the same frame; only letting go fades */
      :host([selected]) .check,
      :host([selected]:not([bare])) .frame::after {
        transition: none;
      }
      :host([selected]) .check {
        background: var(--af-picture-select);
        color: var(--af-surface-raised);
      }
      :host([narrow]) .check {
        left: var(--af-space-1);
        top: var(--af-space-1);
        width: var(--af-check-size-narrow);
        height: var(--af-check-size-narrow);
      }
      .overlay {
        position: absolute;
        z-index: var(--af-z-local-2);
        inset: var(--af-space-1) var(--af-space-1) auto auto;
        display: flex;
        gap: var(--af-space-1);
      }
      .caption {
        display: block;
        padding-top: var(--af-space-1);
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      .meta {
        display: block;
        font: var(--af-type-meta);
        color: var(--af-text-3);
      }
      @media (prefers-reduced-motion: reduce) {
        .media {
          transition: none;
        }
      }
    `,
  ];

  /** The picture: its signed thumbnail, the average colour and the near white edge hairline. */
  @property({ attribute: false }) image?: ImageEntry;
  /** The accessible name when no caption names the picture. */
  @property() label = "";
  /** CSS aspect ratio of the tile, "3/4". */
  @property() ratio = "1";
  /** The width the picture is shown at, for the browser's choice between thumbnail and full picture. */
  @property() sizes = "100vw";
  @property({ type: Boolean, reflect: true }) selectable = false;
  /** One choice of a radiogroup: `selected` is exposed as `aria-checked`, the arrow keys move and choose. */
  @property({ type: Boolean, reflect: true }) radio = false;
  /** A toggle: `selected` is exposed as `aria-pressed`. */
  @property({ type: Boolean, reflect: true }) pressed = false;
  /** Only the interactive surface: no box, check or hover layer, the slotted content is the tile. */
  @property({ type: Boolean, reflect: true }) bare = false;
  /** A picture to look at, never to press: no button role, no tab stop, no hover and no events of its own. */
  @property({ type: Boolean, reflect: true }) still = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  /** Not a tab stop: its group (the library tray) keeps one stop and moves between its tiles with the arrow keys. */
  @property({ type: Boolean, attribute: "no-tab" }) noTab = false;
  @property({ type: Boolean, reflect: true }) selected = false;
  /** Selection mode: a click toggles instead of activating. */
  @property({ type: Boolean, reflect: true }) selecting = false;
  @property({ type: Boolean, reflect: true }) dim = false;
  @property({ type: Boolean, reflect: true }) dragging = false;
  @property({ type: Boolean }) eager = false;

  override connectedCallback(): void {
    super.connectedCallback();
    this.tabIndex = 0;
    // capture: a click on a disabled tile never reaches the listeners a view put on the host
    this.addEventListener("click", this.guard, true);
    this.addEventListener("click", this.onClick);
    this.addEventListener("keydown", this.onKey);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("click", this.guard, true);
    this.removeEventListener("click", this.onClick);
    this.removeEventListener("keydown", this.onKey);
  }

  protected override updated(): void {
    const choice = this.radio || this.selectable;
    this.setAttribute("role", this.radio ? "radio" : this.selectable ? "checkbox" : "button");
    if (choice) this.setAttribute("aria-checked", String(this.selected));
    else this.removeAttribute("aria-checked");
    if (this.pressed && !choice) this.setAttribute("aria-pressed", String(this.selected));
    else this.removeAttribute("aria-pressed");
    if (this.disabled) this.setAttribute("aria-disabled", "true");
    else this.removeAttribute("aria-disabled");
    if (this.label) this.setAttribute("aria-label", this.label);
    if (this.still)
      for (const name of ["role", "tabindex", "aria-label"]) this.removeAttribute(name); // its caption is read as text
    else if (this.radio) this.syncStops();
    else this.tabIndex = this.disabled || this.noTab ? -1 : 0;
  }

  private readonly guard = (e: Event): void => {
    if (!this.disabled) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  /** The radios of this tile's radiogroup, in document order. */
  private radios(): AfThumb[] {
    const group = this.closest('[role="radiogroup"]');
    return group ? [...group.querySelectorAll<AfThumb>("af-thumb[radio]")] : [this];
  }

  /** One tab stop for the group: the chosen tile, or the first one while nothing is chosen. */
  private syncStops(): void {
    const radios = this.radios();
    const stops = radioStops(radios);
    radios.forEach((r, i) => (r.tabIndex = stops[i] ? 0 : -1));
  }

  private readonly onClick = (): void => {
    if (this.still) return;
    if (this.selectable && this.selecting) {
      this.selected = !this.selected;
      emit(this, "af-toggle", { selected: this.selected });
    } else emit(this, "af-activate");
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if (this.disabled || this.still) return;
    if (this.radio) {
      const radios = this.radios().filter((r) => !r.disabled);
      const next = rovingNext(e.key, radios.indexOf(this), radios.length);
      if (next >= 0) {
        e.preventDefault();
        radios[next]?.focus();
        radios[next]?.click();
        return;
      }
    }
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    this.click();
  };

  override render(): TemplateResult {
    const img = this.image;
    return html`<div class="frame">
        <div class="media" style="--_ratio:${this.ratio}">
          ${
            img
              ? html`<af-image
                  src=${img.image_url ?? ""}
                  thumb=${img.thumb_url ?? ""}
                  sizes=${this.sizes}
                  avg-color=${img.avg_color ?? ""}
                  .focal=${img.focal ?? [0.5, 0.5]}
                  ?edge-light=${img.edge_light ?? false}
                  ?eager=${this.eager}
                  alt=""
                ></af-image>`
              : nothing
          }
          <slot name="media"></slot>
        </div>
        ${this.selectable ? html`<span class="check" aria-hidden="true"><af-icon name="check"></af-icon></span>` : nothing}
        <span class="overlay"><slot name="overlay"></slot></span>
      </div>
      <span class="caption"><slot name="caption"></slot></span>
      <span class="meta"><slot name="meta"></slot></span>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-thumb": AfThumb;
  }
}
