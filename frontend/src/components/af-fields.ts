import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles, emit } from "../styles/base";
import { formatNumber, t } from "../i18n";
import { fieldStyles } from "./af-field-styles";
import "./af-icon";
import "./af-icon-button";

let uid = 0;
const nextId = (p: string): string => `${p}-${++uid}`;

/**
 * Text field: the one field of the panel. `field` is 40 px (44 narrow), sheet fill, strong
 * border, 16 px text so iOS never zooms. `search` has no box, a bottom rule, a leading search icon and a clear button;
 * `/` focuses it on desktop (handled by the shell). `inline` renames text where it stands: no box at rest, and the
 * box hangs by its padding and border so the text sits exactly where plain text would, at rest, on hover and while
 * typing. `value` is the number field: a figure of fixed width (`chars`) in tabular figures with its unit inside the
 * box, optionally a menu chevron in the same box (`menu`, fires `af-menu` with the chevron as anchor).
 * Interaction states: hover darkens the border (the one cue), focus draws the 2 px ink ring,
 * error is the red border, disabled dims the box and takes no hover.
 */
@customElement("af-field")
export class AfField extends AfElement {
  static override styles = [
    baseStyles,
    fieldStyles,
  ];

  @property() label = "";
  @property() value = "";
  @property() placeholder = "";
  @property() helper = "";
  @property({ type: Boolean, reflect: true }) error = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  /** `decimal` is a text input with the decimal keypad that takes "1,5" and "1.5" (no native spinner or rounding). */
  @property() type = "text";
  @property({ reflect: true }) variant: "field" | "search" | "inline" | "value" = "field";
  /** Value field: the figure's width in characters (tabular), so the box never changes with the value. */
  @property({ type: Number }) chars = 4;
  /** Value field: how a number shows ("+12", "−1,5"); the default writes it the way the language does. */
  @property({ attribute: false }) format?: (n: number) => string;
  /** Value field: a menu chevron inside the box; a click fires `af-menu` with the chevron as anchor. */
  @property({ type: Boolean, reflect: true }) menu = false;
  /** Accessible name of the menu chevron. */
  @property({ attribute: "menu-label" }) menuLabel = "";
  /** Number field with a minus and a plus button; `min`, `max` and `step` bound them. */
  @property({ type: Boolean, reflect: true }) stepper = false;
  @property({ type: Number }) min?: number;
  @property({ type: Number }) max?: number;
  @property({ type: Number }) step = 1;
  /** Suffix after the figure ("min", "%"). */
  @property() unit = "";
  /** The value when the field got focus: inline Escape puts it back. */
  private entered = "";
  @property() autocomplete = "off";
  /** Character limit of the input (none when unset). */
  @property({ type: Number }) maxlength?: number;
  /** Accessible name for a field without a visible label (the search variant names itself). */
  @property({ attribute: "aria-name" }) ariaName = "";
  private readonly fid = nextId("af-field");

  override focus(): void {
    this.renderRoot.querySelector("input")?.focus();
  }

  /** Moves a number by `dir` steps inside min and max; the result is a plain input event. */
  private nudge(dir: 1 | -1): void {
    const now = Number(this.value) || 0;
    // rounded so a decimal step (0.1) does not leave float noise; whole steps are unchanged
    const next = Math.min(this.max ?? Infinity, Math.max(this.min ?? -Infinity, Number((now + dir * this.step).toFixed(6))));
    this.value = String(next);
    emit(this, "af-input", this.value);
  }

  /** Decimal mode: the figure the way the language writes it ("1,5"); `value` itself stays a plain "1.5". */
  private shown(): string {
    const n = Number(this.value);
    if (this.value.trim() === "" || !Number.isFinite(n)) return "";
    return this.format ? this.format(n) : formatNumber(n, { maximumFractionDigits: 2 });
  }

