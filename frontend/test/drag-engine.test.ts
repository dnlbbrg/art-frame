// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { DRAG_SLOP, ghostRect, grabOf, hoverLift, hoverShape, landPoint, leanOf, liftedSize, seatSpread, snapRect, TOUCH_HOLD } from "../src/components/af-drag-ghost";
import { landing } from "../src/components/drag-landing";
import { DUR, SCALE } from "../src/styles/motion";
import { SIZE } from "../src/styles/sizes";
import { FRAME, THUMB, host, lifted, pointer, session, transformOf } from "./drag-engine-support";

describe("drag engine geometry", () => {
  it("keeps the picture's aspect at the lifted size", () => {
    expect(liftedSize(3 / 4, 160)).toEqual({ w: 120, h: 160 });
    expect(liftedSize(4 / 3, 160)).toEqual({ w: 160, h: 120 });
  });

  it("holds a mouse at the share of the thumb it pressed, a finger centred above the picture", () => {
    expect(grabOf(THUMB, 130, 520, false, { w: 120, h: 160 })).toEqual({ u: 0.5, v: 0.25 });
    const finger = grabOf(THUMB, 130, 520, true, { w: 120, h: 160 });
    expect(finger.u).toBe(0.5);
    // the lower edge sits SIZE.dragFinger above the touch point
    expect((finger.v - 1) * 160).toBeCloseTo(SIZE.dragFinger);
  });

  it("puts the grab point exactly under the pointer at any shape", () => {
    const grab = { u: 0.3, v: 0.7 };
    for (const shape of [
      { w: 120, h: 160 },
      { w: 200, h: 133 },
      { w: 60, h: 80 },
    ]) {
      const r = ghostRect(400, 300, grab, shape);
      expect(r.left + grab.u * r.width).toBeCloseTo(400);
      expect(r.top + grab.v * r.height).toBeCloseTo(300);
    }
  });

  it("morphs to the frame's picture area at its true size, an album row takes it smaller", () => {
    const base = { w: 120, h: 160 };
    expect(hoverShape(FRAME, base, 3 / 4)).toEqual({ w: 150, h: 100 });
    // a small frame on the wall (a 90 x 120 ghost hid a 56 x 70 frame): the ghost fits inside it
    expect(hoverShape({ left: 0, top: 0, width: 44, height: 58 }, base, 1)).toEqual({ w: 44, h: 58 });
    // no picture area (an album row): the picture steps back, its own aspect
    expect(hoverShape(null, base, 3 / 4)).toEqual(liftedSize(3 / 4, 160 * SCALE.pop));
  });

  it("sits in the picture area of a target that takes it once the pointer is near, never of one that refuses or has none", () => {
    expect(snapRect({ id: "f", accepts: true, shape: FRAME }, 650, 150, 80)).toEqual(FRAME);
    // a wide target (a row in the house view): far from its frame the ghost stays at the pointer
    expect(snapRect({ id: "f", accepts: true, shape: FRAME }, 650, 150 + 100 + 81, 80)).toBeNull();
    expect(snapRect({ id: "f", accepts: true, shape: FRAME }, FRAME.left - 79, 150, 80)).toEqual(FRAME);
    expect(snapRect({ id: "f", accepts: false, shape: FRAME }, 650, 150, 80)).toBeNull();
    expect(snapRect({ id: "a", accepts: true }, 650, 150, 80)).toBeNull();
    expect(snapRect({ id: "f", accepts: true, shape: { left: 0, top: 0, width: 0, height: 10 } }, 0, 0, 80)).toBeNull();
    expect(snapRect(null, 0, 0, 80)).toBeNull();
  });

  it("on its way to a frame the ghost takes the frame's aspect at the lifted size", () => {
    expect(hoverShape(FRAME, { w: 120, h: 160 }, 3 / 4, false)).toEqual({ w: 160, h: 160 / 1.5 });
  });

  it("leans into a sideways move, at most the full tilt", () => {
    expect(leanOf(0)).toBe(0);
    expect(leanOf(12)).toBeCloseTo(0.5);
    expect(leanOf(-12)).toBeCloseTo(-0.5);
    expect(leanOf(400)).toBe(1);
    expect(leanOf(-400)).toBe(-1);
  });

  it("hovers over a frame by the hover space on every side of its long side, and the seat ring spreads by its own", () => {
    // the wall's smallest frame: a 42 x 56 picture area stands 8 px out at both ends of its long side
    expect(hoverLift({ w: 42, h: 56 })).toBeCloseTo((56 + 2 * SIZE.dragHoverOut) / 56);
    expect(hoverLift({ w: 300, h: 200 })).toBeCloseTo((300 + 2 * SIZE.dragHoverOut) / 300);
    expect(hoverLift({ w: 0, h: 0 })).toBe(1);
    const ring = seatSpread({ w: 42, h: 56 });
    expect(ring.x * 42 - 42).toBeCloseTo(2 * SIZE.dragSeatOut);
    expect(ring.y * 56 - 56).toBeCloseTo(2 * SIZE.dragSeatOut);
  });

  it("lands the ghost on a rect held by its grab point", () => {
    const p = landPoint(FRAME, { u: 0.5, v: 0.25 });
    expect(ghostRect(p.x, p.y, { u: 0.5, v: 0.25 }, { w: FRAME.width, h: FRAME.height })).toEqual(FRAME);
  });
});

