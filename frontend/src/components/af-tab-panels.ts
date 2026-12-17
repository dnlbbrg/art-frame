import { css, html, type PropertyValues, type TemplateResult } from "lit";
import { property, query } from "lit/decorators.js";
import { customElement } from "../define";
import { AfElement, baseStyles, emit } from "../styles/base";
import { DUR, EASE_NAV, EASE, exitDuration, play, SHIFT } from "../styles/motion";

/** A horizontal move counts as a swipe from this many px, and only when it is clearly more sideways than down. */
export const SWIPE_PX = 56;
const SWIPE_RATIO = 2;

/**
 * Tab panels: the panels of a tab control that lives in the `tablist` slot
 * (an `af-segmented` for example). Every child with `data-tab` is a panel; all of them stay in the
 * DOM (keep-alive: a panel keeps its own state, such as the timeline's week), only the current one
 * is shown.
 *
 * A change overlaps the two panels: the old one fades out towards the side it came from while the
 * new one fades in from the other side, 8 px in tab order, so the content moves with the tab
 * highlight instead of cutting ahead of it. Reduced motion keeps the fade only. The stage holds the
 * old panel's height until the change has played, so the page below never jumps.
 *
 * Scroll rule: the tablist sticks to the top of the scroller. While it is stuck, a tab change puts
 * the new panel where it was left (its own scroll position, at least the panel's top); while the
 * tablist is still in its place, the page does not move. A horizontal swipe on the panels moves to
 * the neighbouring tab, unless it starts in something that scrolls sideways.
 *
 * Emits `af-change` (detail: the tab id) for a swipe; the tab control reports its own changes.
 */
