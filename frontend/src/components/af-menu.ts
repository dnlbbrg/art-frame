import { autoUpdate, computePosition, flip, offset, shift, type Placement } from "@floating-ui/dom";
import { css, html, nothing, type TemplateResult } from "lit";
import { property, query, state } from "lit/decorators.js";
import { customElement } from "../define";
import { SizeController } from "../data/layout";
import { AfElement, baseStyles, emit } from "../styles/base";
import { deepFocusables } from "../styles/focus";
import { DUR, EASE, SHIFT, play } from "../styles/motion";
import "./af-icon";
import "./af-sheet";

export interface MenuItem {
  id: string;
  label: string;
  icon?: string;
  shortcut?: string;
  /** A choice: `menuitemradio`, chosen when true (600, ink and a trailing check). */
  checked?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  /** The reason under the label, in the second grey; a disabled item keeps it readable (only its icon and label dim). */
  hint?: string;
  /** A non interactive group heading row ("Format", "Sortierung"); only `label` is used. */
  heading?: boolean;
}

/**
 * Menu: a popover anchored to the trigger in the `trigger` slot, items 36 px
 * (44 on narrow, where it opens as a bottom sheet). Arrows, Home/End, typeahead, Enter, Esc.
 * Destructive items sit at the bottom after a divider. Emits `af-select` with `{ id }`. Hover and press lay the
 * neutral state layer over an item; a choice rests in the second grey, the chosen one is
 * ink at 600 with a trailing check, an action is plain with its icon. A `heading` item is a group title.
 */
