import { css, html, nothing, svg, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { t } from "../i18n";
import { AfElement, baseStyles, emit } from "../styles/base";
import "./af-icon";
import "./af-spinner";
import "./af-tooltip";

export interface SendTarget {
  id: string;
  name: string;
  orientation: "portrait" | "landscape";
}

/** The glyph of the ticked frames: one bezel per target shape. */
export type SendGlyph = "portrait" | "landscape" | "portraits" | "landscapes" | "mixed";

export function glyphOf(targets: readonly SendTarget[]): SendGlyph {
  const portrait = targets.filter((x) => x.orientation === "portrait").length;
  const landscape = targets.length - portrait;
  if (portrait && landscape) return "mixed";
  if (portrait) return portrait > 1 ? "portraits" : "portrait";
  return landscape > 1 ? "landscapes" : "landscape";
}

/**
 * The split send action: `[ glyph "An Büro links senden" │ ⌄ ]`. The main door sends, the
 * chevron door opens the "Senden an" list. The one filled button of a surface. The target is part of its
 * label and stays named while busy; only the name gives way when the room runs out.
 * `targets` are the ticked frames. Fires `af-send` and `af-pick`; a blocked door swallows its click and
 * explains itself through `disabledReason` (tooltip, and `aria-describedby` for assistive tech).
 */
@customElement("af-send-button")
export class AfSendButton extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: inline-flex;
        vertical-align: middle;
      }
      /* a disabled reason wraps the split in its tooltip: the tooltip takes the host's width, so a block send button
         still fills its column up to the content edge */
      af-tooltip {
        display: flex;
        flex: 1;
        min-width: 0;
      }
      .split {
        display: inline-flex;
        align-items: stretch;
        min-width: 0;
        width: 100%;
        height: var(--af-control-h);
        border-radius: var(--af-control-radius, var(--af-radius-sm));
        background-color: var(--af-primary);
        color: var(--af-text-on-primary);
      }
      .split:has(:focus-visible) {
        box-shadow: var(--af-focus-ring);
      }
      button {
        position: relative;
        display: inline-flex;
        align-items: center;
        border: 0;
        background-color: transparent;
        color: inherit;
        font: var(--af-type-ui);
        cursor: pointer;
        white-space: nowrap;
        transition: var(--af-state-transition);
        -webkit-tap-highlight-color: transparent;
      }
      button:focus-visible {
        outline: none;
        box-shadow: inset 0 0 0 var(--af-rule-w) var(--af-surface-raised);
      }
      .main {
        flex: 1;
        min-width: 0;
        gap: var(--af-space-2);
        padding: 0 var(--af-button-pad-x);
        border-radius: var(--af-control-radius, var(--af-radius-sm)) 0 0 var(--af-control-radius, var(--af-radius-sm));
      }
      :host([single]) .main {
        border-radius: var(--af-control-radius, var(--af-radius-sm));
      }
      .door {
        justify-content: center;
        width: var(--af-control-h);
        border-radius: 0 var(--af-control-radius, var(--af-radius-sm)) var(--af-control-radius, var(--af-radius-sm)) 0;
      }
      /* the divider, inset from top and bottom */
      .door::before {
        content: "";
        position: absolute;
        inset: var(--af-space-2) auto var(--af-space-2) 0;
        width: var(--af-line-w);
        background: var(--af-primary-divider);
      }
      .door af-icon {
        transition: transform var(--af-dur-fast) var(--af-ease-out);
      }
      :host([expanded]) .door af-icon {
        transform: rotate(180deg);
      }
      /* reduced motion: the transforms jump, colour and opacity still ease */
      @media (prefers-reduced-motion: reduce) {
        .door af-icon {
          transition: none;
        }
      }
      @media (hover: hover) {
        button:hover:not([aria-disabled="true"]) {
          background-color: var(--af-primary-hover);
        }
      }
      button:active:not([aria-disabled="true"]) {
        background-color: var(--af-primary-pressed);
      }
      .main:active:not([aria-disabled="true"]) .cell {
        transform: translateY(var(--af-press-shift));
      }
      button[aria-disabled="true"] {
        cursor: not-allowed;
      }
      :host([disabled]) .split {
        opacity: var(--af-disabled-opacity);
        filter: grayscale(1);
      }
      /* the resting and the busy label share one grid cell, so busy never changes the width */
      .cell {
        display: inline-grid;
        min-width: 0;
      }
      .cell > span {
        grid-area: 1 / 1;
        display: flex;
        align-items: center;
        min-width: 0;
      }
      .cell > [data-off] {
        visibility: hidden;
      }
      .name {
        min-width: var(--af-space-4);
        overflow: hidden;
        text-overflow: ellipsis;
      }
      /* the fixed words never shrink: only the name gives way, so "An" cannot be overprinted by it */
      .words {
        display: inline-flex;
        flex: none;
        white-space: pre;
      }
      .lead {
        display: grid;
        place-items: center;
        flex: none;
        width: var(--af-icon-size);
      }
      .glyph {
        width: var(--af-icon-size);
        height: var(--af-icon-sm);
      }
      /* narrow: the glyph goes, the chevron stays */
      :host([narrow]) .lead {
        display: none;
      }
      .bezel {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.5;
      }
      .pic {
        fill: currentColor;
        stroke: none;
        opacity: var(--af-glyph-picture);
      }
      .cover {
        fill: var(--af-primary);
      }
      .sr {
        position: absolute;
        width: var(--af-line-w);
        height: var(--af-line-w);
        overflow: hidden;
        clip-path: inset(50%);
      }
    `,
  ];

  /** The ticked frames. */
  @property({ attribute: false }) targets: SendTarget[] = [];
  @property({ type: Boolean, reflect: true }) busy = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ attribute: "disabled-reason" }) disabledReason = "";
  /** The "Senden an" list is open: the chevron turns. */
  @property({ type: Boolean, reflect: true }) expanded = false;
  /** Narrow screens hide the glyph; the chevron door stays (the label carries the target). */
  @property({ type: Boolean, reflect: true }) narrow = false;
  /** The bare word on the button ("Senden"); the accessible name still carries the target. For a bar with no room for a name. */
  @property({ type: Boolean, reflect: true }) compact = false;
  /** One fixed target and no list to open: the chevron door is not drawn and the main door takes the whole width. */
  @property({ type: Boolean, reflect: true }) single = false;

  private words(busy: boolean): { before: string; name: string; after: string } | string {
    const n = this.targets.length;
    if (n > 1) return t(busy ? "send.busyMany" : "send.many", { n });
    const name = this.targets[0]?.name ?? "";
    return { before: t(busy ? "send.busy.before" : "send.one.before"), name, after: t(busy ? "send.busy.after" : "send.one.after") };
  }

  private flat(busy: boolean): string {
    const w = this.words(busy);
    return typeof w === "string" ? w : `${w.before}${w.name}${w.after}`;
  }

  private layer(busy: boolean): TemplateResult {
    const w = this.compact ? t(busy ? "send.busyShort" : "send.short") : this.words(busy);
    const off = busy !== this.busy;
    return html`<span ?data-off=${off} aria-hidden=${off ? "true" : nothing}
      >${typeof w === "string" ? w : html`<span class="words">${w.before}</span><span class="name">${w.name}</span><span class="words">${w.after}</span>`}</span
    >`;
  }

  /** 20 by 16 drawn in the ink; the front bezel of a pair is filled with the button colour so it covers the back one. */
  private glyph(): TemplateResult {
    const portrait = (x: number, y: number, cover = false): TemplateResult =>
      svg`${cover ? svg`<rect class="cover" x=${x} y=${y} width="9" height="12" rx="1" />` : nothing}<rect class="pic" x=${x} y=${y} width="9" height="12" rx="1" /><rect class="bezel" x=${x} y=${y} width="9" height="12" rx="1" />`;
    const landscape = (x: number, y: number, cover = false): TemplateResult =>
      svg`${cover ? svg`<rect class="cover" x=${x} y=${y} width="12" height="9" rx="1" />` : nothing}<rect class="pic" x=${x} y=${y} width="12" height="9" rx="1" /><rect class="bezel" x=${x} y=${y} width="12" height="9" rx="1" />`;
    const kind = glyphOf(this.targets);
    const shapes = {
      portrait: portrait(5.5, 2),
      landscape: landscape(4, 3.5),
      portraits: svg`${portrait(2.5, 1.5)}${portrait(8.5, 2.5, true)}`,
      landscapes: svg`${landscape(1.5, 1.5)}${landscape(6.5, 5.5, true)}`,
      mixed: svg`${portrait(2.5, 1.5)}${landscape(7, 6, true)}`,
    }[kind];
    return html`<svg class="glyph" viewBox="0 0 20 16" aria-hidden="true" focusable="false" data-glyph=${kind}>${shapes}</svg>`;
  }

  private swallow(e: Event): boolean {
    if (!this.disabled && !this.busy) return false;
    e.preventDefault();
    e.stopImmediatePropagation();
    return true;
  }

  /** Alt and the down arrow open the list from either door, as in the editor. */
  private onKey(e: KeyboardEvent): void {
    if (e.altKey && e.key === "ArrowDown" && !this.swallow(e)) {
      e.preventDefault();
      emit(this, "af-pick");
    }
  }

  override render(): TemplateResult {
    const inert = this.disabled || this.busy;
    const reason = this.disabled ? this.disabledReason : "";
    const split = html`<div class="split" role="group" aria-label=${this.flat(false)} @keydown=${this.onKey}>
      <button
        class="main"
        type="button"
        aria-label=${this.flat(false)}
        aria-busy=${this.busy ? "true" : "false"}
        aria-disabled=${inert ? "true" : "false"}
        aria-describedby=${reason ? "reason" : nothing}
        @click=${(e: Event) => (this.swallow(e) ? undefined : emit(this, "af-send"))}
      >
        <span class="lead">${this.busy ? html`<af-spinner></af-spinner>` : this.glyph()}</span>
        <span class="cell">${this.layer(false)}${this.layer(true)}</span>
      </button>
      ${
        this.single
          ? nothing
          : html`<button
              class="door"
              type="button"
              aria-label=${t("send.chooseFrames")}
              aria-haspopup="dialog"
              aria-expanded=${this.expanded ? "true" : "false"}
              aria-disabled=${inert ? "true" : "false"}
              aria-describedby=${reason ? "reason" : nothing}
              @click=${(e: Event) => (this.swallow(e) ? undefined : emit(this, "af-pick"))}
            >
              <af-icon name="chevron-down"></af-icon>
            </button>`
      }
      ${reason ? html`<span class="sr" id="reason">${reason}</span>` : nothing}
    </div>`;
    return reason ? html`<af-tooltip text=${reason}>${split}</af-tooltip>` : split;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-send-button": AfSendButton;
  }
}