@customElement("af-tab-panels")
export class AfTabPanels extends AfElement {
  // baseStyles carries the border-box reset: slotted panels inherit box-sizing from this shadow tree, so without it
  // every panel (and the timeline's percent wide blocks with padding) falls back to content-box.
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
      }
      .bar {
        position: sticky;
        top: 0;
        z-index: var(--af-z-local-2);
        background: var(--af-surface-ground);
      }
      .stage {
        position: relative;
        touch-action: pan-y;
      }
    `,
  ];

  /** The id of the shown panel. */
  @property() value = "";
  /** Panel ids in tab order: the direction of a change and the neighbours of a swipe. */
  @property({ attribute: false }) order: string[] = [];

  @query(".bar") private bar?: HTMLElement;
  @query(".stage") private stage?: HTMLElement;
  /** Scroll position of the page per tab, taken when the tab is left. */
  private readonly positions = new Map<string, number>();
  private running: Animation[] = [];
  private settle = 0;
  private swipe: { id: number; x: number; y: number } | null = null;

  private panels(): HTMLElement[] {
    return [...this.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.dataset.tab !== undefined);
  }

  /** The element that scrolls the page: the closest ancestor (across shadow roots) that scrolls vertically. */
  private scroller(): HTMLElement | null {
    let node: Node | null = this.parentNode;
    while (node) {
      if (node instanceof HTMLElement) {
        const y = getComputedStyle(node).overflowY;
        if (y === "auto" || y === "scroll") return node;
      }
      node = node instanceof ShadowRoot ? node.host : (node.parentNode ?? null);
    }
    return (document.scrollingElement as HTMLElement | null) ?? null;
  }

  /** Where the tablist sits in the scroller's content when it is not stuck. */
  private anchor(scroller: HTMLElement): number {
    const stage = this.stage?.getBoundingClientRect();
    const box = scroller.getBoundingClientRect();
    const barH = this.bar?.getBoundingClientRect().height ?? 0;
    return (stage?.top ?? 0) - box.top + scroller.scrollTop - barH;
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    const before = changed.get("value");
    if (typeof before === "string" && before && before !== this.value) {
      const scroller = this.scroller();
      if (scroller) this.positions.set(before, scroller.scrollTop);
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    const before = changed.get("value");
    if (typeof before === "string" && before && before !== this.value) this.change(before, this.value);
    else this.sync();
  }

  /** Shows the current panel and hides the others, without motion (first render, new panels). */
  private sync(): void {
    if (this.running.length) return;
    for (const p of this.panels()) this.show(p, p.dataset.tab === this.value);
  }

  private show(panel: HTMLElement, on: boolean): void {
    panel.hidden = !on;
    panel.inert = !on;
  }

  private finish(): void {
    window.clearTimeout(this.settle);
    for (const a of this.running) a.cancel();
    this.running = [];
    for (const p of this.panels()) {
      p.style.removeProperty("position");
      p.style.removeProperty("inset");
      p.style.removeProperty("pointer-events");
      this.show(p, p.dataset.tab === this.value);
    }
    this.stage?.style.removeProperty("min-height");
  }

  private change(from: string, to: string): void {
    const stage = this.stage;
    // Measured before anything moves: the height on screen (the old panel, or the one still fading in) and the scroll state.
    const held = stage?.getBoundingClientRect().height ?? 0;
    const scroller = this.scroller();
    const stuck = !!scroller && scroller.scrollTop > this.anchor(scroller) + 0.5;
    this.finish();
    const panels = this.panels();
    const out = panels.find((p) => p.dataset.tab === from);
    const into = panels.find((p) => p.dataset.tab === to);
    if (!into) return;
    const dir = Math.sign(this.order.indexOf(to) - this.order.indexOf(from)) || 1;
    // The stage keeps the old panel's height while the two overlap, so nothing below jumps.
    if (stage && out) stage.style.minHeight = `${held}px`;
    if (out) {
      out.hidden = false;
      out.inert = true;
      out.style.position = "absolute";
      out.style.inset = "0 0 auto 0";
      out.style.pointerEvents = "none";
    }
    this.show(into, true);
    if (scroller && stuck) {
      const top = this.anchor(scroller);
      scroller.scrollTop = Math.max(top, this.positions.get(to) ?? top);
    }
    const leave = out
      ? play(
          out,
          [
            { opacity: 1, transform: "none" },
            { opacity: 0, transform: `translateX(${-dir * SHIFT.tab}px)` },
          ],
          { duration: exitDuration(DUR.tab), easing: EASE.in, fill: "forwards" },
        )
      : null;
    const enter = play(
      into,
      [
        { opacity: 0, transform: `translateX(${dir * SHIFT.tab}px)` },
        { opacity: 1, transform: "none" },
      ],
      { duration: DUR.tab, easing: EASE_NAV },
    );
    this.running = [leave, enter].filter((a): a is Animation => !!a);
    if (!this.running.length) {
      this.finish();
      return;
    }
    void Promise.all(this.running.map((a) => a.finished.catch(() => undefined))).then(() => {
      if (this.running.length && this.running.every((a) => a.playState === "finished")) this.finish();
    });
    // A safety net when an animation never settles (a hidden document pauses them).
    this.settle = window.setTimeout(() => this.finish(), DUR.tab + 200);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.clearTimeout(this.settle);
  }

  /** The swipe starts in something that scrolls sideways (a wide timeline): that one keeps the gesture. */
  private startsInScroller(e: PointerEvent): boolean {
    for (const t of e.composedPath()) {
      if (t === this) return false;
      if (!(t instanceof HTMLElement)) continue;
      const x = getComputedStyle(t).overflowX;
      if ((x === "auto" || x === "scroll") && t.scrollWidth > t.clientWidth + 1) return true;
    }
    return false;
  }

  constructor() {
    super();
    // On the host, so a swipe that starts on a slotted panel is seen wherever the event path is cut short.
    this.addEventListener("pointerdown", this.onDown);
    this.addEventListener("pointerup", this.onUp);
    this.addEventListener("pointercancel", this.onCancel);
  }

  private onDown = (e: PointerEvent): void => {
    const onTabs = e.target instanceof Element && !!e.target.closest("[slot='tablist']");
    if (e.pointerType === "mouse" || onTabs || this.startsInScroller(e)) {
      this.swipe = null;
      return;
    }
    this.swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  private onUp = (e: PointerEvent): void => {
    const s = this.swipe;
    this.swipe = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < SWIPE_RATIO * Math.abs(dy)) return;
    const next = this.order[this.order.indexOf(this.value) + (dx < 0 ? 1 : -1)];
    if (next) emit(this, "af-change", next);
  };

  private onCancel = (): void => {
    this.swipe = null;
  };

  override render(): TemplateResult {
    return html`<div class="bar"><slot name="tablist"></slot></div>
      <div class="stage"><slot @slotchange=${() => this.sync()}></slot></div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-tab-panels": AfTabPanels;
  }
}
