import { css, html, nothing, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../define";
import { formatNumber, t } from "../i18n";
import { AfElement, baseStyles, emit, scrollerStyles, textStyles } from "../styles/base";
import { prefetchCancel, prefetchDwell, prefetchNow } from "../nav-intent";
import "./af-icon";
import "./af-icon-button";
import { IndicatorController } from "./indicator";
import { rovingNext } from "./roving";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  /** Tabs mode: the plain figure after the label. */
  count?: number;
  /** Steps mode: the step is finished (a tick instead of its number). */
  done?: boolean;
  /** Tabs mode: something inside was changed; a dot beside the label and `changed-label` for a screen reader. */
  changed?: boolean;
  /** Tabs mode: a tooltip text; the host's own tooltip finds it as `data-tip`. */
  tip?: string;
}

/**
 * Section navigation: text links in the toolbar, the current one with a 2 px
 * ink rule flush with the toolbar's bottom border. They are links that change the route, not a
 * tablist. The rule slides between tabs on transform and scale only. `mode="tabs"` is the in-page
 * form: buttons with `role="tab"` that fire `af-change` with the item id instead of changing
 * the route; one tab stop, Left, Right, Home and End move and choose. A row wider than the host scrolls with an
 * edge fade and a chevron on each side that has more to reveal. Slotted content (a "+ Ort" button) follows the
 * last tab and scrolls with it. `mode="steps"` (4.22) is the chapter register of a first run: one button per step with
 * its number (a tick once `done`), `aria-current="step"` on `value`, `af-change` with the id, `done-label` the words
 * a screen reader adds to a finished step.
 */