  /** Decimal mode: a typed "1,5" or "1.5" becomes the plain number; anything else is an empty value. */
  private onChange(e: Event): void {
    if (this.type !== "decimal") return;
    // a shown "+12" or "−1,5" types back: the sign, the typographic minus and the unit are read as written
    const text = (e.target as HTMLInputElement).value.trim().replace(this.unit, "").replace("\u2212", "-").replace(/^\+/, "").replace(",", ".").trim();
    const n = text === "" ? NaN : Number(text);
    this.value = Number.isFinite(n) ? String(Math.min(this.max ?? Infinity, Math.max(this.min ?? -Infinity, n))) : "";
    (e.target as HTMLInputElement).value = this.shown();
    emit(this, "af-input", this.value);
  }

  private onKey(e: KeyboardEvent): void {
    if (this.variant !== "inline" && this.variant !== "value") return;
    const input = e.target as HTMLInputElement;
    if (e.key === "Enter") {
      e.preventDefault();
      emit(this, "af-commit", this.value);
      input.blur();
    } else if (e.key === "Escape") {
      e.stopPropagation();
      this.value = this.entered;
      // the typed text goes too, so the blur after it is no change that would commit it
      input.value = this.type === "decimal" ? this.shown() : this.value;
      emit(this, "af-input", this.value);
      input.blur();
    }
  }

  private onInput(e: Event): void {
    if (this.type === "decimal") return;
    this.value = (e.target as HTMLInputElement).value;
    emit(this, "af-input", this.value);
  }

  override render(): TemplateResult {
    const search = this.variant === "search";
    const decimal = this.type === "decimal";
    const step = this.stepper && (this.type === "number" || decimal);
    return html`${this.label && !search ? html`<label for=${this.fid}>${this.label}</label>` : nothing}
      <div class="box" style=${this.variant === "value" ? `--_chars:${this.chars}` : nothing}>
        ${search ? html`<af-icon class="lead" name="search"></af-icon>` : nothing}
        ${step
          ? html`<af-icon-button size="sm" icon="minus" label=${t("action.decrease")} ?disabled=${this.disabled || (this.min !== undefined && Number(this.value) <= this.min)} @click=${() => this.nudge(-1)}></af-icon-button>`
          : nothing}
        <input
          id=${this.fid}
          class=${decimal || this.type === "number" ? "num" : nothing}
          .value=${decimal ? this.shown() : this.value}
          type=${search ? "search" : decimal ? "text" : this.type}
          inputmode=${decimal ? "decimal" : nothing}
          placeholder=${this.placeholder}
          autocomplete=${this.autocomplete}
          ?disabled=${this.disabled}
          aria-label=${search ? this.label || this.placeholder : this.ariaName || nothing}
          maxlength=${this.maxlength ?? nothing}
          aria-invalid=${this.error ? "true" : "false"}
          aria-describedby=${this.helper ? `${this.fid}-h` : nothing}
          min=${this.min ?? nothing}
          max=${this.max ?? nothing}
          step=${step ? this.step : nothing}
          @input=${this.onInput}
          @change=${this.onChange}
          @focus=${() => (this.entered = this.value)}
          @keydown=${this.onKey}
        />
        ${this.unit ? html`<span class="unit ${this.unit === "°" ? "deg" : ""}">${this.unit}</span>` : nothing}
        ${this.menu
          ? html`<button class="menu" type="button" aria-haspopup="menu" aria-label=${this.menuLabel || nothing} @click=${(e: MouseEvent) => emit(this, "af-menu", e.currentTarget)}>
              <af-icon name="chevron-down" size="16"></af-icon>
            </button>`
          : nothing}
        ${step
          ? html`<af-icon-button size="sm" icon="plus" label=${t("action.increase")} ?disabled=${this.disabled || (this.max !== undefined && Number(this.value) >= this.max)} @click=${() => this.nudge(1)}></af-icon-button>`
          : nothing}
        ${search && this.value
          ? html`<button
              class="clear"
              type="button"
              aria-label=${t("action.clear")}
              @click=${() => {
                this.value = "";
                emit(this, "af-input", "");
                this.focus();
              }}
            >
              <af-icon name="close" size="16"></af-icon>
            </button>`
          : nothing}
      </div>
      ${this.helper ? html`<div class="helper" id="${this.fid}-h">${this.helper}</div>` : nothing}`;
  }
}

