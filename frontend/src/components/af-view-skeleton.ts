import { ContextConsumer } from "@lit/context";
import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { styleMap } from "lit/directives/style-map.js";
import { storeContext } from "../data/store";
import { AfElement, baseStyles } from "../styles/base";
import "./af-skeleton";

export type SkeletonLayout = "wall" | "frames" | "library" | "schedules" | "activity" | "settings" | "page";

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** A colour the store hands over as an image's average (`#rgb`, `#rrggbb`), nothing else reaches a style. */
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * The average colours of the first library images (or frames) the store already holds, in the order
 * the page shows them: the skeleton's tiles and cards take them, so the page arrives in the colours of
 * its pictures instead of a flat grey (a grey skeleton read as a blank page). Pure.
 */
export function libraryTints(images: readonly { avg_color?: string | null }[] | undefined, n: number): string[] {
  return (images ?? [])
    .map((i) => i.avg_color ?? "")
    .filter((c) => HEX.test(c))
    .slice(0, n);
}

/**
 * What a screen shows while bootstrap data is on its way: the final layout of
 * that screen in `--af-surface-sunken` blocks, never a spinner page and never a generic card grid. Built only
 * from `af-skeleton` blocks; `layout` picks the screen. Narrow layouts follow the container width.
 * The library's tiles and the frame cards take the average colours of the pictures the store holds (`libraryTints`).
 */
