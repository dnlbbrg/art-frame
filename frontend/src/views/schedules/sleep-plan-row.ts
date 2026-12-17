import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { customElement } from "../../define";
import "../../components/af-button";
import "../../components/af-fields";
import "../../components/af-icon";
import "../../components/af-list-item";
import { t } from "../../i18n";
import { AfElement, baseStyles, emit } from "../../styles/base";
import "./strings";

/**
 * One sleep plan (ruhezeiten v2 3.5): name and the plan as one sentence open the edit sheet, the status ("ab 22:00",
 * "bis 17:00", "Aus") and the switch sit on the right. A short gap before a window and the warning that the plan
 * keeps a schedule from ever running each add one line under the sentence with their one quiet action. Both lines
 * are left out while the edit sheet shows them (`suppress`), so neither is ever on screen twice.
 */
@customElement("af-sleep-plan-row")
export class AfSleepPlanRow extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
        border-bottom: var(--af-border);
      }
      .row {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto auto;
        align-items: center;
        column-gap: var(--af-space-4);
        min-height: var(--af-space-16);
      }
      /* the row hangs by its inset like a slideshow's: the words start on the page edge, the menu ends on it */
      .main {
        margin-inline-start: calc(-1 * var(--af-row-inset));
      }
      .main b {
        font: var(--af-type-ui-strong);
      }
      .main .sentence {
        text-wrap: pretty;
      }
      .status {
        font: var(--af-type-ui);
        font-variant-numeric: tabular-nums;
        color: var(--af-text-2);
        text-align: right;
        white-space: nowrap;
      }
      .status.active {
        color: var(--af-text);
      }
      /* off: quieter words that still read at 4.5:1, never a fade over them */
      .off .main :is(b, .sentence) {
        color: var(--af-text-3);
      }
      .extra {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: var(--af-space-1);
        padding: 0 0 var(--af-space-3);
        font: var(--af-type-meta);
        color: var(--af-text-2);
        max-width: var(--af-measure);
      }
      .extra p {
        margin: 0;
        text-wrap: pretty;
      }
      .warn {
        display: flex;
        align-items: flex-start;
        gap: var(--af-space-2);
        font: var(--af-type-ui);
        color: var(--af-text);
      }
      .warn af-icon {
        flex: none;
        margin-top: var(--af-space-0);
        color: var(--af-accent-text);
      }
      .inline-status {
        display: none;
      }
      :host([narrow]) .row {
        grid-template-columns: minmax(0, 1fr) auto;
      }
      :host([narrow]) .row > .status {
        display: none;
      }
      :host([narrow]) .inline-status {
        display: block;
      }
    `,
  ];

  @property() name = "";
  @property() sentence = "";
  /** The status on the right: "ab 22:00", "bis 17:00", "Aus". */
  @property() status = "";
  @property({ type: Boolean }) active = false;
  @property({ type: Boolean }) enabled = false;
  /** The switch is being saved: it shows the spinner and ignores input. */
  @property({ type: Boolean }) busy = false;
  /** The last change of the switch was not saved. */
  @property({ type: Boolean }) failed = false;
  @property({ type: Boolean }) admin = false;
  @property({ type: Boolean, reflect: true }) narrow = false;
  /** The short gap before a window: its sentence and the action that closes it. */
  @property({ attribute: false }) gap: { text: string; fix: string } | null = null;
  /** The warning: its sentence and the shortening that fixes it, when there is one. */
  @property({ attribute: false }) warning: { text: string; fix: string | null } | null = null;
  /** The edit sheet shows the gap and the warning, so the row leaves them out. */
  @property({ type: Boolean }) suppress = false;

  /** The host is the list item: the row and its gap and warning lines are one entry of the list. */
  override connectedCallback(): void {
    super.connectedCallback();
    this.setAttribute("role", "listitem");
  }

  override render(): TemplateResult {
    return html`<div class="row ${this.enabled ? "" : "off"}">
        <af-list-item class="main" ?static=${!this.admin} @af-activate=${() => emit(this, "af-edit")}>
          <b>${this.name}</b>
          <span slot="meta" class="sentence">${this.sentence}</span>
          ${this.narrow ? html`<span slot="meta" class="inline-status">${this.status}</span>` : nothing}
        </af-list-item>
        <span class="status ${this.active ? "active" : ""}">${this.status}</span>
        ${
          this.admin
            ? html`<af-switch .checked=${live(this.enabled)} ?busy=${this.busy} ?error=${this.failed} @af-change=${(e: CustomEvent<boolean>) => emit(this, "af-toggle", e.detail)}
                ><span class="sr-only">${t("sched.sleep.planEnable", { name: this.name })}</span></af-switch
              >`
            : html`<span></span>`
        }
      </div>
      ${this.suppress ? nothing : this.renderExtras()}`;
  }

  private renderExtras(): TemplateResult | typeof nothing {
    if (!this.gap && !this.warning) return nothing;
    return html`<div class="extra">
      ${
        this.gap
          ? html`<p>${this.gap.text}</p>
              ${this.admin ? html`<af-button variant="quiet" size="sm" @click=${() => emit(this, "af-gap-fix")}>${this.gap.fix}</af-button>` : nothing}`
          : nothing
      }
      ${
        this.warning
          ? html`<div class="warn" role="alert"><af-icon name="alert"></af-icon><span>${this.warning.text}</span></div>
              ${this.warning.fix && this.admin ? html`<af-button variant="quiet" size="sm" @click=${() => emit(this, "af-warning-fix")}>${this.warning.fix}</af-button>` : nothing}`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-sleep-plan-row": AfSleepPlanRow;
  }
}