@customElement("af-segmented-nav")
export class AfSegmentedNav extends AfElement {
  static override styles = [
    baseStyles,
    textStyles,
    scrollerStyles,
    css`
      :host {
        display: block;
        align-self: stretch;
        --af-mark-level: var(--af-place-mark);
      }
      nav {
        position: relative;
        display: flex;
        justify-content: var(--af-nav-justify, flex-start);
        gap: var(--af-space-4);
        height: 100%;
      }
      a,
      button {
        position: relative;
        display: inline-flex;
        border: 0;
        background: transparent;
        cursor: pointer;
        align-items: center;
        height: 100%;
        padding: 0 var(--af-space-1);
        color: var(--af-rest);
        font: var(--af-type-ui);
        text-decoration: none;
        white-space: nowrap;
        transition: var(--af-state-transition);
        -webkit-tap-highlight-color: transparent;
      }
      a[aria-current="page"],
      button[aria-selected="true"] {
        color: var(--af-text);
        font: var(--af-type-ui-strong);
      }
      :host([mode="tabs"]) nav {
        overflow-x: auto;
      }
      /* tabs: the scroller reaches one space step past the host on both sides for the focus rings and gives it back
         with the margin; the clip keeps the right side from showing a sliver of the next tab beside the chevron. The end
         padding is one step wider: the clip sits one step inside the scroller, so the last item's ring (the "+ Ort"
         button) stays inside it */
      :host([mode="tabs"]) {
        position: relative;
        min-width: 0;
        clip-path: inset(0 0 0 calc(-1 * var(--af-space-2)));
      }
      :host([mode="tabs"]) nav {
        padding-inline: var(--af-space-2) var(--af-space-4);
        margin-inline: calc(-1 * var(--af-space-2));
        scroll-padding-inline: var(--af-space-4);
      }
      button:active:not([aria-selected="true"]) {
        opacity: var(--af-press-opacity);
      }
      /* steps: a numbered round marker before the label, a tick once the step is done; wraps instead of scrolling */
      :host([mode="steps"]) nav {
        flex-wrap: wrap;
        gap: var(--af-space-1) var(--af-space-2);
        height: auto;
      }
      :host([mode="steps"]) button {
        gap: var(--af-space-2);
        height: auto;
        min-height: var(--af-target-min);
        padding: 0 var(--af-space-2);
        color: var(--af-text-3);
      }
      :host([mode="steps"]) button.done {
        color: var(--af-text-2);
      }
      :host([mode="steps"]) button[aria-current="step"] {
        color: var(--af-text);
        font: var(--af-type-ui-strong);
      }
      .num {
        display: inline-grid;
        place-items: center;
        flex: none;
        width: var(--af-icon-size);
        height: var(--af-icon-size);
        border: var(--af-line-w) solid currentColor;
        border-radius: var(--af-radius-round);
        font: var(--af-type-meta);
        font-variant-numeric: tabular-nums;
        --af-icon-px: var(--af-icon-xs);
      }
      .done .num {
        border-color: var(--af-text);
        background: var(--af-text);
        color: var(--af-surface-ground);
      }
      /* a mark that something inside the tab was changed; the open tab shows its own mark instead */
      .dot {
        flex: none;
        align-self: center;
        position: relative;
        top: calc(-1 * var(--af-space-2));
        width: var(--af-space-2);
        height: var(--af-space-2);
        margin-left: var(--af-space-1);
        border-radius: var(--af-radius-round);
        background: var(--af-text-2);
      }
      .trailing {
        flex: none;
        display: inline-flex;
        align-items: center;
      }
      /* the chevrons stand on the bar, not on a picture: bar ground behind them, so no label shows through */
      .chev {
        position: absolute;
        top: 50%;
        z-index: var(--af-z-local-2);
        background: var(--af-surface-ground);
        border-radius: var(--af-control-radius, var(--af-radius-sm));
        transform: translateY(-50%);
        opacity: 0;
        pointer-events: none;
        transition: opacity var(--af-dur-fast) var(--af-ease-std);
      }
      .chev.back {
        left: 0;
      }
      .chev.fwd {
        right: 0;
      }
      /* shown whenever there is more to scroll to, not only on hover: on touch it is the cue that a cut tab continues */
      .chev.on {
        opacity: 1;
        pointer-events: auto;
      }
      /* label and count share one baseline; the count stands --af-count-gap after the label's text, its inline
         padding counted in */
      .face {
        display: inline-flex;
        align-items: baseline;
        border-radius: var(--af-radius-xs);
      }
      .face .count {
        margin-inline-start: calc(var(--af-count-gap) - var(--af-space-0));
      }
      .label {
        position: relative;
        display: inline-flex;
        flex-direction: column;
        padding: var(--af-space-1) var(--af-space-0);
        border-radius: var(--af-radius-xs);
        transition: var(--af-state-transition);
      }
      /* a hidden 600 copy reserves the width of the chosen weight, so choosing never shifts the row */
      .label::after {
        content: attr(data-text);
        height: 0;
        overflow: hidden;
        visibility: hidden;
        font: var(--af-type-ui-strong);
      }
      /* hover previews the mark in the preview grey; it is always there at opacity 0, so nothing shifts */
      a::after,
      button::after {
        content: "";
        position: absolute;
        left: var(--af-space-1);
        right: var(--af-space-1);
        bottom: 0;
        height: var(--af-rule-w);
        background: var(--_rule, var(--af-place-mark));
        opacity: 0;
        transition: opacity var(--af-dur-state) var(--af-ease-state);
      }
      /* hover: the mark preview alone, the label keeps its rest grey (one cue) */
      @media (hover: hover) {
        a:not([aria-current="page"]):hover::after,
        button:not([aria-selected="true"]):hover::after {
          --_rule: var(--af-mark-preview);
          opacity: 1;
        }
      }
      /* pressed: the label settles and the mark takes its final colour; nothing is painted behind it */
      a:active:not([aria-current="page"]),
      button:active:not([aria-selected="true"]) {
        color: var(--af-text);
      }
      a:active:not([aria-current="page"])::after,
      button:active:not([aria-selected="true"])::after {
        --_rule: var(--af-place-mark);
        opacity: 1;
      }
      a:active .label,
      button:active .label {
        transform: translateY(var(--af-press-shift));
      }
      a:focus-visible,
      button:focus-visible {
        outline: none;
        box-shadow: none;
      }
      /* a tab's ring encloses its label and its count (.face), not the label alone */
      a:focus-visible .label,
      :host([mode="steps"]) button:focus-visible .label,
      button:focus-visible .face {
        outline: var(--af-rule-w) solid var(--af-focus);
        outline-offset: var(--af-focus-offset);
        box-shadow: var(--af-focus-ring);
      }
      .rule {
        position: absolute;
        left: 0;
        bottom: 0;
        width: var(--af-line-w);
        height: var(--af-rule-w);
        background: var(--af-place-mark);
        transform-origin: left center;
        opacity: 0;
        pointer-events: none;
      }
    `,
  ];

  @property({ attribute: false }) items: NavItem[] = [];
  @property() current = "";
  @property() label = "";
  @property({ reflect: true }) mode: "links" | "tabs" | "steps" = "links";
  /** Steps mode: what a screen reader adds after a finished step ("erledigt"). */
  @property({ attribute: "done-label" }) doneLabel = "";
  /** Tabs mode: what a screen reader adds after a tab with changes ("geändert"). */
  @property({ attribute: "changed-label" }) changedLabel = "";
  /** Tabs mode: the id of the selected tab. */
  @property() value = "";
  @state() private fadeStart = false;
  @state() private fadeEnd = false;
  private observer?: ResizeObserver;
  private settled = false;
  /** One indicator controller for every sliding rule. */
  private readonly rule = new IndicatorController(this, {
    container: () => this.renderRoot.querySelector("nav"),
    indicator: () => this.renderRoot.querySelector(".rule"),
    current: () => this.renderRoot.querySelector('a[aria-current="page"] .label, button[aria-selected="true"] .label'),
    inFrame: true,
  });

