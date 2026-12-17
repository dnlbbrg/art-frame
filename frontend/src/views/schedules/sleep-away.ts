import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../../define";
import type { FrameEntry, Place, Rotation } from "../../api/contract";
import "../../components/af-button";
import "../../components/af-fields";
import "../../components/af-help";
import "../../components/af-sheet";
import { dateFormat, dateLocale, t } from "../../i18n";
import { AfElement, baseStyles, emit } from "../../styles/base";
import { plannedBetween, type Names } from "./sleep-logic";
import "./strings";

const iso = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayMs = 86_400_000;

/**
 * The away sheet (ruhezeiten v2 4.2): a return date from tomorrow to one year, what the chosen day skips, one
 * primary button. shortcut: the date field is the native date input (its text follows the browser locale), the day
 * in the page language stands under it as its helper, upgrade when a field component draws its own date.
 */
@customElement("af-sleep-away")
export class AfSleepAway extends AfElement {
  static override styles = [
    baseStyles,
    css`
      .form {
        display: flex;
        flex-direction: column;
        gap: var(--af-space-4);
      }
      .help {
        margin: 0;
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      .result {
        margin: 0;
        padding-top: var(--af-space-4);
        border-top: var(--af-border);
        font: var(--af-type-ui-strong);
      }
      .skips-head {
        margin: 0;
        font: var(--af-type-ui-strong);
      }
      .skips {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .skips li {
        display: flex;
        justify-content: space-between;
        gap: var(--af-space-2);
        padding: var(--af-space-3) 0;
        border-bottom: var(--af-border);
        font: var(--af-type-ui);
      }
      .skips .n {
        color: var(--af-text-2);
      }
      .error {
        margin: 0;
        font: var(--af-type-meta);
        color: var(--af-accent-text);
      }
    `,
  ];

  @property({ type: Boolean }) open = false;
  @property({ attribute: false }) names!: Names;
  @property({ attribute: false }) frames: FrameEntry[] = [];
  @property({ attribute: false }) places: Place[] = [];
  @property({ attribute: false }) rotations: Rotation[] = [];
  @property({ attribute: false }) now = new Date();
  @property({ attribute: false }) save!: (until: string) => Promise<void>;
  @state() private back = "";
  @state() private busy = false;
  @state() private error = "";
  private opened = false;

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("open") && this.open && !this.opened) {
      this.back = iso(new Date(this.now.getTime() + 7 * dayMs));
      this.error = "";
    }
    if (changed.has("open")) this.opened = this.open;
  }

  /** Midnight of the chosen day in local time, as the moment the frames wake. */
  private until(): Date | null {
    const [y, m, d] = this.back.split("-").map(Number);
    return y && m && d ? new Date(y, m - 1, d) : null;
  }

  private skipped(until: Date): number {
    return this.frames.reduce((n, f) => n + plannedBetween(f.info.device_id, this.rotations, this.places, this.now, until), 0);
  }

  private async turnOn(): Promise<void> {
    const until = this.until();
    if (!until) return;
    this.busy = true;
    this.error = "";
    try {
      await this.save(until.toISOString());
      emit(this, "af-close");
    } catch {
      this.error = t("sched.sleep.awayFailed");
    } finally {
      this.busy = false;
    }
  }

  override render(): TemplateResult {
    const until = this.until();
    const tomorrow = new Date(this.now.getFullYear(), this.now.getMonth(), this.now.getDate() + 1);
    const last = new Date(this.now.getFullYear() + 1, this.now.getMonth(), this.now.getDate());
    const long = until
      ? dateFormat(dateLocale(), { weekday: "long", day: "numeric", month: "long", ...(until.getFullYear() !== this.now.getFullYear() ? { year: "numeric" } : {}) }).format(until)
      : "";
    const short = until ? dateFormat(dateLocale(), { day: "numeric", month: "long" }).format(until) : "";
    const ok = until !== null && until >= tomorrow && until <= last;
    return html`<af-sheet ?open=${this.open} heading=${t("sched.sleep.away")} @af-close=${() => emit(this, "af-close")}>
      <af-help slot="header-actions" topic="help.sleep.away" about=${t("sched.sleep.away")}></af-help>
      <div class="form">
        <af-field label=${t("sched.sleep.awayBack")} type="date" helper=${long} .value=${this.back} ?error=${!ok} @af-input=${(e: CustomEvent<string>) => (this.back = e.detail)}></af-field>
        <p class="help">${t("sched.sleep.awayHelp")}</p>
        ${ok ? html`<p class="result">${t("sched.sleep.totalAway", { date: short, n: this.skipped(until) })}</p>` : nothing}
        ${
          ok
            ? html`<h3 class="skips-head">${t("sched.sleep.awayPerFrame")}</h3>
                <ul class="skips">
                  ${this.frames.map((f) => html`<li><span>${this.names.frame(f.info.device_id)}</span><span class="n">${t("sched.sleep.awayFrameN", { n: plannedBetween(f.info.device_id, this.rotations, this.places, this.now, until) })}</span></li>`)}
                </ul>`
            : nothing
        }
        ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : nothing}
      </div>
      <af-button slot="footer" @click=${() => emit(this, "af-close")}>${t("action.cancel")}</af-button>
      <af-button slot="footer" variant="primary" ?disabled=${!ok} ?loading=${this.busy} @click=${() => void this.turnOn()}>${t("sched.sleep.awayOn")}</af-button>
    </af-sheet>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-sleep-away": AfSleepAway;
  }
}
