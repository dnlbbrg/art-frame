import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { dateFormat, dateLocale, firstWeekday } from "../i18n";
import { AfElement, baseStyles, emit } from "../styles/base";

/**
 * The weekday register of a window: seven plain text toggles, the chosen ones in the strong weight with the red rule
 * underneath (no chips, no fill). `days` are 0 (Monday) to 6 (Sunday); `af-change` carries the new sorted array. `error` is
 * the text under the days (read out when it appears and linked to the group, which a message outside this element could not be).
 * `<af-weekdays label="Tage" .days=${[0, 1]} @af-change=${(e) => …}></af-weekdays>`
 */
@customElement("af-weekdays")
class AfWeekdays extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
        min-width: 0;
      }
      .days {
        display: flex;
        gap: var(--af-space-4);
        border-bottom: var(--af-border);
      }
      button {
        padding: 0;
        border: 0;
        background: none;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      button span {
        display: block;
        padding: var(--af-space-2) var(--af-space-1);
        font: var(--af-type-ui);
        color: var(--af-text-2);
        transition: var(--af-state-transition);
      }
      button[aria-pressed="true"] span {
        font: var(--af-type-ui-strong);
        color: var(--af-text);
        box-shadow: var(--af-rule-under);
      }
      @media (hover: hover) {
        button:not([aria-pressed="true"]):hover span {
          color: var(--af-text);
        }
      }
      .error {
        margin: var(--af-space-2) 0 0;
        font: var(--af-type-meta);
        color: var(--af-danger-text);
      }
      button:focus-visible {
        outline: var(--af-rule-w) solid var(--af-focus);
        outline-offset: var(--af-focus-offset);
        border-radius: var(--af-radius-xs);
      }
    `,
  ];

  @property({ attribute: false }) days: number[] = [];
  @property() label = "";
  @property() error = "";

  private toggle(d: number): void {
    const next = this.days.includes(d) ? this.days.filter((x) => x !== d) : [...this.days, d].sort((a, b) => a - b);
    emit(this, "af-change", next);
  }

  override render(): TemplateResult {
    // 2024-01-01 is a Monday; the row starts on Home Assistant's first weekday.
    const name = (d: number, weekday: "long" | "short"): string =>
      dateFormat(dateLocale(), { weekday })
        .format(new Date(2024, 0, 1 + d))
        .replace(".", "");
    return html`<div class="days" role="group" aria-label=${this.label} aria-describedby=${this.error ? "error" : nothing}>
        ${[0, 1, 2, 3, 4, 5, 6]
          .map((i) => (firstWeekday() + i) % 7)
          .map(
            (d) =>
              html`<button type="button" class="day" aria-pressed=${String(this.days.includes(d))} aria-label=${`${name(d, "short").slice(0, 2)}, ${name(d, "long")}`} @click=${() => this.toggle(d)}>
                <span>${name(d, "short").slice(0, 2)}</span>
              </button>`,
          )}
      </div>
      ${this.error ? html`<div class="error" id="error" role="alert">${this.error}</div>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-weekdays": AfWeekdays;
  }
}