  private onClick(e: MouseEvent, item: NavItem): void {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    emit(this, "af-navigate", item.href);
  }

  private readonly onScroll = (): void => {
    const nav = this.renderRoot.querySelector("nav");
    if (!nav) return;
    this.fadeStart = nav.scrollLeft > 0;
    this.fadeEnd = nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 1;
  };

  private page(dir: 1 | -1): void {
    const nav = this.renderRoot.querySelector("nav");
    nav?.scrollBy({ left: dir * nav.clientWidth * 0.6, behavior: "smooth" });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.observer = new ResizeObserver(() => this.onScroll());
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.observer?.disconnect();
  }

  protected override firstUpdated(): void {
    if (this.mode !== "tabs") return;
    this.onScroll();
    const nav = this.renderRoot.querySelector("nav");
    if (nav) this.observer?.observe(nav);
  }

  protected override updated(changed: Map<string, unknown>): void {
    if (this.mode !== "tabs") return;
    // slotted content and fonts may settle after this render: measure the fade edges again
    requestAnimationFrame(this.onScroll);
    if (changed.has("value")) {
      this.renderRoot.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ inline: "nearest", block: "nearest", behavior: this.settled ? "smooth" : "auto" });
    }
    this.settled = this.items.length > 0;
  }

  private onKey(e: KeyboardEvent, index: number): void {
    const next = rovingNext(e.key, index, this.items.length, "horizontal");
    const item = this.items[next];
    if (!item) return;
    e.preventDefault();
    emit(this, "af-change", item.id);
    void this.updateComplete.then(() => this.renderRoot.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus());
  }

  override render(): TemplateResult {
    if (this.mode === "tabs") {
      return html`<nav
        role="tablist"
        aria-label=${this.label}
        class="no-scrollbar fade-x ${this.fadeStart ? "fade-start" : ""} ${this.fadeEnd ? "fade-end" : ""}"
        @scroll=${this.onScroll}
      >
        ${this.items.map(
          (item, i) => html`<button
            type="button"
            role="tab"
            class="tab"
            data-id=${item.id}
            data-tip=${item.tip ?? nothing}
            aria-selected=${item.id === this.value ? "true" : "false"}
            tabindex=${item.id === this.value || (i === 0 && !this.items.some((x) => x.id === this.value)) ? "0" : "-1"}
            @click=${() => item.id !== this.value && emit(this, "af-change", item.id)}
            @keydown=${(e: KeyboardEvent) => this.onKey(e, i)}
          >
            <span class="face"><span class="label" data-text=${item.label}>${item.label}</span>${item.count === undefined ? nothing : html`<span class="count">${formatNumber(item.count)}</span>`}</span>${item.changed && item.id !== this.value
              ? html`<i class="dot" aria-hidden="true"></i>`
              : nothing}${item.changed && this.changedLabel ? html`<span class="sr-only">, ${this.changedLabel}</span>` : nothing}
          </button>`,
        )}
        <span class="trailing"><slot></slot></span>
        <span class="rule" aria-hidden="true"></span>
      </nav>
      <af-icon-button class="chev back ${this.fadeStart ? "on" : ""}" icon="previous" size="sm" label=${t("action.scrollBack")} @click=${() => this.page(-1)}></af-icon-button>
      <af-icon-button class="chev fwd ${this.fadeEnd ? "on" : ""}" icon="next" size="sm" label=${t("action.scrollForward")} @click=${() => this.page(1)}></af-icon-button>`;
    }
    if (this.mode === "steps") {
      return html`<nav aria-label=${this.label}>
        ${this.items.map(
          (item, i) => html`<button type="button" class=${item.done ? "done" : ""} aria-current=${item.id === this.value ? "step" : nothing} @click=${() => emit(this, "af-change", item.id)}>
            <span class="num" aria-hidden="true">${item.done ? html`<af-icon name="check"></af-icon>` : i + 1}</span>
            <span class="label" data-text=${item.label}>${item.label}</span>${item.done && this.doneLabel ? html`<span class="sr-only">, ${this.doneLabel}</span>` : nothing}
          </button>`,
        )}
      </nav>`;
    }
    return html`<nav aria-label=${this.label}>
      ${this.items.map(
        (item) => html`<a
          href=${item.href}
          aria-current=${item.id === this.current ? "page" : "false"}
          @click=${(e: MouseEvent) => this.onClick(e, item)}
          @pointerenter=${() => prefetchDwell(this, item.href)}
          @pointerleave=${prefetchCancel}
          @pointerdown=${() => prefetchNow(this, item.href)}
          @focus=${() => prefetchNow(this, item.href)}
          ><span class="label" data-text=${item.label}>${item.label}</span></a
        >`,
      )}
      <span class="rule" aria-hidden="true"></span>
    </nav>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-segmented-nav": AfSegmentedNav;
  }
}
