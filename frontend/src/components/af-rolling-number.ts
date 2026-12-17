import { css, html, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../define";
import { repeat } from "lit/directives/repeat.js";
import { formatNumber } from "../i18n";
import { AfElement, baseStyles } from "../styles/base";
import { animate, DUR, EASE, onFirstSight, prefersReducedMotion, SHIFT, tween } from "../styles/motion";

/**
 * Rolling figure: every digit that changes slides in from below
 * (odometer, 240 ms ease-out). Digits sit in fixed-width cells, so the figure never jitters. With
 * `count-in` the figure counts up from 0 once, when it first shows (the Settings instrument); without it there is no count-up on first appearance (3.2: values swap, only changed
 * digits roll). Reduced motion: the value swaps (`animate` drops the movement, no count-up).
 */
@customElement("af-rolling-number")
export class AfRollingNumber extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: inline-flex;
        align-items: baseline;
        font-variant-numeric: tabular-nums;
        font-weight: var(--af-weight-strong);
        letter-spacing: var(--af-track-figure);
        line-height: var(--af-lh-tight);
        font-size: var(--af-roll-size, inherit);
        color: var(--af-roll-color, inherit);
        transition: color var(--af-dur-color) var(--af-ease-std);
      }
      /* The digit column clips the roll, so a digit in flight never spills over the text beside it. */
      .digits {
        display: inline-flex;
        overflow: hidden;
        line-height: var(--af-lh-tight);
      }
      .d {
        display: inline-block;
      }
    `,
  ];

  @property({ type: Number }) value = 0;
  /** How the figure is written; a whole locale number by default (Settings writes the storage total in bytes). */
  @property({ attribute: false }) format: (n: number) => string = (n) => formatNumber(Math.round(n));
  /** Count up from 0 once, when the figure first shows. */
  @property({ type: Boolean, attribute: "count-in" }) countIn = false;
  /** The figure while it counts up; null once it shows the value. */
  @state() private counting: number | null = null;
  private previous = "";
  private counted = false;
  private stop: () => void = () => undefined;

  private text(): string {
    return this.format(Math.max(0, this.counting ?? this.value));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.stop();
    this.counting = null;
  }

  protected override firstUpdated(): void {
    if (!this.countIn || this.counted || this.value <= 0 || prefersReducedMotion()) return;
    this.counted = true;
    this.counting = 0;
    this.stop = onFirstSight(this, () => {
      this.stop = tween(0, this.value, DUR.sweep, (v) => {
        // a new value while counting ends the count at once: the figure never shows an old number
        this.counting = v >= this.value ? null : v;
      });
    });
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("value") && changed.get("value") !== undefined && this.counting !== null) {
      this.stop();
      this.counting = null;
      return;
    }
    if (!changed.has("value") || this.counting !== null) {
      this.previous = this.text();
      return;
    }
    const text = this.text();
    if (this.previous && this.previous !== text) {
      const old = [...this.previous].reverse();
      [...this.renderRoot.querySelectorAll<HTMLElement>(".d")].reverse().forEach((el, i) => {
        if (el.textContent !== old[i])
          void animate(
            el,
            [
              { transform: `translateY(${SHIFT.under}px)`, opacity: 0 },
              { transform: "none", opacity: 1 },
            ],
            { duration: DUR.base, easing: EASE.out },
          );
      });
    }
    this.previous = text;
  }

  override render(): TemplateResult {
    const text = this.text();
    const chars = [...text];
    return html`<span class="sr-only">${text}</span
      ><span class="digits" aria-hidden="true"
        >${repeat(
          chars.map((ch, i) => ({ ch, key: chars.length - i })),
          (c) => c.key,
          ({ ch }) => (/\d/.test(ch) ? html`<span class="d">${ch}</span>` : html`<span>${ch}</span>`),
        )}</span
      >`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-rolling-number": AfRollingNumber;
  }
}
