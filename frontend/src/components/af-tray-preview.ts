import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, query, state } from "lit/decorators.js";
import { customElement } from "../define";
import type { ImageEntry } from "../api/contract";
import { t } from "../i18n";
import { AfElement, baseStyles, emit } from "../styles/base";
import { hasTopLayer } from "./top-layer";
import "./af-button";
import type { AfButton } from "./af-button";
import "./af-icon-button";
import "../views/library/strings";
import "../views/frames/strings";
import type { PreviewItem } from "../views/frames/tray-logic";

const SWIPE = 56;

/** The inner control of an `af-button` / `af-icon-button` host, which is what takes focus. */
const control = (host: Element | null | undefined): HTMLElement | null => host?.shadowRoot?.querySelector("button, a") ?? null;

/**
 * A picture of the library tray, large: contained on a dark neutral scrim in the browser's top layer, with its title
 * and where it comes from, close, previous and next (also the arrow keys, and a swipe on a touch screen) and the
 * primary "Auf Rahmen zeigen". It is a modal: focus starts inside and cycles inside, Escape or a click beside the
 * picture closes. The tray renders it only while it is open and refocuses the enlarge button on `tray-preview-close`.
 *
 * Fires `tray-preview-close` and `tray-preview-pick` ({ image }). It steps through the `items` it was given, the
 * pictures the tray had loaded when it opened (shortcut: no loading of further pages while stepping, when a
 * library grows past one page upgrade to a live list).
 */