@customElement("af-view-skeleton")
export class AfViewSkeleton extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
        container-type: inline-size;
      }
      .head {
        display: grid;
        gap: var(--af-space-2);
        margin-bottom: var(--af-space-8);
      }
      .title {
        --af-skeleton-w: var(--af-skeleton-title-w);
        --af-skeleton-h: var(--af-skeleton-title-h);
      }
      .fact {
        --af-skeleton-w: var(--af-tile-min);
        --af-skeleton-h: var(--af-skeleton-line);
      }
      .l1 {
        --af-skeleton-w: 70%;
        --af-skeleton-h: var(--af-skeleton-line-lg);
      }
      .l2 {
        --af-skeleton-w: 45%;
        --af-skeleton-h: var(--af-skeleton-line);
      }

      /* wall: place tabs, the 3:2 wall photo, the tray strip */
      .wall {
        display: grid;
        grid-template-rows: var(--af-toolbar-h) minmax(0, 1fr) var(--af-thumb-lg);
        height: 100%;
        min-height: calc(3 * var(--af-tile-min));
        /* the wall view's content edge, so the skeleton swaps for the view without a shift */
        --_inline: var(--af-edge);
      }
      .tabs {
        display: flex;
        align-items: center;
        gap: var(--af-space-6);
        padding: 0 var(--_inline);
        border-bottom: var(--af-border);
        --af-skeleton-w: var(--af-thumb-lg);
        --af-skeleton-h: var(--af-skeleton-line);
      }
      .stage {
        display: grid;
        place-items: center;
        padding: var(--af-space-6) var(--_inline);
      }
      .photo {
        --af-skeleton-ratio: 3 / 2;
        --af-skeleton-h: auto;
        --af-skeleton-w: min(100%, calc((100dvh - 2 * var(--af-toolbar-h) - var(--af-thumb-lg) - 2 * var(--af-space-6)) * 1.5));
        --af-skeleton-radius: var(--af-radius-sm);
        max-height: 100%;
      }
      .tray {
        display: flex;
        align-items: center;
        gap: var(--af-space-2);
        padding: 0 var(--_inline);
        border-top: var(--af-border);
        overflow: hidden;
      }
      .tray .for {
        --af-skeleton-w: var(--af-tile-min);
        --af-skeleton-h: var(--af-skeleton-line);
        margin-right: var(--af-space-4);
      }
      .tray af-skeleton:not(.for) {
        --af-skeleton-w: var(--af-thumb-md);
        --af-skeleton-h: calc(var(--af-space-12) + var(--af-space-6));
        flex: none;
      }
      /* narrow wall (the view's narrow branch): a tab row, a full-bleed 4:3 photo, the
         "frames on this wall" header with its button, then the row of mini frame cards */
      .wall-row {
        display: none;
      }
      .row-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: var(--af-space-6) var(--af-gutter) var(--af-space-3);
      }
      .row-head .h {
        --af-skeleton-w: var(--af-tile-min);
        --af-skeleton-h: var(--af-skeleton-line-lg);
      }
      .row-head .btn {
        --af-skeleton-w: calc(2 * var(--af-space-16));
        --af-skeleton-h: var(--af-control-h);
        --af-skeleton-radius: var(--af-radius-sm);
      }
      .frames {
        display: flex;
        gap: var(--af-space-4);
        padding: var(--af-space-1) var(--af-gutter) 0;
        overflow: hidden;
      }
      .frames > div {
        display: grid;
        flex: none;
        gap: var(--af-space-3);
        width: var(--af-frame-mini);
      }

      /* frames: framed cards, 4 across wide, 2 narrow */
      .cards {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: var(--af-space-4);
      }
      .card {
        display: grid;
        gap: var(--af-space-3);
        align-content: start;
        padding: var(--af-space-4);
        background: var(--af-surface-raised);
        border: var(--af-border);
        border-radius: var(--af-radius-md);
      }
      .frame {
        --af-skeleton-ratio: 267 / 335; /* the factory frame upright, data/frame-specs Gen 2 13.3 */
        --af-skeleton-h: auto;
      }

      /* library: rail and a grid of 3:4 tiles */
      .lib {
        display: grid;
        grid-template-columns: var(--af-rail) minmax(0, 1fr);
        gap: var(--af-space-8);
      }
      .rail {
        display: grid;
        gap: var(--af-space-3);
        align-content: start;
        --af-skeleton-h: var(--af-skeleton-line);
      }
      .tiles {
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: var(--af-space-3);
      }
      .tile {
        --af-skeleton-ratio: 3 / 4;
        --af-skeleton-h: auto;
      }

      /* schedules: the day line card, then the schedule rows */
      .dayline {
        --af-skeleton-h: calc(2 * var(--af-space-16));
        --af-skeleton-radius: var(--af-radius-md);
        margin-bottom: var(--af-space-8);
      }
      .rows {
        display: grid;
      }
      .row {
        display: grid;
        grid-template-columns: var(--af-thumb-sm) minmax(0, 1fr) var(--af-thumb-lg);
        align-items: center;
        gap: var(--af-space-4);
        min-height: var(--af-space-16);
        border-bottom: var(--af-border);
      }
      .row .thumb {
        --af-skeleton-w: var(--af-thumb-sm);
        --af-skeleton-h: var(--af-skeleton-thumb-h);
      }
      .row .end {
        --af-skeleton-h: var(--af-skeleton-line);
      }

      /* settings: the budget instrument, then grouped rows */
      .meter {
        display: grid;
        gap: var(--af-space-3);
        max-width: var(--af-dialog-lg);
        margin-bottom: var(--af-space-12);
      }
      .figure {
        --af-skeleton-w: var(--af-tile-min);
        --af-skeleton-h: var(--af-space-12);
      }
      .bar {
        --af-skeleton-h: var(--af-space-3);
      }
      .curve {
        --af-skeleton-h: var(--af-chart-h);
      }

      @container (width < 600px) {
        .cards {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .lib {
          grid-template-columns: minmax(0, 1fr);
        }
        .rail {
          display: none;
        }
        .tiles {
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: var(--af-space-1);
        }
        .wall {
          grid-template-rows: var(--af-space-12) auto auto;
          align-content: start;
          min-height: 0;
        }
        .tabs {
          padding: 0 var(--af-gutter);
        }
        .wall .stage {
          display: block;
          padding: 0;
        }
        .wall .photo {
          --af-skeleton-ratio: 4 / 3;
          --af-skeleton-w: 100%;
          --af-skeleton-radius: 0;
        }
        .wall .tray {
          display: none;
        }
        .wall-row {
          display: block;
        }
        .row {
          grid-template-columns: var(--af-thumb-sm) minmax(0, 1fr);
        }
        .row .end {
          display: none;
        }
      }
      @container (600px <= width < 1000px) {
        .cards {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
        .lib {
          grid-template-columns: minmax(0, 1fr);
        }
        .rail {
          display: none;
        }
        .tiles {
          grid-template-columns: repeat(4, minmax(0, 1fr));
        }
      }
    `,
  ];

  @property({ reflect: true }) layout: SkeletonLayout = "page";

  /** Read once: a skeleton lives for a moment and never waits for data. */
  private readonly store = new ContextConsumer(this, { context: storeContext, subscribe: false });

  private head(): TemplateResult {
    return html`<div class="head"><af-skeleton class="title"></af-skeleton><af-skeleton class="fact"></af-skeleton></div>`;
  }

  private rows(n: number): TemplateResult {
    return html`<div class="rows">
      ${range(n).map(
        () =>
          html`<div class="row">
            <af-skeleton class="thumb"></af-skeleton>
            <div><af-skeleton class="l1"></af-skeleton></div>
            <af-skeleton class="end"></af-skeleton>
          </div>`,
      )}
    </div>`;
  }

  private tiles(n: number): TemplateResult[] {
    const tints = libraryTints(this.store.value?.library?.({ view: "all" })?.images, n);
    return range(n).map((i) => html`<af-skeleton class="tile" style=${styleMap(tints[i] ? { background: tints[i] } : {})}></af-skeleton>`);
  }

  /** Frame cards in the colours of the pictures the frames show (a flat grey page read as blank). */
  private cards(n: number): TemplateResult[] {
    const tints = libraryTints(this.store.value?.state?.frames, n);
    return range(n).map(
      (i) =>
        html`<div class="card">
          <af-skeleton class="frame" style=${styleMap(tints[i] ? { background: tints[i] } : {})}></af-skeleton><af-skeleton class="l1"></af-skeleton><af-skeleton class="l2"></af-skeleton>
        </div>`,
    );
  }

  override render(): TemplateResult | typeof nothing {
    switch (this.layout) {
      case "wall":
        return html`<div class="wall">
          <div class="tabs">${range(3).map(() => html`<af-skeleton></af-skeleton>`)}</div>
          <div class="stage"><af-skeleton class="photo"></af-skeleton></div>
          <div class="tray"><af-skeleton class="for"></af-skeleton>${range(10).map(() => html`<af-skeleton></af-skeleton>`)}</div>
          <div class="wall-row">
            <div class="row-head"><af-skeleton class="h"></af-skeleton><af-skeleton class="btn"></af-skeleton></div>
            <div class="frames">${range(2).map(() => html`<div><af-skeleton class="frame"></af-skeleton><af-skeleton class="l1"></af-skeleton><af-skeleton class="l2"></af-skeleton></div>`)}</div>
          </div>
        </div>`;
      case "library":
        return html`${this.head()}
          <div class="lib">
            <div class="rail">${range(6).map(() => html`<af-skeleton class="l1"></af-skeleton>`)}</div>
            <div class="tiles">${this.tiles(18)}</div>
          </div>`;
      case "schedules":
        return html`${this.head()}<af-skeleton class="dayline"></af-skeleton>${this.rows(4)}`;
      case "activity":
        return html`${this.head()}${this.rows(8)}`;
      case "settings":
        return html`${this.head()}
          <div class="meter"><af-skeleton class="figure"></af-skeleton><af-skeleton class="bar"></af-skeleton><af-skeleton class="curve"></af-skeleton></div>
          ${this.rows(3)}`;
      case "frames":
      case "page":
      default:
        return html`${this.head()}
          <div class="cards">${this.cards(4)}</div>`;
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-view-skeleton": AfViewSkeleton;
  }
}
