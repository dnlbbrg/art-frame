import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { baseStyles } from "../styles/base";
import type { DragPicture } from "./drag-geometry";
export * from "./drag-geometry";
export * from "./drag-options";
export { beginDrag, DragSession } from "./drag-session";

/**
 * The one drag engine of the panel. Every place that carries a picture somewhere with the
 * pointer (a tray picture onto a frame on the wall or in the house, library pictures onto an album) starts a
 * `beginDrag()` session; no view draws its own ghost.
 *
 * What it does, the same everywhere:
 * 1. The ghost is a picture under the pointer, held at the point where it was grabbed (a finger holds it centred,
 *    floating `--af-drag-finger` above so the finger never hides it). It lives in the browser's top layer, so no
 *    transformed or contained ancestor can pull it away from the cursor (the old wall ghost sat far off).
 * 2. On start it grows from the thumb's own box to `--af-drag-ghost` (a phone: `-narrow`) with a lift shadow.
 * 3. Over a target with a picture area (a frame) it glides onto that area in its true crop and hovers there,
 *    `--af-drag-hover-out` larger on every side and still lifted by its shadow, so the frame's bezel, mat and
 *    colour frame it and its drop ring stays visible. Leaving the frame it glides back under the pointer. A target
 *    without a picture area (an album row) takes it smaller at the pointer. A target that cannot take it says
 *    why under the ghost, the drag goes on.
 * 4. A drop drops the hovering picture into the picture area (straight in, accelerating, its shadow gone: it
 *    lands) and a ring spreads from the picture area `--af-drag-seat-out` and fades: it is in. A picture still
 *    in the air first flies there (FLIP over transforms only). Then the view's own drop handler goes on and a
 *    panel that would cover the frame (the delivery dock) waits for the landing (drag-landing.ts). A cancel
 *    (Escape, outside, pointercancel, blur, hidden tab) flies it back.
 * 5. While carried the picture leans a little into the direction it moves and settles upright when it stops.
 * 6. Reduced motion keeps every state change as an opacity change, nothing moves, leans or scales.
 *
 * Pure geometry is exported for tests: `liftedSize`, `grabOf`, `ghostRect`, `hoverShape`, `hoverLift`,
 * `seatSpread`, `landPoint`.
 */

/* ------------------------------------------------------------------ the ghost element */

/**
 * The drawn ghost. `pos` follows the pointer at once; `box` scales around the grab point to the current shape and
 * `pic` counter-scales, so the picture keeps its aspect and shows the crop of the shape (transforms only).
 */
