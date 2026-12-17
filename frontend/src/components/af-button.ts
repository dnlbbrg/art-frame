import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles } from "../styles/base";
import "./af-icon";
import "./af-spinner";

/** `send` is an alias of `primary` and `danger` and `danger-quiet` of the destructive pair, kept for one release. */
export type ButtonVariant = "primary" | "secondary" | "quiet" | "destructive" | "destructive-quiet" | "send" | "danger" | "danger-quiet" | "link" | "on-image";

/**
 * Button. The label goes in the default slot; when `loading` and a
 * `loading-label` exists, that progressive form ("Speichert …") replaces it.
 */
@customElement("af-button")
export class AfButton extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: inline-flex;
        vertical-align: middle;
      }
      :host([block]) {
        display: flex;
        width: 100%;
      }
      .btn {
        position: relative;
        isolation: isolate;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--af-space-2);
        width: 100%;
        height: var(--af-control-h);
        padding: 0 var(--af-button-pad-x);
        border: var(--af-line-w) solid transparent;
        border-radius: var(--af-control-radius, var(--af-radius-sm));
        background: transparent;
        color: var(--af-text);
        font: var(--af-type-ui);
        white-space: nowrap;
        text-decoration: none;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
        -webkit-tap-highlight-color: transparent;
        transition: var(--af-state-transition);
      }
      /* one height per size and one padding for every variant, with or without icon */
      :host([size="sm"]) .btn {
        height: var(--af-control-h-sm);
      }
      /* sm keeps a 44 px hit area on touch */
      :host([size="sm"]) .btn::after {
        content: "";
        position: absolute;
        inset: 50% 0 auto;
        height: max(100%, var(--af-target-min));
        transform: translateY(-50%);
      }
      .btn:active:not([aria-disabled="true"]) {
        transform: translateY(var(--af-press-shift));
      }
      .trail {
        --af-icon-px: var(--af-icon-sm);
      }
      .label {
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .lead {
        display: grid;
        place-items: center;
        width: var(--af-icon-size);
      }

      /* primary: the one main action of a surface. send is its alias for this release. */
      :host(:is([variant="primary"], [variant="send"])) .btn {
        background-color: var(--af-primary);
        color: var(--af-text-on-primary);
      }
      :host(:is([variant="primary"], [variant="send"])) .btn:active:not([aria-disabled="true"]) {
        background-color: var(--af-primary-pressed);
      }
      /* secondary (default): a bordered action beside the main one; hover and press change the border, never the fill */
      :host(:not([variant])) .btn,
      :host([variant="secondary"]) .btn {
        background-color: var(--af-surface-raised);
        border-color: var(--af-line-strong);
      }
      :host(:not([variant])) .btn:active:not([aria-disabled="true"]),
      :host([variant="secondary"]) .btn:active:not([aria-disabled="true"]) {
        border-color: var(--af-text);
      }
      /* quiet and destructive-quiet: text with no fill at rest; hover and press lay the state layer over the button's
         own box (never an underline); a sheet footer on a phone gives quiet a line (af-sheet) */
      :host(:is([variant="quiet"], [variant="destructive-quiet"], [variant="danger-quiet"])) .btn {
        border-color: var(--af-button-quiet-line, transparent);
      }
      :host(:is([variant="quiet"], [variant="destructive-quiet"], [variant="danger-quiet"])) .label {
        padding-block: var(--af-space-0);
      }
      :host(:is([variant="quiet"], [variant="destructive-quiet"], [variant="danger-quiet"])) .btn:active:not([aria-disabled="true"]) {
        background-color: var(--af-layer-pressed);
      }
      :host(:is([variant="destructive-quiet"], [variant="danger-quiet"])) .btn {
        color: var(--af-destructive-text);
      }
      /* link: a text action in the accent ink, no box and no padding, so its label starts exactly on the edge of the
         text above it; the height of the line, a 44 px hit area on touch. Hover underlines the label (the one cue), press dims it; nothing is painted behind it, so it never reads as a chip. */
      :host([variant="link"]) {
        vertical-align: baseline;
      }
      :host([variant="link"]) .btn {
        width: auto;
        height: auto;
        padding: 0;
        border: 0;
        border-radius: 0;
        color: var(--af-link-color, var(--af-accent-text));
        font: var(--af-type-ui);
        text-decoration: underline var(--af-line-w) transparent;
        text-underline-offset: var(--af-underline-offset);
      }
      :host([variant="link"]) .btn:active:not([aria-disabled="true"]) {
        opacity: var(--af-press-opacity);
        transform: none;
      }
      @media (pointer: coarse) {
        :host([variant="link"]) .btn::after {
          content: "";
          position: absolute;
          inset: 50% 0 auto;
          height: max(100%, var(--af-target-min));
          transform: translateY(-50%);
        }
      }
      /* destructive: only the confirm button of an irreversible action; danger is its alias */
      :host(:is([variant="destructive"], [variant="danger"])) .btn {
        background-color: var(--af-destructive);
        color: var(--af-text-on-destructive);
      }
      :host(:is([variant="destructive"], [variant="danger"])) .btn:active:not([aria-disabled="true"]) {
        background-color: var(--af-destructive-pressed);
      }
      @media (hover: hover) {
        :host(:is([variant="primary"], [variant="send"])) .btn:hover:not([aria-disabled="true"]):not(:active) {
          background-color: var(--af-primary-hover);
        }
        :host(:is([variant="destructive"], [variant="danger"])) .btn:hover:not([aria-disabled="true"]):not(:active) {
          background-color: var(--af-destructive-hover);
        }
        :host(:not([variant])) .btn:hover:not([aria-disabled="true"]),
        :host([variant="secondary"]) .btn:hover:not([aria-disabled="true"]) {
          border-color: var(--af-text);
        }
        :host(:is([variant="quiet"], [variant="destructive-quiet"], [variant="danger-quiet"])) .btn:hover:not([aria-disabled="true"]):not(:active) {
          background-color: var(--af-layer-hover);
        }
        :host([variant="link"]) .btn:hover:not([aria-disabled="true"]) {
          text-decoration-color: currentColor;
        }
      }

      /* on-image: a labelled action on a picture (a hovered library tile): the dark scrim with the white ink of
         af-icon-button tone="on-image" beside it; hover and press deepen the scrim, the one cue */
      :host([variant="on-image"]) .btn {
        background-color: var(--af-on-image-scrim);
        color: var(--af-on-image);
      }
      :host([variant="on-image"]) .btn:active:not([aria-disabled="true"]) {
        background-color: var(--af-on-image-scrim-hover);
      }
      @media (hover: hover) {
        :host([variant="on-image"]) .btn:hover:not([aria-disabled="true"]):not(:active) {
          background-color: var(--af-on-image-scrim-hover);
        }
      }

      /* inverse: on the inverse ground of the selection bar, a toast or a tooltip. The ink is the inverse text, the
         quiet and the destructive form take their inverse tints, the primary turns white on black. */
      :host([inverse]) {
        --af-focus: var(--af-text-on-inverse);
        --af-focus-ring: none;
      }
      :host([inverse]) .btn {
        color: var(--af-text-on-inverse);
      }
      :host([inverse][variant="quiet"]) .btn {
        color: var(--af-inverse-quiet);
      }
      :host([inverse]:is([variant="destructive-quiet"], [variant="danger-quiet"])) .btn {
        color: var(--af-inverse-danger);
      }
      :host([inverse]:is([variant="primary"], [variant="send"])) .btn {
        background-color: var(--af-text-on-inverse);
        color: var(--af-surface-inverse);
        font: var(--af-type-ui-strong);
      }
      :host([inverse]:is([variant="primary"], [variant="send"])) .btn:active:not([aria-disabled="true"]) {
        background-color: var(--af-inverse-go-pressed);
      }
      :host([inverse]:is([variant="quiet"], [variant="destructive-quiet"], [variant="danger-quiet"])) .btn:active:not([aria-disabled="true"]) {
        background-color: var(--af-inverse-pressed);
      }
      @media (hover: hover) {
        :host([inverse]:is([variant="primary"], [variant="send"])) .btn:hover:not([aria-disabled="true"]):not(:active) {
          background-color: var(--af-inverse-go-hover);
        }
        :host([inverse]:is([variant="quiet"], [variant="destructive-quiet"], [variant="danger-quiet"])) .btn:hover:not([aria-disabled="true"]):not(:active) {
          background-color: var(--af-inverse-hover);
        }
      }

      /* pressed: a toggle with a visible label (Auto, Übersicht, Original). The selected fill wins over the hover and
         the press of every variant, the inverse hover included: the doubled .btn raises the rank above those rules, and the
         ink is set in every state because quiet changes it on press. */
      :host([pressed]) .btn.btn[aria-pressed="true"] {
        background-color: var(--af-selected);
        border-color: transparent;
        color: var(--af-text-on-selected);
      }
      :host([pressed]) .btn.btn[aria-pressed="true"] .label {
        text-decoration-line: none;
      }
      @media (hover: hover) {
        :host([pressed]) .btn.btn[aria-pressed="true"]:hover:not([aria-disabled="true"]) {
          background-color: var(--af-selected-hover);
        }
      }
      :host([pressed]) .btn.btn[aria-pressed="true"]:active:not([aria-disabled="true"]) {
        background-color: var(--af-strong-pressed);
        color: var(--af-text-on-selected);
      }

      /* Off: 42 % opacity, filled and destructive ones also grey (a red or orange fill at partial opacity
         turns pink or peach and looks half active). Loading is not off: it keeps its fill and shows the spinner. */
      :host([disabled]) .btn {
        opacity: var(--af-disabled-opacity);
        cursor: not-allowed;
      }
      :host([disabled]:is([variant="primary"], [variant="send"], [variant="destructive"], [variant="danger"], [variant="destructive-quiet"], [variant="danger-quiet"])) .btn {
        filter: grayscale(1);
      }
      /* the resting and the busy label share one grid cell, so busy never changes the width */
      .swap {
        display: inline-grid;
        min-width: 0;
      }
      .swap > * {
        display: block;
        grid-area: 1 / 1;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .swap > [hidden] {
        visibility: hidden;
      }
      /* a trailing chevron turns when the trigger it belongs to is open (an af-menu sets aria-expanded on its trigger) */
      .trail {
        transition: transform var(--af-dur-fast) var(--af-ease-out);
      }
      :host([aria-expanded="true"]) .trail {
        transform: rotate(180deg);
      }
      /* reduced motion: the transforms jump, colour and opacity still ease */
      @media (prefers-reduced-motion: reduce) {
        .trail {
          transition: none;
        }
      }
      .btn[aria-busy="true"] {
        cursor: progress;
      }
    `,
  ];

  @property({ reflect: true }) variant: ButtonVariant = "secondary";
  @property({ reflect: true }) size: "md" | "sm" = "md";
  @property() icon = "";
  @property({ attribute: "trailing-icon" }) trailingIcon = "";
  @property({ type: Boolean, reflect: true }) loading = false;
  @property({ type: Boolean, reflect: true }) disabled = false;
  @property({ type: Boolean, reflect: true }) block = false;
  /** On an inverse surface (the selection bar): the inverse ink and tints. */
  @property({ type: Boolean, reflect: true }) inverse = false;
  /** A toggle: `aria-pressed` on the real button. `pressed` is its state; a toggle that is off still needs `toggle`. */
  @property({ type: Boolean, reflect: true }) pressed = false;
  @property({ type: Boolean }) toggle = false;
  /** A button that opens or closes something (a "Warum?" link): `aria-expanded` on the real button. */
  @property({ reflect: true }) expanded: "" | "true" | "false" = "";
  @property({ attribute: "loading-label" }) loadingLabel = "";
  /** Renders a link instead of a button. */
  @property() href = "";
  @property() type: "button" | "submit" = "button";
  /** The reason a disabled button is disabled; shown as its title (desktop tooltip). */
  @property({ attribute: "disabled-reason" }) disabledReason = "";

  private onClick(e: MouseEvent): void {
    if (this.disabled || this.loading) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // Capture so a click on a disabled or loading button never reaches host listeners.
    this.addEventListener("click", this.onClick as EventListener, true);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener("click", this.onClick as EventListener, true);
  }

  override render(): TemplateResult {
    const inert = this.disabled || this.loading;
    const lead = this.loading ? html`<af-spinner></af-spinner>` : this.icon ? html`<af-icon name=${this.icon}></af-icon>` : nothing;
    const hasIcon = this.loading || !!this.icon;
    // shortcut: a button without an icon grows by the spinner while busy, give it an icon when that jump matters
    const label = this.loadingLabel
      ? html`<span class="swap"
          ><span ?hidden=${this.loading}><slot></slot></span><span ?hidden=${!this.loading}>${this.loadingLabel}</span></span
        >`
      : html`<slot></slot>`;
    const content = html`${hasIcon ? html`<span class="lead">${lead}</span>` : nothing}<span class="label">${label}</span>${
        this.trailingIcon ? html`<af-icon class="trail" name=${this.trailingIcon}></af-icon>` : nothing
      }`;
    const title = this.disabled && this.disabledReason ? this.disabledReason : nothing;
    if (this.href && !inert) {
      return html`<a class="btn" href=${this.href} title=${title}>${content}</a>`;
    }
    return html`<button
      class="btn"
      type=${this.type}
      ?disabled=${false}
      aria-disabled=${inert ? "true" : "false"}
      aria-busy=${this.loading ? "true" : "false"}
      aria-expanded=${this.expanded || nothing}
      aria-pressed=${this.toggle || this.pressed ? String(this.pressed) : nothing}
      title=${title}
    >
      ${content}
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-button": AfButton;
  }
}
