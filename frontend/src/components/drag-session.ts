import { DUR, prefersReducedMotion } from "../styles/motion";
import { hasTopLayer } from "./top-layer";
import type { AfDragGhost } from "./af-drag-ghost";
import { trackLanding } from "./drag-landing";
import { ghostRect, grabOf, hoverLift, hoverShape, landPoint, leanOf, liftedLong, liftedSize, sameRect, seatSpread, snapRect, DRAG_SLOP, TOUCH_HOLD } from "./drag-geometry";
import type { DropHit, Grab, Rect, Size } from "./drag-geometry";
import type { DragOptions, SessionState } from "./drag-options";
import { releaseClickGuard, scrollTowardPointer, swallowClick, wait } from "./drag-session-helpers";

/** Sessions alive right now; a new press ends a stuck one first. */
const live = new Set<DragSession>();

/** Start watching a press; it becomes a drag once it moves (or a finger holds). */
export function beginDrag(options: DragOptions): DragSession {
  for (const s of [...live]) s.abort();
  releaseClickGuard();
  return new DragSession(options);
}

export class DragSession {
  state: SessionState = "pending";
  ghost?: AfDragGhost;
  /** The current target, as `hit()` returned it on the last move. */
  target: DropHit | null = null;
  private readonly start: { x: number; y: number };
  private last: { x: number; y: number };
  private grab: Grab = { u: 0.5, v: 0.5 };
  private base: Size = { w: 1, h: 1 };
  private shape: Size = { w: 1, h: 1 };
  private holdTimer = 0;
  private scrollFrame = 0;
  private glideTimer = 0;
  private leanTimer = 0;
  /** The picture area the ghost sits in right now (a frame under the pointer), or null: it follows the pointer. */
  private snap: Rect | null = null;
  private readonly touch: boolean;

  constructor(private readonly o: DragOptions) {
    this.start = { x: o.down.clientX, y: o.down.clientY };
    this.last = { ...this.start };
    this.touch = o.down.pointerType === "touch";
    live.add(this);
    window.addEventListener("pointermove", this.onMove, { passive: false });
    window.addEventListener("pointerup", this.onUp);
    window.addEventListener("pointercancel", this.onPointerCancel);
    window.addEventListener("keydown", this.onKey, true);
    window.addEventListener("blur", this.onBlur);
    document.addEventListener("visibilitychange", this.onHidden);
    if (this.touch) {
      if (o.touch === false) {
        this.finish();
        return;
      }
      window.addEventListener("touchmove", this.onTouchMove, { passive: false });
      // the system's long-press menu (an image callout, a context menu) would cancel the held picture
      window.addEventListener("contextmenu", this.onContextMenu, true);
      this.holdTimer = window.setTimeout(() => {
        if (this.state === "pending") this.lift();
      }, TOUCH_HOLD);
    }
  }

  /** The picture area the ghost sits in (a frame under the pointer), or null while it follows the pointer. */
  get snapped(): Rect | null {
    return this.snap ? { ...this.snap } : null;
  }

  /** The ghost's box on screen right now (tests, the lab). */
  get rect(): Rect {
    return ghostRect(this.last.x, this.last.y, this.grab, this.shape);
  }

  /** The grab point (tests, the lab). */
  get grabPoint(): Grab {
    return { ...this.grab };
  }

  /* -------------------------------------------------------------- pointer */