@customElement("af-drag-ghost")
export class AfDragGhost extends LitElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        position: fixed;
        inset: 0 auto auto 0;
        z-index: var(--af-z-drag);
        width: 0;
        height: 0;
        margin: 0;
        padding: 0;
        border: 0;
        background: none;
        overflow: visible;
        pointer-events: none;
        contain: layout style;
        opacity: 1;
        transition: opacity var(--af-dur-fast) var(--af-ease-std);
      }
      :host([data-phase="blocked"]) .box {
        opacity: var(--af-ghost-opacity);
      }
      :host([data-gone]) {
        opacity: 0;
      }
      /* the way home stays visible: the picture fades only on the last stretch, as it reaches its tile */
      :host([data-phase="back"][data-gone]) {
        transition-delay: calc(var(--af-dur-slow) - var(--af-dur-fast));
      }
      /* a landed picture rests in the frame a beat, then hands over to the frame's own progress */
      :host([data-phase="land"][data-gone]) {
        transition-duration: var(--af-dur-slow);
      }
      .pos {
        position: absolute;
        left: 0;
        top: 0;
        will-change: transform;
      }
      /* into a frame's picture area and back out to the pointer: the place glides with the shape */
      :host([data-glide]) .pos {
        transition: transform var(--af-dur-slow) var(--af-ease-out);
      }
      :host([data-phase="land"]) .pos,
      :host([data-phase="back"]) .pos {
        transition: transform var(--af-dur-slow) var(--af-ease-inout);
      }
      /* the lean into the direction of travel, around the grab point */
      .tilt {
        position: absolute;
        left: 0;
        top: 0;
        transform-origin: var(--_ox) var(--_oy);
        rotate: calc(var(--_lean, 0) * var(--af-drag-tilt));
        transition: rotate var(--af-dur-slow) var(--af-ease-out);
      }
      .box {
        position: absolute;
        left: 0;
        top: 0;
        width: var(--_w);
        height: var(--_h);
        transform-origin: var(--_ox) var(--_oy);
        transition:
          transform var(--af-dur-slow) var(--af-ease-out),
          opacity var(--af-dur-fast) var(--af-ease-std);
        will-change: transform;
      }
      :host([data-phase="land"]) .box,
      :host([data-phase="back"]) .box,
      :host([data-phase="land"]) .pic,
      :host([data-phase="back"]) .pic {
        transition-timing-function: var(--af-ease-inout);
      }
      .card,
      .clip {
        position: absolute;
        inset: 0;
        overflow: hidden;
        border-radius: var(--af-radius-xs);
        background: var(--_avg, var(--af-surface-sunken));
      }
      /* a print's edge, not a hard cut: a hairline on the picture and a close lift shadow under it */
      .clip {
        box-shadow: var(--af-ring-hairline);
      }
      .shade {
        position: absolute;
        inset: 0;
        border-radius: var(--af-radius-xs);
        box-shadow: var(--af-shadow-drag);
        transition: opacity var(--af-dur-slow) var(--af-ease-out);
      }
      /* over an album row the picture steps back flat; over a frame it keeps its lift until it drops in */
      :host([data-phase="over"]:not([data-snap])) .shade,
      :host([data-phase="land"]) .shade {
        opacity: 0;
      }
      :host([data-phase="land"]) .shade {
        transition-duration: var(--af-dur-base);
      }
      /* over a frame the picture hovers a little larger than the picture area, around the area's centre */
      .hover {
        position: absolute;
        left: 0;
        top: 0;
        transform-origin: var(--_cx) var(--_cy);
        scale: var(--_hover, 1);
        transition: scale var(--af-dur-slow) var(--af-ease-out);
      }
      /* the drop: straight in, accelerating, so it lands with a stop instead of floating down */
      :host([data-phase="land"]) .hover {
        transition: scale var(--af-dur-base) var(--af-ease-in);
      }
      /* and in: a ring leaves the picture area's edge, spreads and fades */
      .seat {
        position: absolute;
        left: 0;
        top: 0;
        width: var(--_sw);
        height: var(--_sh);
        border-radius: var(--af-radius-xs);
        outline: var(--af-border-drop);
        outline-offset: var(--af-space-0);
        opacity: 0;
        pointer-events: none;
      }
      :host([data-seated]) .seat {
        animation: af-drag-seat var(--af-dur-image) var(--af-ease-out) both;
      }
      @keyframes af-drag-seat {
        from {
          opacity: 1;
          scale: 1;
        }
        to {
          opacity: 0;
          scale: var(--_rsx) var(--_rsy);
        }
      }
      @keyframes af-drag-seat-still {
        from {
          opacity: 1;
        }
        to {
          opacity: 0;
        }
      }
      /* more than one picture: two cards fan out behind the top one */
      .card {
        box-shadow: var(--af-shadow-float);
      }
      .card.c1 {
        transform: translate(var(--af-space-1), var(--af-space-1)) rotate(var(--af-drag-fan));
      }
      .card.c2 {
        transform: translate(var(--af-space-2), var(--af-space-2)) rotate(calc(var(--af-drag-fan) * 2));
      }
      .pic,
      .card img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .pic {
        transition: transform var(--af-dur-slow) var(--af-ease-out);
        will-change: transform;
      }
      .count,
      .why {
        position: absolute;
        left: 0;
        top: 0;
        transition: transform var(--af-dur-slow) var(--af-ease-out);
      }
      .count {
        display: grid;
        place-items: center;
        min-width: var(--af-check-size);
        height: var(--af-check-size);
        padding: 0 var(--af-space-1);
        border-radius: var(--af-radius-xs);
        background: var(--af-strong);
        color: var(--af-surface-raised);
        font: var(--af-type-ui-strong);
        translate: -50% -50%;
      }
      .why {
        /* its own line length, not the zero-wide anchor's: the reason reads as one or two lines */
        width: max-content;
        max-width: var(--af-tile-max);
        padding: var(--af-space-1) var(--af-space-2);
        border-radius: var(--af-radius-xs);
        background: var(--af-surface-raised);
        box-shadow: var(--af-shadow-float);
        color: var(--af-text);
        font: var(--af-type-meta);
        opacity: 0;
        translate: 0 var(--af-space-2);
      }
      .why.show {
        opacity: 1;
        transition:
          transform var(--af-dur-slow) var(--af-ease-out),
          opacity var(--af-dur-fast) var(--af-ease-std);
      }
      @media (prefers-reduced-motion: reduce) {
        .pos,
        .box,
        .pic,
        .count,
        .why,
        .shade,
        :host([data-glide]) .pos,
        :host([data-phase="land"]) .pos,
        :host([data-phase="back"]) .pos {
          transition-property: opacity;
        }
        .tilt {
          rotate: none;
          transition: none;
        }
        .hover {
          scale: none;
          transition: none;
        }
        :host([data-seated]) .seat {
          animation-name: af-drag-seat-still;
        }
        :host([data-phase="back"][data-gone]) {
          transition-delay: 0s;
        }
      }
    `,
  ];

  @property({ attribute: false }) picture: DragPicture = { src: "", aspect: 3 / 4 };
  /** Pictures behind the top one (a multi selection), at most two are drawn. */
  @property({ attribute: false }) stack: DragPicture[] = [];
  /** Number of pictures carried; a badge from two on. */
  @property({ type: Number }) count = 1;
  @property() reason = "";

  protected override render(): TemplateResult {
    const back = this.stack.slice(0, 2);
    return html`<div class="pos" part="pos">
      <div class="tilt">
        <div class="hover">
          <div class="box" style=${`--_avg:${this.picture.avgColor ?? "var(--af-surface-sunken)"}`}>
            ${back.map((p, i) => html`<div class="card c${i + 1}" style=${`--_avg:${p.avgColor ?? "var(--af-surface-sunken)"}`}><img src=${p.src} alt="" draggable="false" /></div>`).reverse()}
            <div class="shade" aria-hidden="true"></div>
            <div class="clip"><img class="pic" src=${this.picture.src} alt="" draggable="false" /></div>
          </div>
        </div>
      </div>
      <span class="seat" aria-hidden="true"></span>
      ${this.count > 1 ? html`<span class="count" aria-hidden="true">${this.count}</span>` : nothing}
      <span class="why ${this.reason ? "show" : ""}" role="status">${this.reason}</span>
    </div>`;
  }
}

/**
 * The drop target's look, shared by every place a drag or a file drop can land: the file drop outline
 * (`--af-border-drop`, S 3.6; a target sets `--_drop-border` to take another, like an album's accent) a space outside the target, fading in. A view adds `dropTargetStyles` and sets `data-drop` on the
 * target (`over` while something that fits is above it, `blocked` when it cannot take it).
 */
export const dropTargetStyles = css`
  [data-drop] {
    position: relative;
  }
  [data-drop]::after {
    content: "";
    position: absolute;
    inset: calc(-1 * var(--_drop-out, var(--af-space-1)));
    z-index: var(--af-z-local-2);
    outline: var(--_drop-border, var(--af-border-drop));
    pointer-events: none;
    opacity: 0;
    transition: opacity var(--af-dur-fast) var(--af-ease-std);
  }
  [data-drop="over"]::after {
    opacity: 1;
  }
  [data-drop="blocked"]::after {
    outline: var(--af-border-drop-invalid);
    opacity: 1;
  }
`;

declare global {
  interface HTMLElementTagNameMap {
    "af-drag-ghost": AfDragGhost;
  }
}
