import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import "./af-icon";
import { AfElement, baseStyles } from "../styles/base";

export type WallLabelKind = "" | "sending" | "waiting" | "offline" | "failed";

/** The name without the HA area it starts with ("Büro Rahmen links" in area "Büro" reads "Rahmen links"). */
export function stripAreaPrefix(name: string, area: string | null | undefined): string {
  if (!area) return name;
  const prefix = `${area} `;
  return name.startsWith(prefix) && name.length > prefix.length ? name.slice(prefix.length) : name;
}

/**
 * Wall label: the card that hangs against a frame on the wall photo. Name, the HA
 * room (with the floor only when the home has more than one) and a state word only when something is
 * going on. The tone (`ink` on a light wall, `paper` on a dark one) comes from the wall under it, not
 * from the panel theme; `mixed` swaps the contact shadow for a hairline edge. The caller places it
 * (`--dx`, `--dy` are the entry offset) and sets the class `on` to show it. Hidden from assistive
 * technology: the frame button carries the same words.
 */
@customElement("af-wall-label")
export class AfWallLabel extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        --wl-bg: var(--af-wall-label-ink);
        --wl-text: var(--af-wall-label-ink-text);
        --wl-text-2: var(--af-wall-label-ink-text-2);
        --wl-danger: var(--af-wall-label-ink-danger);
        --wl-quiet: var(--af-wall-label-ink-quiet);
        --wl-edge: var(--af-wall-label-edge-ink);
        position: absolute;
        z-index: var(--af-z-wall-ui);
        width: max-content;
        max-width: var(--af-wall-label-max);
        padding: var(--af-space-1) var(--af-space-3) var(--af-space-1);
        background: var(--wl-bg);
        border-radius: var(--af-radius-xs);
        box-shadow: var(--af-wall-label-shadow);
        color: var(--wl-text);
        pointer-events: none;
        white-space: nowrap;
        opacity: 0;
        transform: translate(var(--dx, 0), var(--dy, 0));
        /* out: opacity only, the entry offset is restored after the fade */
        transition:
          opacity var(--af-dur-exit) var(--af-ease-in),
          transform 0s var(--af-ease-linear) var(--af-dur-exit);
      }
      :host([tone="paper"]) {
        --wl-bg: var(--af-wall-label-paper);
        --wl-text: var(--af-wall-label-paper-text);
        --wl-text-2: var(--af-wall-label-paper-text-2);
        --wl-danger: var(--af-wall-label-paper-danger);
        --wl-quiet: var(--af-wall-label-paper-quiet);
        --wl-edge: var(--af-wall-label-edge-paper);
      }
      :host([mixed]) {
        box-shadow: var(--wl-edge);
      }
      :host(.on) {
        opacity: 1;
        transform: none;
        transition:
          opacity var(--af-dur-base) var(--af-ease-out),
          transform var(--af-dur-base) var(--af-ease-out);
      }
      @media (prefers-reduced-motion: reduce) {
        :host,
        :host(.on) {
          transform: none;
          transition: opacity var(--af-dur-reduced) var(--af-ease-linear);
        }
      }
      .l1 {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        column-gap: var(--af-space-4);
        min-width: 0;
      }
      .name {
        min-width: 0;
        overflow: hidden;
        font: var(--af-type-ui-strong);
        text-overflow: ellipsis;
      }
      .state {
        display: flex;
        align-items: center;
        gap: var(--af-space-2);
        font: var(--af-type-meta);
        font-weight: var(--af-weight-medium);
      }
      .sq {
        flex: none;
        width: var(--af-mark);
        height: var(--af-mark);
        background: var(--sq);
        border: var(--af-line-w) solid var(--sq);
      }
      .room {
        overflow: hidden;
        color: var(--wl-text-2);
        font: var(--af-type-meta);
        text-overflow: ellipsis;
      }
      .state.sending {
        --sq: var(--wl-text);
      }
      .state.waiting {
        --sq: var(--wl-quiet);
        color: var(--wl-text-2);
      }
      .state.waiting .sq {
        background: none;
      }
      .state.offline {
        --sq: var(--wl-danger);
        color: var(--wl-danger);
      }
      /* offline names its state with the same wifi-off icon the picture carries */
      .state af-icon {
        flex: none;
        --af-icon-px: var(--af-icon-sm);
      }
      .state.failed {
        --sq: var(--wl-danger);
        color: var(--wl-danger);
      }
      :host([narrow]) {
        padding: var(--af-space-1) var(--af-space-2);
      }
      :host([narrow]) .l1 {
        display: block;
      }
      :host([narrow]) .name {
        font: var(--af-type-meta);
        font-weight: var(--af-weight-strong);
      }
    `,
  ];

  @property() name = "";
  @property() area: string | null = null;
  @property() floor: string | null = null;
  /** Number of floors in the home: the floor is named only when there is more than one. */
  @property({ type: Number }) floors = 0;
  @property() kind: WallLabelKind = "";
  /** The state word; empty for idle. */
  @property() text = "";
  @property({ reflect: true }) tone: "ink" | "paper" = "ink";
  @property({ type: Boolean, reflect: true }) mixed = false;
  @property({ type: Boolean, reflect: true }) narrow = false;

  override connectedCallback(): void {
    super.connectedCallback();
    this.setAttribute("aria-hidden", "true");
  }

  override render(): TemplateResult {
    const room = this.area ? (this.floor && this.floors > 1 ? `${this.area}, ${this.floor}` : this.area) : "";
    const name = stripAreaPrefix(this.name, this.area);
    return html`<div class="l1">
        <span class="name">${name}</span>
        ${this.kind && this.text ? html`<span class="state ${this.kind}">${this.kind === "offline" ? html`<af-icon name="offline"></af-icon>` : html`<i class="sq"></i>`}${this.text}</span>` : nothing}
      </div>
      ${room ? html`<div class="room">${room}</div>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-wall-label": AfWallLabel;
  }
}
