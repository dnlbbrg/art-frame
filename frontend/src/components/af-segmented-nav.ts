import { html, nothing, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../define";
import { formatNumber, t } from "../i18n";
import { AfElement, baseStyles, emit, scrollerStyles, textStyles } from "../styles/base";
import { prefetchCancel, prefetchDwell, prefetchNow } from "../nav-intent";
import "./af-icon";
import "./af-icon-button";
import { segmentedNavStyles } from "./af-segmented-nav-styles";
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
  static override styles = [baseStyles, textStyles, scrollerStyles, segmentedNavStyles];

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
  /** Whether something follows the last tab (the "+ Wand" button): an empty slot would still add its gap after the tabs. */
  @state() private hasTrailing = false;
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

  /** Scrolls the chosen tab into the strip (tabs mode), clear of the fade and the chevron at the edge. */
  private showSelected(smooth: boolean): void {
    this.renderRoot.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView?.({ inline: "nearest", block: "nearest", behavior: smooth ? "smooth" : "auto" });
  }

  private page(dir: 1 | -1): void {
    const nav = this.renderRoot.querySelector("nav");
    nav?.scrollBy({ left: dir * nav.clientWidth * 0.6, behavior: "smooth" });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // a strip that gets narrower (an edit row beside it takes room) keeps its chosen tab in sight
    this.observer = new ResizeObserver(() => {
      this.onScroll();
      this.showSelected(false);
    });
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
    if (changed.has("value")) this.showSelected(this.settled);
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
      // the scroller is no landmark and no tablist: the tablist holds the tabs only, so the slotted "+" button
      // after them is no stray child of it (display: contents keeps the tabs in the scroller's flex row)
      return html`<nav role="none" class="no-scrollbar fade-x ${this.fadeStart ? "fade-start" : ""} ${this.fadeEnd ? "fade-end" : ""}" @scroll=${this.onScroll}>
          <div role="tablist" aria-label=${this.label}>
            ${this.items.map(
              (item, i) =>
                html`<button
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
                  <span class="face"
                    ><span class="label" data-text=${item.label}>${item.label}</span>${item.count === undefined ? nothing : html`<span class="count">${formatNumber(item.count)}</span>`}</span
                  >${
                    item.changed && item.id !== this.value ? html`<i class="dot" aria-hidden="true"></i>` : nothing
                  }${item.changed && this.changedLabel ? html`<span class="sr-only">, ${this.changedLabel}</span>` : nothing}
                </button>`,
            )}
          </div>
          <span class="trailing" ?hidden=${!this.hasTrailing}><slot @slotchange=${(e: Event) => (this.hasTrailing = (e.target as HTMLSlotElement).assignedElements().length > 0)}></slot></span>
          <span class="rule" aria-hidden="true"></span>
        </nav>
        <af-icon-button
          class="chev back ${this.fadeStart ? "on" : ""}"
          ?inert=${!this.fadeStart}
          icon="previous"
          size="sm"
          label=${t("action.scrollBack")}
          @click=${() => this.page(-1)}
        ></af-icon-button>
        <af-icon-button class="chev fwd ${this.fadeEnd ? "on" : ""}" ?inert=${!this.fadeEnd} icon="next" size="sm" label=${t("action.scrollForward")} @click=${() => this.page(1)}></af-icon-button>`;
    }
    if (this.mode === "steps") {
      return html`<nav aria-label=${this.label}>
        ${this.items.map(
          (item, i) =>
            html`<button type="button" class=${item.done ? "done" : ""} aria-current=${item.id === this.value ? "step" : nothing} @click=${() => emit(this, "af-change", item.id)}>
              <span class="num" aria-hidden="true">${item.done ? html`<af-icon name="check"></af-icon>` : i + 1}</span>
              <span class="label" data-text=${item.label}>${item.label}</span>${item.done && this.doneLabel ? html`<span class="sr-only">, ${this.doneLabel}</span>` : nothing}
            </button>`,
        )}
      </nav>`;
    }
    return html`<nav aria-label=${this.label}>
      ${this.items.map(
        (item) =>
          html`<a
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