@customElement("af-tray-preview")
class AfTrayPreview extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: contents;
      }
      .layer {
        position: fixed;
        inset: 0;
        z-index: var(--af-z-dialog);
        display: grid;
        grid-template: minmax(0, 1fr) / minmax(0, 1fr);
        width: 100%;
        height: 100%;
        max-width: none;
        max-height: none;
        margin: 0;
        padding: 0;
        border: 0;
        overflow: hidden;
        /* an opaque dark neutral ground the picture is judged on: the page behind does not show through at all */
        background: var(--af-viewer-ground);
        color: var(--af-on-image);
        outline: none;
        animation: preview-in var(--af-dur-base) var(--af-ease-out) both;
      }
      @keyframes preview-in {
        from {
          opacity: 0;
          transform: scale(var(--af-dialog-scale));
        }
      }
      .scrim {
        display: grid;
        place-items: center;
        min-width: 0;
        min-height: 0;
        --_side: var(--af-space-16);
        padding: var(--af-space-12) var(--_side);
      }
      .stage {
        display: grid;
        place-items: center;
        min-width: 0;
        max-width: 100%;
        touch-action: pan-y;
      }
      /* the picture and its caption and button form one group, as wide as the picture */
      .figure {
        display: grid;
        gap: var(--af-space-3);
        width: min-content;
        max-width: 100%;
      }
      img {
        display: block;
        justify-self: center;
        /* viewport units, not a percentage: a percentage would collapse the figure around it to nothing */
        max-width: calc(100vw - 2 * var(--_side));
        max-height: calc(100dvh - 2 * var(--af-space-12) - var(--af-space-16));
        object-fit: contain;
        border-radius: var(--af-radius-xs);
        box-shadow: var(--af-shadow-float);
        -webkit-user-drag: none;
        user-select: none;
        -webkit-user-select: none;
      }
      .bar {
        display: flex;
        align-items: center;
        gap: var(--af-space-4);
        justify-content: space-between;
        min-width: 0;
        contain: inline-size;
      }
      .caption {
        min-width: 0;
        display: grid;
      }
      .title,
      .source,
      .count {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .title {
        font: var(--af-type-ui-strong);
      }
      .source,
      .count {
        font: var(--af-type-meta);
        opacity: var(--af-dim-stale);
      }
      .close {
        position: absolute;
        top: var(--af-space-3);
        right: var(--af-space-3);
      }
      .step {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
      }
      .step.prev {
        left: var(--af-space-3);
      }
      .step.next {
        right: var(--af-space-3);
      }
      /* a phone: the picture fills the screen, the buttons sit on its edges */
      @media (width < 600px) {
        .scrim {
          --_side: var(--af-space-3);
          padding: var(--af-space-12) var(--_side) var(--af-space-3);
        }
        .figure {
          width: 100%;
        }
        .bar {
          flex-wrap: wrap;
        }
        .bar af-button {
          flex: 1 0 100%;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .layer {
          animation: none;
        }
      }
    `,
  ];

  /** The pictures to step through (the tray's current list). */
  @property({ attribute: false }) items: readonly PreviewItem[] = [];
  /** The picture it opens on. */
  @property({ type: Number }) start = 0;
  @state() private index = 0;
  @query(".layer") private layer?: HTMLElement;
  private swipeX: number | null = null;

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("start")) this.index = Math.min(Math.max(this.start, 0), Math.max(this.items.length - 1, 0));
  }

  protected override firstUpdated(): void {
    const layer = this.layer;
    if (layer && hasTopLayer(layer)) layer.showPopover();
    // focus starts on the main action; the layer itself holds it until that button has drawn its control
    layer?.focus();
    const pick = this.renderRoot.querySelector<AfButton>(".pick");
    void pick?.updateComplete.then(() => control(pick)?.focus());
  }

  private step(delta: number): void {
    const next = this.index + delta;
    if (next >= 0 && next < this.items.length) this.index = next;
  }

  private close = (): void => {
    emit(this, "tray-preview-close", undefined);
  };

  private pick = (): void => {
    const item = this.items[this.index];
    if (item) emit<{ image: ImageEntry }>(this, "tray-preview-pick", { image: item.image });
  };

  private onKeydown = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      this.close();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      this.step(e.key === "ArrowLeft" ? -1 : 1);
    } else if (e.key === "Tab") {
      // the page behind stays reachable by the browser, so the ends of the ring turn back to each other
      const ring = [...this.renderRoot.querySelectorAll("af-icon-button, af-button")].filter((h) => !h.hasAttribute("disabled"));
      const at = ring.indexOf((this.renderRoot as ShadowRoot).activeElement as Element);
      const edge = e.shiftKey ? at <= 0 : at === ring.length - 1;
      if (edge && ring.length) {
        e.preventDefault();
        control(ring[e.shiftKey ? ring.length - 1 : 0])?.focus();
      }
    }
  };

  private onScrimClick = (e: MouseEvent): void => {
    if ((e.target as HTMLElement).matches(".scrim, .stage")) this.close();
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.swipeX = e.pointerType === "mouse" ? null : e.clientX;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.swipeX == null) return;
    const dx = e.clientX - this.swipeX;
    this.swipeX = null;
    if (Math.abs(dx) >= SWIPE) this.step(dx < 0 ? 1 : -1);
  };

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    // the neighbours load while this one is looked at
    for (const n of [this.items[this.index - 1], this.items[this.index + 1]]) if (n) new Image().src = n.image.image_url;
  }

  override render(): TemplateResult | typeof nothing {
    const item = this.items[this.index];
    if (!item) return nothing;
    const last = this.items.length - 1;
    return html`<div class="layer" popover="manual" role="dialog" aria-modal="true" aria-label=${t("frames.preview.label")} tabindex="-1" @keydown=${this.onKeydown}>
      <af-icon-button class="close" tone="on-image" icon="close" label=${t("action.close")} shortcut="Esc" @click=${this.close}></af-icon-button>
      <af-icon-button class="step prev" tone="on-image" icon="previous" label=${t("lib.viewer.prev")} shortcut="←" ?disabled=${this.index <= 0} @click=${() => this.step(-1)}></af-icon-button>
      <af-icon-button class="step next" tone="on-image" icon="next" label=${t("lib.viewer.next")} shortcut="→" ?disabled=${this.index >= last} @click=${() => this.step(1)}></af-icon-button>
      <div class="scrim" @click=${this.onScrimClick}>
        <div class="stage" @pointerdown=${this.onPointerDown} @pointerup=${this.onPointerUp} @pointercancel=${() => (this.swipeX = null)}>
          <div class="figure">
            <img src=${item.image.image_url} alt=${item.title} draggable="false" />
            <div class="bar">
              <div class="caption">
                <span class="title">${item.title}</span>
                ${item.source ? html`<span class="source">${item.source}</span>` : nothing}
                <span class="count">${t("frames.preview.position", { n: this.index + 1, total: this.items.length })}</span>
              </div>
              <af-button class="pick" variant="primary" inverse @click=${this.pick}>${t("frames.preview.pick")}</af-button>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-tray-preview": AfTrayPreview;
  }
}