describe("drag session", () => {
  it("waits for the slop, then lifts a ghost into the host", () => {
    const { s } = session();
    window.dispatchEvent(pointer("pointermove", 131, 518));
    expect(s.state).toBe("pending");
    expect(host.querySelector("af-drag-ghost")).toBeNull();
    window.dispatchEvent(pointer("pointermove", 130, 520 - DRAG_SLOP - 1));
    expect(s.state).toBe("drag");
    expect(host.querySelector("af-drag-ghost")).toBe(s.ghost);
    s.abort();
  });

  it("starts on the thumb's own box, then grows around the pointer at the grab point", async () => {
    const { s } = session();
    window.dispatchEvent(pointer("pointermove", 130, 470));
    // first frame: the ghost covers the thumb
    expect(s.rect).toEqual(THUMB);
    const ghost = await lifted(s, 130, 470);
    window.dispatchEvent(pointer("pointermove", 300, 300));
    const r = s.rect;
    expect(r.width).toBe(liftedSize(3 / 4, SIZE.dragGhost).w);
    expect(r.height).toBe(SIZE.dragGhost);
    // the grab point (half across, a quarter down) stays under the pointer: never far away
    expect(Math.abs(r.left + 0.5 * r.width - 300)).toBeLessThan(0.5);
    expect(Math.abs(r.top + 0.25 * r.height - 300)).toBeLessThan(0.5);
    // the drawn transforms say the same: pos puts the unscaled box's grab point on the pointer, box scales 1:1
    expect(transformOf(ghost, ".pos")).toBe(`translate(${300 - 0.5 * r.width}px, ${300 - 0.25 * r.height}px)`);
    expect(transformOf(ghost, ".box")).toBe("scale(1, 1)");
    s.abort();
  });

  it("glides into the frame's picture area while over it and back under the pointer when it leaves", async () => {
    const { s } = session();
    const ghost = await lifted(s);
    window.dispatchEvent(pointer("pointermove", 650, 150));
    expect(s.target?.id).toBe("frame-1");
    expect(ghost.dataset.phase).toBe("over");
    // it covers the picture area exactly: the frame's bezel and mat around it, its drop ring outside
    expect(s.rect).toEqual(FRAME);
    expect(s.snapped).toEqual(FRAME);
    expect(ghost.hasAttribute("data-glide"), "the place glides in with the shape").toBe(true);
    // it hovers there a little larger around the area's centre, still lifted (its shadow stays)
    expect(ghost.hasAttribute("data-snap")).toBe(true);
    expect(Number(ghost.style.getPropertyValue("--_hover"))).toBeCloseTo(hoverLift({ w: 150, h: 100 }));
    // the lift's origin is the picture area's centre on screen (the pos layer's own offset added back)
    const posX = Number(/translate\(([-\d.]+)px, ([-\d.]+)px/.exec(transformOf(ghost, ".pos"))![1]);
    const posY = Number(/translate\(([-\d.]+)px, ([-\d.]+)px/.exec(transformOf(ghost, ".pos"))![2]);
    expect(parseFloat(ghost.style.getPropertyValue("--_cx")) + posX).toBeCloseTo(FRAME.left + FRAME.width / 2);
    expect(parseFloat(ghost.style.getPropertyValue("--_cy")) + posY).toBeCloseTo(FRAME.top + FRAME.height / 2);
    // the pointer is inside the ghost, and a move within the frame leaves the picture where it hangs
    window.dispatchEvent(pointer("pointermove", 700, 180));
    expect(s.rect).toEqual(FRAME);
    // box scales non-uniformly, the picture counter-scales: it keeps its aspect (a cover crop)
    const base = liftedSize(3 / 4, SIZE.dragGhost);
    const sx = 150 / base.w;
    const sy = 100 / base.h;
    expect(transformOf(ghost, ".box")).toBe(`scale(${sx}, ${sy})`);
    const cover = Math.max(sx, sy);
    expect(transformOf(ghost, ".pic")).toBe(`scale(${cover / sx}, ${cover / sy})`);
    window.dispatchEvent(pointer("pointermove", 300, 300));
    expect(ghost.dataset.phase).toBe("carry");
    expect(s.snapped).toBeNull();
    expect(ghost.hasAttribute("data-snap")).toBe(false);
    expect(ghost.style.getPropertyValue("--_hover")).toBe("1");
    expect(s.rect.height).toBe(SIZE.dragGhost);
    // back at the grab point under the pointer
    expect(s.rect.left + 0.5 * s.rect.width).toBeCloseTo(300);
    expect(s.rect.top + 0.25 * s.rect.height).toBeCloseTo(300);
    s.abort();
  });

  it("a refusing target keeps the ghost at the pointer with its reason", async () => {
    const { s } = session({ hit: () => ({ id: "f", accepts: false, shape: FRAME, reason: "Keine Verbindung" }) });
    await lifted(s);
    window.dispatchEvent(pointer("pointermove", 650, 150));
    expect(s.snapped).toBeNull();
    expect(s.rect.left + 0.5 * s.rect.width).toBeCloseTo(650);
    expect(s.rect.top + 0.25 * s.rect.height).toBeCloseTo(150);
    s.abort();
  });

  it("leans while carried, settles upright when the pointer rests and hangs straight in a frame", async () => {
    vi.useFakeTimers();
    const { s } = session();
    window.dispatchEvent(pointer("pointermove", 130, 470));
    await vi.advanceTimersByTimeAsync(0);
    const ghost = s.ghost!;
    window.dispatchEvent(pointer("pointermove", 142, 470));
    expect(Number(ghost.style.getPropertyValue("--_lean"))).toBeCloseTo(0.5);
    await vi.advanceTimersByTimeAsync(DUR.fast + 1);
    expect(ghost.style.getPropertyValue("--_lean")).toBe("0");
    window.dispatchEvent(pointer("pointermove", 400, 470));
    expect(Number(ghost.style.getPropertyValue("--_lean"))).toBe(1);
    window.dispatchEvent(pointer("pointermove", 650, 150));
    expect(ghost.style.getPropertyValue("--_lean")).toBe("0");
    s.abort();
  });

  it("a finger's hold is not ended by the system's long-press menu", async () => {
    vi.useFakeTimers();
    const touch = { clientX: 130, clientY: 520, pointerId: 1, pointerType: "touch" };
    const s = session({ down: touch }).s;
    const menu = (): boolean => window.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    expect(menu(), "pending: the menu is held back").toBe(false);
    await vi.advanceTimersByTimeAsync(TOUCH_HOLD + 1);
    expect(s.state).toBe("drag");
    expect(menu(), "lifted: the menu is held back").toBe(false);
    s.abort();
    expect(menu(), "after the drag the menu is the page's again").toBe(true);
  });

  it("asks the targets at the pointer and drops on the one under it, once", async () => {
    vi.useFakeTimers();
    const { s, calls } = session();
    window.dispatchEvent(pointer("pointermove", 130, 470));
    await vi.advanceTimersByTimeAsync(0);
    window.dispatchEvent(pointer("pointermove", 650, 150));
    expect(calls.hit.at(-1)).toEqual([650, 150]);
    window.dispatchEvent(pointer("pointerup", 652, 152));
    expect(calls.drop).toHaveLength(1);
    expect(calls.drop[0]!.id).toBe("frame-1");
    expect(calls.commit).toBe(1);
    expect(calls.cancel).toBe(0);
    // the flight ends exactly on the frame's picture area
    expect(s.rect).toEqual(FRAME);
    const ghost = s.ghost!;
    expect(ghost.dataset.phase).toBe("land");
    // the hovering picture drops in: its lift goes to 1, its shadow goes (the land phase), no ring yet
    expect(ghost.style.getPropertyValue("--_hover")).toBe("1");
    expect(ghost.hasAttribute("data-snap")).toBe(false);
    expect(ghost.hasAttribute("data-seated")).toBe(false);
    expect(landing(), "a panel that would cover the frame waits").toBe(true);
    await vi.advanceTimersByTimeAsync(DUR.base + 1);
    // in: the ring spreads from the picture area, the picture still shows
    expect(ghost.hasAttribute("data-seated")).toBe(true);
    expect(ghost.hasAttribute("data-gone")).toBe(false);
    await vi.advanceTimersByTimeAsync(DUR.image);
    expect(ghost.hasAttribute("data-gone")).toBe(true);
    await vi.advanceTimersByTimeAsync(DUR.slow + 1);
    expect(host.querySelector("af-drag-ghost")).toBeNull();
    expect(calls.end).toEqual([true]);
    expect(landing()).toBe(false);
  });
});