@customElement("af-menu")
export class AfMenu extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: inline-block;
        position: relative;
      }
      /* The open menu lives in the top layer (popover API): no transformed, contained or clipped
         ancestor (a sheet panel, a page in transition) can trap it or its hits. The UA popover
         box is reset so floating-ui alone places it. */
      .pop {
        position: fixed;
        z-index: var(--af-z-popover);
        inset: 0 auto auto 0;
        margin: 0;
        border: 0;
        overflow: visible;
        color: inherit;
        min-width: var(--af-popover-min);
        max-width: var(--af-popover-max);
        padding: var(--af-space-1);
        background: var(--af-surface-raised);
        border-radius: var(--af-radius-md);
        /* a hairline ring keeps the edge on a dark wall where the shadow is lost */
        box-shadow:
          var(--af-shadow-float),
          0 0 0 var(--af-line-w) var(--af-line);
      }
      .list {
        display: flex;
        flex-direction: column;
      }
      .item {
        display: flex;
        align-items: center;
        gap: var(--af-space-2);
        width: 100%;
        height: var(--af-control-h);
        padding: 0 var(--af-space-3);
        border: 0;
        border-radius: var(--af-radius-sm);
        background: transparent;
        color: var(--af-text-2);
        font: var(--af-type-ui);
        text-align: left;
        cursor: pointer;
        transition: var(--af-state-transition);
      }
      :host([size="narrow"]) .item,
      .sheet-list .item {
        height: var(--af-target-min);
      }
      /* in a sheet the items hang by their padding: their labels stand on the sheet title's edge */
      .sheet-list {
        margin-inline: calc(-1 * var(--af-space-3));
      }
      /* interaction states: hover lays the neutral state layer over the item, pressed the
         stronger one; the label keeps its colour, so the fill is the one cue */
      @media (hover: hover) {
        .item:hover:not([disabled]) {
          background-color: var(--af-layer-hover);
        }
      }
      .item:active:not([disabled]) {
        background-color: var(--af-layer-pressed);
      }
      /* keyboard: the ring sits inside the menu's padding */
      .item:focus-visible {
        outline: var(--af-rule-w) solid var(--af-focus);
        outline-offset: calc(-1 * var(--af-rule-w));
        box-shadow: none;
      }
      .item[aria-checked="true"] {
        color: var(--af-text);
        font: var(--af-type-ui-strong);
      }
      .item[disabled] {
        opacity: var(--af-disabled-opacity);
        cursor: not-allowed;
      }
      .item.destructive,
      .item.destructive:hover,
      .item.destructive:active,
      .item.destructive:focus-visible {
        color: var(--af-destructive-text);
      }
      .heading {
        padding: var(--af-space-2) var(--af-space-3) var(--af-space-1);
        color: var(--af-text-2);
        font: var(--af-type-caption);
      }
      .item.hinted {
        height: auto;
        min-height: var(--af-control-h);
        padding-block: var(--af-space-2);
      }
      :host([size="narrow"]) .item.hinted,
      .sheet-list .item.hinted {
        min-height: var(--af-target-min);
      }
      .item.hinted[disabled] {
        opacity: 1;
      }
      .item.hinted[disabled] af-icon,
      .item.hinted[disabled] .name {
        opacity: var(--af-disabled-opacity);
      }
      .hint {
        display: block;
        color: var(--af-text-2);
        font: var(--af-type-meta);
        white-space: normal;
        text-wrap: pretty;
      }
      .item .label {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .item af-icon {
        --af-icon-px: var(--af-icon-sm);
      }
      .shortcut {
        color: var(--af-text-3);
        font: var(--af-type-meta);
      }
      hr {
        height: var(--af-line-w);
        margin: var(--af-space-1) 0;
        border: 0;
        background: var(--af-line);
      }
    `,
  ];

  @property({ attribute: false }) items: MenuItem[] = [];
  @property() label = "";
  /** Where the popover opens next to its trigger (floating-ui placement); it flips when there is no room. */
  @property() placement: Placement = "bottom-start";
  /** Anchor the popover to the closest ancestor matching this selector instead of the trigger. */
  @property() anchor = "";
  /** Gap in px between the anchor and the popover. */
  @property({ type: Number }) distance = 8;
  @state() private open = false;
  @query(".pop") private pop?: HTMLElement;
  private cleanup?: () => void;
  /** Set while the menu is open at a point (a context menu): where it sits and where focus goes back to. */
  private point?: { x: number; y: number; back?: HTMLElement };
  private typed = "";
  private typedTimer = 0;
  private readonly size = new SizeController(this);

  private get trigger(): HTMLElement | null {
    return this.querySelector<HTMLElement>('[slot="trigger"]');
  }

  private toggle = (): void => {
    this.open ? this.close() : void this.show();
  };

  /** Open as a context menu at a viewport point (no trigger); `back` gets focus again when it closes. */
  openAt(x: number, y: number, back?: HTMLElement): void {
    this.close(false);
    this.point = { x, y, back };
    void this.show();
  }

  private async show(): Promise<void> {
    this.open = true;
    this.trigger?.setAttribute("aria-expanded", "true");
    await this.updateComplete;
    const pop = this.pop;
    const trigger = this.trigger;
    const at = this.point;
    // a point is a zero size reference; the menu opens to its bottom right and flips/shifts to stay in view
    const ref = at ? { getBoundingClientRect: () => new DOMRect(at.x, at.y, 0, 0) } : (this.anchor && this.closest<HTMLElement>(this.anchor)) || trigger;
    if (pop && ref) {
      if (typeof pop.showPopover === "function" && !pop.matches(":popover-open")) pop.showPopover();
      const place = async (): Promise<void> => {
        const { x, y } = await computePosition(ref, pop, {
          strategy: "fixed",
          placement: at ? "bottom-start" : this.placement,
          middleware: [offset(at ? 0 : this.distance), flip(), shift({ padding: 8 })],
        });
        pop.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      };
      if (at) {
        void place();
        window.addEventListener("scroll", this.onScroll, true);
        this.cleanup = () => window.removeEventListener("scroll", this.onScroll, true);
      } else this.cleanup = autoUpdate(ref as Element, pop, place);
      play(pop, [{ opacity: 0, translate: `0 ${-SHIFT.menu}px` } as Keyframe, { opacity: 1, translate: "0 0" } as Keyframe], { duration: DUR.base, easing: EASE.out });
    }
    this.focusItem(0);
    window.addEventListener("pointerdown", this.outside, true);
  }

  close(returnFocus = true): void {
    if (!this.open) return;
    this.cleanup?.();
    this.cleanup = undefined;
    window.removeEventListener("pointerdown", this.outside, true);
    this.open = false;
    this.trigger?.setAttribute("aria-expanded", "false");
    // the trigger is a component host (af-icon-button): focus the control inside it, else focus is lost
    // and a sheet opened from an item has nothing to return to
    const trigger = this.point ? this.point.back : this.trigger;
    this.point = undefined;
    if (returnFocus && trigger) (deepFocusables(trigger.shadowRoot ?? trigger)[0] ?? trigger).focus();
  }

  private onScroll = (e: Event): void => {
    // the menu's own list may scroll; the page or the wall moving under the pointer closes it
    if (!e.composedPath().includes(this)) this.close(false);
  };

  private outside = (e: PointerEvent): void => {
    if (!e.composedPath().includes(this)) this.close(false);
  };

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("click", this.onTriggerClick);
    this.addEventListener("keydown", this.onTriggerKey);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.cleanup?.();
    window.removeEventListener("pointerdown", this.outside, true);
    this.removeEventListener("click", this.onTriggerClick);
    this.removeEventListener("keydown", this.onTriggerKey);
  }

  private onTriggerClick = (e: MouseEvent): void => {
    const t = this.trigger;
    if (t && e.composedPath().includes(t)) this.toggle();
  };

  private onTriggerKey = (e: KeyboardEvent): void => {
    const t = this.trigger;
    if (!t || !e.composedPath().includes(t) || this.open) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      void this.show();
    }
  };

  private itemEls(): HTMLButtonElement[] {
    return [...this.renderRoot.querySelectorAll<HTMLButtonElement>(".item:not([disabled])")];
  }

  private focusItem(index: number): void {
    const items = this.itemEls();
    if (!items.length) return;
    const i = (index + items.length) % items.length;
    items[i]?.focus();
  }

  private onMenuKey(e: KeyboardEvent): void {
    const items = this.itemEls();
    const current = items.indexOf(this.renderRoot.querySelector<HTMLButtonElement>(".item:focus") as HTMLButtonElement);
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        this.focusItem(current + 1);
        break;
      case "ArrowUp":
        e.preventDefault();
        this.focusItem(current - 1);
        break;
      case "Home":
        e.preventDefault();
        this.focusItem(0);
        break;
      case "End":
        e.preventDefault();
        this.focusItem(items.length - 1);
        break;
      case "Escape":
        e.preventDefault();
        e.stopPropagation();
        this.close();
        break;
      case "Tab":
        // the popover is no modal and Tab leaves it; the sheet of a narrow menu keeps Tab inside itself
        if (this.size.value !== "narrow") this.close(false);
        break;
      default:
        if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) {
          window.clearTimeout(this.typedTimer);
          this.typed += e.key.toLowerCase();
          this.typedTimer = window.setTimeout(() => (this.typed = ""), 600);
          const hit = items.findIndex((el) => (el.textContent ?? "").trim().toLowerCase().startsWith(this.typed));
          if (hit >= 0) items[hit]?.focus();
        }
    }
  }

  private select(item: MenuItem): void {
    if (item.disabled) return;
    this.close();
    emit(this, "af-select", { id: item.id });
  }

  /** `lead`: some item of the menu has an icon, so an item without one keeps the icon column empty and every label starts at one x. */
  private renderItem(item: MenuItem, lead: boolean): TemplateResult {
    if (item.heading) return html`<div class="heading" role="presentation">${item.label}</div>`;
    return html`<button
      class="item ${item.destructive ? "destructive" : ""} ${item.hint ? "hinted" : ""}"
      role=${item.checked !== undefined ? "menuitemradio" : "menuitem"}
      aria-checked=${item.checked !== undefined ? String(item.checked) : nothing}
      ?disabled=${item.disabled}
      @click=${() => this.select(item)}
    >
      ${item.icon || lead ? html`<af-icon name=${item.icon ?? ""}></af-icon>` : nothing}
      <span class="label">${item.hint ? html`<span class="name">${item.label}</span><span class="hint">${item.hint}</span>` : item.label}</span>
      ${item.shortcut && this.size.value !== "narrow" ? html`<span class="shortcut">${item.shortcut}</span>` : nothing} ${item.checked ? html`<af-icon name="check"></af-icon>` : nothing}
    </button>`;
  }

  private renderList(): TemplateResult {
    const normal = this.items.filter((i) => !i.destructive);
    const danger = this.items.filter((i) => i.destructive);
    const lead = this.items.some((i) => i.icon);
    return html`<div class="list" role="menu" aria-label=${this.label} @keydown=${this.onMenuKey}>
      ${normal.map((i) => this.renderItem(i, lead))}${danger.length ? html`<hr />` : nothing}${danger.map((i) => this.renderItem(i, lead))}
    </div>`;
  }

  /** The host says it is open, so its owner can keep the trigger visible while the menu is. */
  protected override updated(): void {
    this.toggleAttribute("open", this.open);
  }

  override render(): TemplateResult {
    const narrow = this.size.value === "narrow";
    return html`<slot name="trigger" aria-haspopup="menu"></slot> ${this.open && !narrow ? html`<div class="pop" popover="manual">${this.renderList()}</div>` : nothing}
      ${
        narrow
          ? html`<af-sheet heading=${this.label} ?open=${this.open} @af-close=${() => this.close()}>
              <div class="sheet-list">${this.renderList()}</div>
            </af-sheet>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-menu": AfMenu;
  }
}
