import { css, html, nothing, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../define";
import { t } from "../i18n";
import { AfElement, baseStyles, emit } from "../styles/base";
import "./af-button";
import "./af-fields";
import "./af-sheet";

/**
 * Confirmation for irreversible actions. The title states the consequence
 * as a question, the body what cannot be undone and what stays. "Abbrechen" has default focus;
 * Enter never triggers the danger button unless it has focus. `typed` asks for the count first.
 */
@customElement("af-confirm")
export class AfConfirm extends AfElement {
  static override styles = [
    baseStyles,
    css`
      p {
        margin: 0;
        color: var(--af-text-2);
        text-wrap: pretty;
      }
      af-field {
        margin-top: var(--af-space-4);
      }
    `,
  ];

  @property({ type: Boolean }) open = false;
  @property() heading = "";
  @property() text = "";
  /** The verb on the danger button, for example "Endgültig löschen". */
  @property({ attribute: "confirm-label" }) confirmLabel = "";
  /** The label of the button that keeps things as they are; "Abbrechen" when empty. */
  @property({ attribute: "cancel-label" }) cancelLabel = "";
  /** When set, the user must type this value (a count) before the danger button works. */
  @property() typed = "";
  @property({ type: Boolean }) busy = false;
  @state() private entry = "";

  private ready(): boolean {
    return !this.typed || this.entry.trim() === this.typed;
  }

  override render(): TemplateResult {
    return html`<af-dialog
      heading=${this.heading}
      ?open=${this.open}
      @af-close=${(e: Event) => {
        // Escape and the scrim answer "no" here, they must not close whatever stands around this question
        e.stopPropagation();
        emit(this, "af-cancel");
      }}
    >
      ${this.text ? html`<p>${this.text}</p>` : nothing}
      <slot></slot>
      ${this.typed ? html`<af-field label=${this.typed} .value=${this.entry} @af-input=${(e: CustomEvent<string>) => (this.entry = e.detail)}></af-field>` : nothing}
      <af-button slot="footer" variant="quiet" @click=${() => emit(this, "af-cancel")} autofocus>${this.cancelLabel || t("action.cancel")}</af-button>
      <af-button slot="footer" variant="destructive" ?disabled=${!this.ready()} ?loading=${this.busy} @click=${() => this.ready() && emit(this, "af-confirm")}>${this.confirmLabel}</af-button>
    </af-dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-confirm": AfConfirm;
  }
}