  private onMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.o.down.pointerId) return;
    const dx = e.clientX - this.start.x;
    const dy = e.clientY - this.start.y;
    if (this.state === "pending") {
      if (Math.hypot(dx, dy) < DRAG_SLOP) return;
      // a finger that moves before the hold scrolls the page: the press is not ours
      if (this.touch) return this.finish();
      const intent = this.o.intent ? this.o.intent(dx, dy) : "drag";
      if (intent === null) return;
      if (intent === "scroll") this.state = "scroll";
      else this.lift();
    }
    if (this.state === "scroll") {
      this.o.onScroll?.(dx, dy);
      return;
    }
    if (this.state !== "drag") return;
    e.preventDefault();
    this.moveTo(e.clientX, e.clientY);
  };

  private onTouchMove = (e: TouchEvent): void => {
    // the lifted picture follows the finger instead of the page scrolling
    if (this.state === "drag" && e.cancelable) e.preventDefault();
  };

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.o.down.pointerId) return;
    // the click that follows this release (same task) belongs to the drag or the scroll, not to the source
    if (this.state === "drag" || this.state === "scroll") swallowClick();
    if (this.state === "drag") {
      this.moveTo(e.clientX, e.clientY);
      this.drop();
    } else this.finish();
  };

  private onPointerCancel = (e: PointerEvent): void => {
    if (e.pointerId === this.o.down.pointerId) this.cancel();
  };

  private onKey = (e: KeyboardEvent): void => {
    if (e.key !== "Escape" || this.state !== "drag") return;
    e.preventDefault();
    e.stopPropagation();
    this.cancel();
  };

  private onBlur = (): void => this.cancel();

  private onHidden = (): void => {
    if (document.visibilityState === "hidden") this.abort();
  };

  private onSelectStart = (e: Event): void => e.preventDefault();

  private onContextMenu = (e: Event): void => {
    if (this.state === "pending" || this.state === "drag") e.preventDefault();
  };

  /* -------------------------------------------------------------- phases */

  /** Lift the picture: from the thumb's box to the lifted size, at the grab point. */
  lift(): void {
    if (this.state !== "pending") return;
    window.clearTimeout(this.holdTimer);
    this.state = "drag";
    const src = this.o.source();
    const picture = this.o.picture;
    this.base = liftedSize(picture.aspect, liftedLong(globalThis.innerWidth ?? 1024));
    const from = src ?? { left: this.start.x - this.base.w / 2, top: this.start.y - this.base.h / 2, width: this.base.w, height: this.base.h };
    this.grab = grabOf(from, this.start.x, this.start.y, this.touch, this.base);
    document.getSelection?.()?.removeAllRanges();
    document.addEventListener("selectstart", this.onSelectStart);
    if (this.touch) navigator.vibrate?.(8);

    const ghost = document.createElement("af-drag-ghost") as AfDragGhost;
    ghost.picture = picture;
    ghost.stack = this.o.stack ?? [];
    ghost.count = this.o.count ?? 1;
    ghost.dataset.phase = "lift";
    if (hasTopLayer(ghost)) ghost.popover = "manual";
    this.o.host.append(ghost);
    if (hasTopLayer(ghost)) ghost.showPopover();
    this.ghost = ghost;
    ghost.style.setProperty("--_w", `${this.base.w}px`);
    ghost.style.setProperty("--_h", `${this.base.h}px`);
    this.pointer = { ...this.start };
    // the first frame covers the thumb exactly, held by the same grab point; then it grows around the pointer
    if (src) {
      this.shape = { w: src.width, h: src.height };
      this.last = landPoint(src, this.grab);
    } else {
      this.shape = this.base;
      this.last = { ...this.start };
    }
    this.paint(true);
    this.o.onStart?.();
    // the grown shape in the next frame, so the transition runs from the thumb's box
    void ghost.updateComplete.then(() => {
      if (this.state !== "drag" || this.ghost !== ghost) return;
      ghost.getBoundingClientRect();
      ghost.dataset.phase = "carry";
      this.shape = this.base;
      this.last = { ...this.start };
      this.moveTo(this.pointer.x, this.pointer.y, true);
    });
  }

  /** Where the pointer really is (moves that came in before the ghost grew). */
  private pointer = { x: 0, y: 0 };

  private moveTo(x: number, y: number, force = false): void {
    const dx = x - this.pointer.x;
    this.pointer = { x, y };
    if (this.ghost?.dataset.phase === "lift" && !force) return;
    const hit = this.o.hit(x, y);
    const changed = hit?.id !== this.target?.id || hit?.accepts !== this.target?.accepts || hit?.reason !== this.target?.reason;
    // the picture area pulls the ghost in from half a lifted picture away
    const snap = snapRect(hit, x, y, Math.max(this.base.w, this.base.h) / 2);
    const snapChanged = !sameRect(snap, this.snap);
    this.target = hit;
    // in a frame the ghost sits in its picture area (the pointer is inside it); elsewhere it hangs at the grab point
    if (snapChanged && !force && this.ghost && !!snap !== !!this.snap) this.glide();
    this.snap = snap;
    this.last = snap ? landPoint(snap, this.grab) : { x, y };
    if (changed || force || snapChanged) {
      this.shape = hit ? (hit.accepts ? hoverShape(snap ?? hit.shape, this.base, this.o.picture.aspect, !!snap) : this.base) : this.base;
      if (this.ghost) {
        this.ghost.dataset.phase = hit ? (hit.accepts ? "over" : "blocked") : "carry";
        this.ghost.reason = hit?.reason ?? "";
      }
    }
    this.lean(snap || force ? 0 : leanOf(dx));
    this.paint(false);
    this.o.onMove?.(x, y, hit);
    this.autoScroll();
  }

  /** Let the place transition for one morph: into a frame's picture area, or out of it back to the pointer. */
  private glide(): void {
    const g = this.ghost;
    if (!g) return;
    g.dataset.glide = "";
    window.clearTimeout(this.glideTimer);
    this.glideTimer = window.setTimeout(() => {
      if (this.ghost === g && this.state === "drag") delete g.dataset.glide;
    }, DUR.slow);
  }

  /** Lean the carried picture into its move; it settles upright once the pointer rests. */
  private lean(value: number): void {
    const g = this.ghost;
    if (!g) return;
    g.style.setProperty("--_lean", String(Math.round(value * 100) / 100));
    window.clearTimeout(this.leanTimer);
    if (value) this.leanTimer = window.setTimeout(() => this.ghost === g && g.style.setProperty("--_lean", "0"), DUR.fast);
  }

  /** Write the transforms for the pointer `last`, the grab point and the shape. */
  private paint(instant: boolean): void {
    const g = this.ghost;
    const root = g?.shadowRoot;
    if (!g || !root?.querySelector(".pos")) {
      void g?.updateComplete.then(() => g === this.ghost && this.paint(instant));
      return;
    }
    const { w: W, h: H } = this.base;
    const { w, h } = this.shape;
    const ox = this.grab.u * W;
    const oy = this.grab.v * H;
    g.style.setProperty("--_ox", `${ox}px`);
    g.style.setProperty("--_oy", `${oy}px`);
    const pos = root!.querySelector<HTMLElement>(".pos");
    const box = root!.querySelector<HTMLElement>(".box");
    const pic = root!.querySelector<HTMLElement>(".pic");
    const count = root!.querySelector<HTMLElement>(".count");
    const why = root!.querySelector<HTMLElement>(".why");
    const seat = root!.querySelector<HTMLElement>(".seat");
    // reduced motion: the same shapes, without a transition (the styles keep only opacity's): it cuts, never moves
    const sx = w / W;
    const sy = h / H;
    const cover = Math.max(sx, sy);
    if (instant) for (const el of [box, pic, count, why]) el?.style.setProperty("transition", "none");
    if (pos) pos.style.transform = `translate(${this.last.x - ox}px, ${this.last.y - oy}px)`;
    if (box) box.style.transform = `scale(${sx}, ${sy})`;
    if (pic) pic.style.transform = `scale(${cover / sx}, ${cover / sy})`;
    // the badge on the shape's top right corner, the reason under it, both in the pos layer's coordinates
    const bw = W * sx;
    const bh = H * sy;
    if (count) count.style.transform = `translate(${ox + (1 - this.grab.u) * bw}px, ${oy - this.grab.v * bh}px)`;
    if (why) why.style.transform = `translate(${ox - this.grab.u * bw}px, ${oy + (1 - this.grab.v) * bh}px)`;
    // the hover lift and the seat ring work around the shape's centre; the ring covers the shape
    const left = ox - this.grab.u * bw;
    const top = oy - this.grab.v * bh;
    const spread = seatSpread({ w: bw, h: bh });
    g.style.setProperty("--_cx", `${left + bw / 2}px`);
    g.style.setProperty("--_cy", `${top + bh / 2}px`);
    g.style.setProperty("--_sw", `${bw}px`);
    g.style.setProperty("--_sh", `${bh}px`);
    g.style.setProperty("--_rsx", String(spread.x));
    g.style.setProperty("--_rsy", String(spread.y));
    g.style.setProperty("--_hover", String(this.snap && this.state === "drag" ? hoverLift({ w: bw, h: bh }) : 1));
    g.toggleAttribute("data-snap", !!this.snap && this.state === "drag");
    if (seat) seat.style.translate = `${left}px ${top}px`;
    if (instant) {
      g.getBoundingClientRect();
      for (const el of [box, pic, count, why]) el?.style.removeProperty("transition");
    }
  }

  /* -------------------------------------------------------------- end */

  /** Ends the landing flight others wait for (drag-landing.ts), also when the session ends early. */
  private landed?: () => void;

  private drop(): void {
    const hit = this.target;
    if (!hit || !hit.accepts) return this.cancel();
    this.state = "ending";
    // counted before the drop handler runs: a panel its send opens waits for the landing
    trackLanding(new Promise<void>((resolve) => (this.landed = resolve)));
    hit.commit?.();
    const landing = this.o.onDrop?.(this.pointer.x, this.pointer.y, hit);
    const rect = landing === undefined ? (hit.land ?? hit.shape ?? null) : landing;
    void this.fly(rect, "land").then(() => this.finish(true));
  }

  /** Fly back to the source and fade (Escape, released outside, pointercancel, blur). */
  cancel(): void {
    if (this.state !== "drag") return this.state === "pending" || this.state === "scroll" ? this.finish() : undefined;
    this.state = "ending";
    this.o.onCancel?.();
    void this.fly(this.o.source(), "back").then(() => this.finish());
  }

  /** End at once, without a flight (hidden tab, a new drag, a view that goes away). */
  abort(): void {
    if (this.state === "drag") this.o.onCancel?.();
    this.finish();
  }

  /**
   * Move the ghost onto `rect` and fade it. Landing: a picture hovering over the frame drops in (`DUR.base`), one
   * still in the air flies in (`DUR.slow`); then the seat ring runs (`DUR.image`) and the picture hands over to
   * the frame. Coming home: it flies back and fades on the last stretch. Reduced motion cuts to the place and keeps
   * the ring as a fade.
   */
  private async fly(rect: Rect | null, phase: "land" | "back"): Promise<void> {
    const g = this.ghost;
    if (!g) return;
    const reduced = prefersReducedMotion();
    window.clearTimeout(this.glideTimer);
    delete g.dataset.glide;
    this.lean(0);
    g.reason = "";
    const hovering = !!this.snap && !!rect && sameRect(this.snap, rect);
    g.dataset.phase = phase;
    const place = rect && rect.width > 0 && rect.height > 0 ? rect : null;
    if (place && (phase === "land" || !reduced)) {
      this.shape = { w: place.width, h: place.height };
      this.last = landPoint(place, this.grab);
      this.paint(false);
      if (phase === "back") {
        // the flight back fades on its last stretch (the delay in the styles)
        g.dataset.gone = "";
        await wait(DUR.slow);
        return;
      }
      if (!reduced) await wait(hovering ? DUR.base : DUR.slow);
      g.dataset.seated = "";
      await wait(DUR.image);
      g.dataset.gone = "";
      await wait(reduced ? DUR.fast : DUR.slow);
    } else {
      g.dataset.gone = "";
      await wait(DUR.fast);
    }
  }

  private autoScroll(): void {
    const els = this.o.scrollers?.().filter((el): el is HTMLElement => !!el) ?? [];
    cancelAnimationFrame(this.scrollFrame);
    if (!els.length || this.state !== "drag") return;
    const moved = scrollTowardPointer(els, this.pointer.x, this.pointer.y);
    if (moved) this.scrollFrame = requestAnimationFrame(() => this.state === "drag" && this.moveTo(this.pointer.x, this.pointer.y));
  }

  private finish(dropped = false): void {
    if (this.state === "done") return;
    const moved = this.state !== "pending";
    this.state = "done";
    live.delete(this);
    this.landed?.();
    this.landed = undefined;
    window.clearTimeout(this.holdTimer);
    window.clearTimeout(this.glideTimer);
    window.clearTimeout(this.leanTimer);
    cancelAnimationFrame(this.scrollFrame);
    window.removeEventListener("contextmenu", this.onContextMenu, true);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
    window.removeEventListener("pointercancel", this.onPointerCancel);
    window.removeEventListener("keydown", this.onKey, true);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("touchmove", this.onTouchMove);
    document.removeEventListener("visibilitychange", this.onHidden);
    document.removeEventListener("selectstart", this.onSelectStart);
    if (this.ghost?.matches?.(":popover-open")) this.ghost.hidePopover();
    this.ghost?.remove();
    this.ghost = undefined;
    this.o.onEnd?.(dropped, moved);
  }
}
