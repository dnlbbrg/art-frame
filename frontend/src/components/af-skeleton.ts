import { css, html, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { t } from "../i18n";
import { AfElement, baseStyles, shimmerStyles } from "../styles/base";

/**
 * Skeleton block: `--af-surface-sunken` with a travelling highlight. It appears only if
 * loading lasts longer than 150 ms and stays at least 300 ms once shown (`delay` and `min-visible`
 * on `af-skeleton-gate`). Under reduced motion the shimmer becomes a slow opacity pulse.
 */
@customElement("af-skeleton")
export class AfSkeleton extends AfElement {
  static override styles = [
    baseStyles,
    shimmerStyles,
    css`
      :host {
        display: block;
        background: var(--af-surface-sunken);
        border-radius: var(--af-skeleton-radius, var(--af-radius-xs));
        width: var(--af-skeleton-w, 100%);
        height: var(--af-skeleton-h, var(--af-space-4));
        aspect-ratio: var(--af-skeleton-ratio, auto);
      }
      :host([line]) {
        height: var(--af-skeleton-line);
        margin: var(--af-space-1) 0;
      }
    `,
  ];

  /** Text line: one text line tall (`--af-skeleton-line`). */
  @property({ type: Boolean, reflect: true }) line = false;

  override connectedCallback(): void {
    super.connectedCallback();
    this.toggleAttribute("shimmer", true);
  }

  override render(): TemplateResult {
    return html``;
  }
}

/**
 * Wraps a loading region: `aria-busy`, a visually hidden "Lädt", and the skeleton timing rules.
 * Content is shown instead of the skeleton as soon as `loading` turns false and 300 ms of
 * skeleton time have passed (when the skeleton became visible at all).
 */
@customElement("af-skeleton-gate")
export class AfSkeletonGate extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
      }
      .skeleton {
        display: contents;
      }
    `,
  ];

  @property({ type: Boolean }) loading = false;
  /** Milliseconds before the skeleton may appear. */
  @property({ type: Number }) delay = 150;
  @property({ type: Number, attribute: "min-visible" }) minVisible = 300;

  private skeletonSince = 0;
  private showSkeleton = false;
  private delayTimer = 0;
  private holdTimer = 0;

  protected override willUpdate(): void {
    if (this.loading && !this.showSkeleton && !this.delayTimer) {
      this.delayTimer = window.setTimeout(() => {
        this.delayTimer = 0;
        if (this.loading) {
          this.showSkeleton = true;
          this.skeletonSince = Date.now();
          this.requestUpdate();
        }
      }, this.delay);
    }
    if (!this.loading) {
      window.clearTimeout(this.delayTimer);
      this.delayTimer = 0;
      if (this.showSkeleton) {
        const left = this.minVisible - (Date.now() - this.skeletonSince);
        if (left > 0 && !this.holdTimer) {
          this.holdTimer = window.setTimeout(() => {
            this.holdTimer = 0;
            this.showSkeleton = false;
            this.requestUpdate();
          }, left);
        } else if (left <= 0) {
          this.showSkeleton = false;
        }
      }
    }
  }

  private waiting: (() => void)[] = [];

  /** Resolves once no skeleton is shown (at once if none ever appeared, else after its minimum). */
  released(): Promise<void> {
    if (!this.showSkeleton && !this.loading) return Promise.resolve();
    return new Promise((ok) => this.waiting.push(ok));
  }

  protected override updated(): void {
    if (this.showSkeleton || this.loading || !this.waiting.length) return;
    const done = this.waiting;
    this.waiting = [];
    for (const ok of done) ok();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearTimeout(this.delayTimer);
    window.clearTimeout(this.holdTimer);
    const done = this.waiting;
    this.waiting = [];
    for (const ok of done) ok();
  }

  override render(): TemplateResult {
    const busy = this.loading || this.showSkeleton;
    return html`<div aria-busy=${busy ? "true" : "false"} style="display:contents">
      ${
        this.showSkeleton
          ? html`<span class="sr-only">${t("common.loading")}</span>
              <div class="skeleton" aria-hidden="true"><slot name="skeleton"></slot></div>`
          : this.loading
            ? null
            : html`<slot></slot>`
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-skeleton": AfSkeleton;
    "af-skeleton-gate": AfSkeletonGate;
  }
}
