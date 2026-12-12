import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles, emit } from "../styles/base";

export type HandleCorner = "nw" | "ne" | "sw" | "se";

/**
 * A drag handle. Two shapes: a `corner` knob that sits on the corner of its positioned
 * parent (the resize handle of a frame on the wall) and, without `corner`, a `bar` that is the grabber of a sheet
 * or panel. The pointer work is the view's: it listens for `@pointerdown` on the host (the event is composed) and
 * the handle only draws the knob, the cursor and the hit area (`--af-handle-hit`, `--af-target-min` on touch) and
 * keeps `touch-action: none`.
 * Keyboard: the arrow keys fire `af-nudge` with `{ dx, dy, big }` (Shift is a big step). With a `value` the
 * handle is a `role="slider"` (`aria-valuenow`, `min`, `max`, `step`, `axis`): the arrows along the axis change the
 * value inside the bounds and fire `af-change` with the new number. `expandable` and `expanded` make a bar the
 * toggle of the panel it grabs (`aria-expanded`; the click is the host's own).
 */
@customElement("af-resize-handle")
export class AfResizeHandle extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        --_knob: var(--af-mark-lg);
        --_hit: var(--af-handle-hit);
        display: block;
      }
      @media (pointer: coarse) {
        :host {
          --_hit: var(--af-target-min);
        }
      }
      button {
        position: relative;
        display: block;
        width: 100%;
        height: 100%;
        padding: 0;
        border: 0;
        background: none;
        touch-action: none;
        -webkit-tap-highlight-color: transparent;
      }
      /* corner: the hit area is centred on the corner of the positioned parent, the knob inside it */
      :host([corner]) {
        position: absolute;
        z-index: var(--af-z-local-4);
        width: var(--_hit);
        height: var(--_hit);
        margin: calc(var(--_hit) / -2);
      }
      :host([corner="nw"]) {
        left: 0;
        top: 0;
      }
      :host([corner="ne"]) {
        left: 100%;
        top: 0;
      }
      :host([corner="sw"]) {
        left: 0;
        top: 100%;
      }
      :host([corner="se"]) {
        left: 100%;
        top: 100%;
      }
      :host([corner="nw"]) button,
      :host([corner="se"]) button {
        cursor: nwse-resize;
      }
      :host([corner="ne"]) button,
      :host([corner="sw"]) button {
        cursor: nesw-resize;
      }
      .knob {
        position: absolute;
        left: 50%;
        top: 50%;
        width: var(--_knob);
        height: var(--_knob);
        margin: calc(var(--_knob) / -2);
        background: var(--af-surface-raised);
        border: var(--af-line-w) solid var(--af-text);
        transition: transform var(--af-dur-fast) var(--af-ease-std);
      }
      @media (hover: hover) {
        button:hover .knob {
          transform: scale(var(--af-handle-scale));
        }
      }
      button:focus-visible .knob {
        transform: scale(var(--af-handle-scale));
      }
      /* bar: the grabber of a sheet, one rule wide of ink in the middle of a full hit area */
      :host(:not([corner])) {
        width: var(--af-grabber-w);
        height: var(--_hit);
      }
      :host(:not([corner])) button {
        cursor: grab;
      }
      :host(:not([corner])) .knob {
        width: var(--af-grabber-w);
        height: var(--af-rule-w);
        margin: calc(var(--af-rule-w) / -2) calc(var(--af-grabber-w) / -2);
        border: 0;
        background: var(--af-line-strong);
      }
      :host(:not([corner])) button:active {
        cursor: grabbing;
      }
      button:focus-visible {
        outline: none;
        box-shadow: none;
      }
      button:focus-visible .knob {
        outline: var(--af-rule-w) solid var(--af-focus);
        outline-offset: var(--af-focus-offset);
      }
      :host([disabled]) {
        opacity: var(--af-disabled-opacity);
        pointer-events: none;
      }
      @media (prefers-reduced-motion: reduce) {
        .knob {
          transition: none;
        }
      }
    `,
  ];

  @property({ reflect: true }) corner?: HandleCorner;
  /** The accessible name ("Rahmen {name} skalieren"). */
  @property() label = "";
  /** A number makes the handle a slider. */
  @property({ type: Number }) value?: number;
  @property({ type: Number }) min = 0;
  @property({ type: Number }) max = 100;
  @property({ type: Number }) step = 1;
  /** The axis a slider moves along. */
  @property() axis: "x" | "y" = "x";
  /** A bar that opens and closes a panel: `aria-expanded` and the activate keys. */
  @property({ type: Boolean }) expandable = false;
  @property({ type: Boolean, reflect: true }) expanded = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  /** The corner handles of a frame are pointer first: out of the tab order, the frame's own keys resize. */
  @property({ type: Boolean, attribute: "pointer-only" }) pointerOnly = false;

  private onKey(e: KeyboardEvent): void {
    const dir = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const)[e.key as "ArrowLeft"];
    if (!dir) return;
    e.preventDefault();
    const big = e.shiftKey;
    if (this.value === undefined) {
      emit(this, "af-nudge", { dx: dir[0], dy: dir[1], big });
      return;
    }
    // along the axis only; right and down raise the value
    const along = this.axis === "x" ? dir[0] : dir[1];
    if (!along) return;
    const next = Math.min(this.max, Math.max(this.min, this.value + along * this.step * (big ? 10 : 1)));
    if (next === this.value) return;
    this.value = next;
    emit(this, "af-change", next);
  }

  override render(): TemplateResult {
    const slider = this.value !== undefined;
    return html`<button
      type="button"
      role=${slider ? "slider" : nothing}
      tabindex=${this.pointerOnly ? "-1" : nothing}
      aria-label=${this.label || nothing}
      aria-orientation=${slider ? (this.axis === "x" ? "horizontal" : "vertical") : nothing}
      aria-valuenow=${slider ? String(this.value) : nothing}
      aria-valuemin=${slider ? String(this.min) : nothing}
      aria-valuemax=${slider ? String(this.max) : nothing}
      aria-expanded=${this.expandable ? String(this.expanded) : nothing}
      ?disabled=${this.disabled}
      @keydown=${(e: KeyboardEvent) => this.onKey(e)}
    >
      <span class="knob" aria-hidden="true"></span>
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-resize-handle": AfResizeHandle;
  }
}