/**
 * Switch: a 40 x 24 square-cornered track (never a pill) with one round 18 px thumb on a 3 px inset, label on the
 * left, the whole row is the hit area. Off: a filled neutral track; on: the accent track. The thumb is the same
 * white disc in both states and moves by transform only; the track sits at the row's right edge, first line.
 */
@customElement("af-switch")
export class AfSwitch extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
      }
      button {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        align-content: center;
        column-gap: var(--af-space-4);
        width: 100%;
        min-height: var(--af-control-h);
        padding: 0;
        border: 0;
        border-radius: var(--af-radius-sm);
        background: transparent;
        color: var(--af-text);
        font: var(--af-type-ui);
        text-align: left;
        cursor: pointer;
      }
      @media (pointer: coarse) {
        button {
          min-height: var(--af-target-min);
        }
      }
      .desc {
        grid-column: 1;
        color: var(--af-text-2);
        font: var(--af-type-meta);
      }
      .track {
        position: relative;
        grid-column: 2;
        grid-row: 1;
        justify-self: end;
        width: var(--af-switch-w);
        height: var(--af-switch-h);
        /* square-cornered like every other control, never a pill (Look v3) */
        border-radius: var(--af-radius-md);
        background-color: var(--af-switch-off);
        transition: var(--af-state-transition);
      }
      .thumb {
        position: absolute;
        top: var(--af-switch-inset);
        left: var(--af-switch-inset);
        width: calc(var(--af-switch-h) - 2 * var(--af-switch-inset));
        height: calc(var(--af-switch-h) - 2 * var(--af-switch-inset));
        border-radius: var(--af-radius-round);
        background-color: var(--af-switch-thumb);
        box-shadow: var(--af-shadow-switch-thumb);
        transition: transform var(--af-dur-base) var(--af-ease-out);
      }
      button[aria-checked="true"] .track {
        background-color: var(--af-switch-on);
      }
      button[aria-checked="true"] .thumb {
        transform: translateX(calc(var(--af-switch-w) - var(--af-switch-h)));
      }
      @media (hover: hover) {
        button:hover:not([aria-disabled="true"]) .track {
          background-color: var(--af-switch-off-hover);
        }
        button[aria-checked="true"]:hover:not([aria-disabled="true"]) .track {
          background-color: var(--af-switch-on-hover);
        }
      }
      /* pressed: the thumb settles a touch */
      button:active:not([aria-disabled="true"]) .thumb {
        transform: scale(var(--af-press-scale));
      }
      button[aria-checked="true"]:active:not([aria-disabled="true"]) .thumb {
        transform: translateX(calc(var(--af-switch-w) - var(--af-switch-h))) scale(var(--af-press-scale));
      }
      button[aria-disabled="true"] {
        opacity: var(--af-disabled-opacity);
        cursor: not-allowed;
      }
      /* the ring goes round the track, not the whole row */
      button:focus-visible {
        outline: none;
        box-shadow: none;
      }
      button:focus-visible .track {
        outline: var(--af-rule-w) solid var(--af-focus);
        outline-offset: var(--af-focus-offset);
      }
      /* reduced motion: the thumb jumps, the track colour still eases */
      @media (prefers-reduced-motion: reduce) {
        .thumb {
          transition: none;
        }
      }
    `,
  ];

  @property({ type: Boolean, reflect: true }) checked = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property() label = "";
  /** A second line under the label, in the meta style. */
  @property() description = "";

  private toggle(): void {
    if (this.disabled) return;
    this.checked = !this.checked;
    emit(this, "af-change", this.checked);
    this.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
  }

  override render(): TemplateResult {
    return html`<button
      type="button"
      role="switch"
      aria-checked=${String(this.checked)}
      aria-disabled=${this.disabled ? "true" : "false"}
      @click=${this.toggle}
    >
      <span class="text">${this.label}<slot></slot></span>
      <span class="track"><span class="thumb"></span></span>
      ${this.description ? html`<span class="desc">${this.description}</span>` : nothing}
    </button>`;
  }
}

/** Slider: 4 px track, ink fill, 18 px square thumb that floats. Shift x10, double click resets. */
@customElement("af-slider")
export class AfSlider extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
      }
      .head {
        display: flex;
        justify-content: space-between;
        margin-bottom: var(--af-space-2);
        font: var(--af-type-ui);
      }
      .head output {
        color: var(--af-text-2);
      }
      input {
        --p: 50%;
        --_track: var(--af-space-1);
        --_thumb: calc(var(--af-icon-sm) + var(--af-space-0));
        -webkit-appearance: none;
        appearance: none;
        display: block;
        width: 100%;
        height: var(--af-icon-lg);
        margin: 0;
        background: transparent;
        cursor: pointer;
      }
      input::-webkit-slider-runnable-track {
        height: var(--_track);
        border-radius: var(--af-radius-xs);
        background: linear-gradient(90deg, var(--af-text) max(var(--p), var(--af-space-2)), var(--af-line) max(var(--p), var(--af-space-2)));
      }
      input::-moz-range-track {
        height: var(--_track);
        border-radius: var(--af-radius-xs);
        background: var(--af-line);
      }
      input::-moz-range-progress {
        height: var(--_track);
        border-radius: var(--af-radius-xs);
        background: var(--af-text);
      }
      input::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: var(--_thumb);
        height: var(--_thumb);
        margin-top: calc((var(--_track) - var(--_thumb)) / 2);
        border: var(--af-border-strong);
        border-radius: var(--af-radius-xs);
        background: var(--af-surface-raised);
        box-shadow: var(--af-shadow-float);
        transition: var(--af-state-transition);
      }
      input::-moz-range-thumb {
        width: var(--_thumb);
        height: var(--_thumb);
        border: var(--af-border-strong);
        border-radius: var(--af-radius-xs);
        background: var(--af-surface-raised);
        box-shadow: var(--af-shadow-float);
      }
      @media (hover: hover) {
        input:hover::-webkit-slider-thumb {
          background-color: var(--af-hover);
        }
        input:hover::-moz-range-thumb {
          background-color: var(--af-hover);
        }
      }
      input:active::-webkit-slider-thumb {
        background-color: var(--af-pressed);
        transform: scale(var(--af-press-scale));
      }
      input:focus-visible {
        outline: none;
        box-shadow: none;
      }
      input:focus-visible::-webkit-slider-thumb {
        outline: var(--af-rule-w) solid var(--af-focus);
        outline-offset: var(--af-focus-offset);
      }
      input:focus-visible::-moz-range-thumb {
        outline: var(--af-rule-w) solid var(--af-focus);
        outline-offset: var(--af-focus-offset);
      }
      :host([disabled]) {
        opacity: var(--af-disabled-opacity);
      }
    `,
  ];

  @property() label = "";
  @property({ type: Number }) value = 0;
  @property({ type: Number }) min = 0;
  @property({ type: Number }) max = 100;
  @property({ type: Number }) step = 1;
  /** Value restored by a double click on the thumb. */
  @property({ type: Number, attribute: "default-value" }) defaultValue = 0;
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ attribute: false }) format: (v: number) => string = (v) => String(v);

  private set(v: number): void {
    this.value = Math.min(this.max, Math.max(this.min, v));
    emit(this, "af-input", this.value);
  }

  private onKey(e: KeyboardEvent): void {
    if (e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      const dir = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 1;
      this.set(this.value + dir * this.step * 10);
    }
  }

  override render(): TemplateResult {
    const p = ((this.value - this.min) / (this.max - this.min || 1)) * 100;
    return html`<div class="head"><span>${this.label}</span><output>${this.format(this.value)}</output></div>
      <input
        type="range"
        min=${this.min}
        max=${this.max}
        step=${this.step}
        .value=${String(this.value)}
        style="--p:${p.toFixed(2)}%"
        ?disabled=${this.disabled}
        aria-label=${this.label}
        @input=${(e: Event) => this.set(Number((e.target as HTMLInputElement).value))}
        @keydown=${this.onKey}
        @dblclick=${() => this.set(this.defaultValue)}
      />`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-field": AfField;
    "af-switch": AfSwitch;
    "af-slider": AfSlider;
  }
}
