// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { AfDragGhost, TOUCH_HOLD, type Rect } from "../src/components/af-drag-ghost";
import { landing } from "../src/components/drag-landing";
import { DUR } from "../src/styles/motion";
import { SIZE } from "../src/styles/sizes";
import { FRAME, THUMB, host, lifted, pointer, session, transformOf } from "./drag-engine-support";

describe("drag session: refusals, endings and touch", () => {
  it("a target that cannot take it says why, and a drop on it flies back", async () => {
    vi.useFakeTimers();
    const { s, calls } = session({ hit: () => ({ id: "f", accepts: false, reason: "Keine Verbindung" }) });
    window.dispatchEvent(pointer("pointermove", 130, 470));
    await vi.advanceTimersByTimeAsync(0);
    window.dispatchEvent(pointer("pointermove", 650, 150));
    expect(s.ghost!.dataset.phase).toBe("blocked");
    expect(s.ghost!.reason).toBe("Keine Verbindung");
    window.dispatchEvent(pointer("pointerup", 650, 150));
    expect(calls.drop).toHaveLength(0);
    expect(calls.cancel).toBe(1);
    expect(s.rect).toEqual(THUMB);
    await vi.advanceTimersByTimeAsync(DUR.slow + 1);
    expect(calls.end).toEqual([false]);
  });

  it("Escape flies the picture back to its thumb and fades it", async () => {
    vi.useFakeTimers();
    const { s, calls } = session();
    window.dispatchEvent(pointer("pointermove", 130, 470));
    await vi.advanceTimersByTimeAsync(0);
    window.dispatchEvent(pointer("pointermove", 650, 150));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(calls.cancel).toBe(1);
    expect(s.ghost!.dataset.phase).toBe("back");
    expect(s.ghost!.hasAttribute("data-gone")).toBe(true);
    expect(s.rect).toEqual(THUMB);
    // the way home stays visible: the fade waits for the last stretch of the flight
    const sheet = (AfDragGhost.styles as unknown as { cssText: string }[]).map((c) => c.cssText).join("\n");
    expect(sheet).toMatch(/:host\(\[data-phase="back"\]\[data-gone\]\)\s*\{\s*transition-delay:\s*calc\(var\(--af-dur-slow\) - var\(--af-dur-fast\)\)/);
    // a release after the Escape drops nothing
    window.dispatchEvent(pointer("pointerup", 650, 150));
    expect(calls.drop).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(DUR.slow + 1);
    expect(host.querySelector("af-drag-ghost")).toBeNull();
  });

  it("released outside every target flies back", async () => {
    vi.useFakeTimers();
    const { s, calls } = session();
    window.dispatchEvent(pointer("pointermove", 130, 470));
    await vi.advanceTimersByTimeAsync(0);
    window.dispatchEvent(pointer("pointerup", 300, 300));
    expect(calls.drop).toHaveLength(0);
    expect(calls.cancel).toBe(1);
    expect(s.rect).toEqual(THUMB);
  });

  it("pointercancel, blur and a hidden tab never leave a ghost behind", async () => {
    vi.useFakeTimers();
    for (const end of [
      () => window.dispatchEvent(pointer("pointercancel", 300, 300)),
      () => window.dispatchEvent(new Event("blur")),
      () => {
        Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
        Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
      },
    ]) {
      const { s, calls } = session();
      window.dispatchEvent(pointer("pointermove", 130, 470));
      await vi.advanceTimersByTimeAsync(0);
      end();
      await vi.advanceTimersByTimeAsync(DUR.slow + DUR.fast + 1);
      expect(host.querySelector("af-drag-ghost")).toBeNull();
      expect(s.state).toBe("done");
      // nothing listens any more: a late move asks no target
      const asked = calls.hit.length;
      window.dispatchEvent(pointer("pointermove", 650, 150));
      expect(calls.hit.length).toBe(asked);
    }
  });

  it("a second press ends a stuck session at once", async () => {
    const first = session().s;
    await lifted(first);
    const second = session().s;
    expect(first.state).toBe("done");
    expect(host.querySelectorAll("af-drag-ghost")).toHaveLength(0);
    second.abort();
  });

  it("a finger lifts only after holding, a swipe before that is the page's scroll", async () => {
    vi.useFakeTimers();
    const touch = { clientX: 130, clientY: 520, pointerId: 1, pointerType: "touch" };
    const swipe = session({ down: touch }).s;
    window.dispatchEvent(pointer("pointermove", 160, 520, { pointerType: "touch" }));
    expect(swipe.state).toBe("done");
    expect(host.querySelector("af-drag-ghost")).toBeNull();

    const hold = session({ down: touch }).s;
    await vi.advanceTimersByTimeAsync(TOUCH_HOLD + 1);
    expect(hold.state).toBe("drag");
    window.dispatchEvent(pointer("pointermove", 300, 300, { pointerType: "touch" }));
    const r = hold.rect;
    // centred on the finger, the lower edge above it
    expect(r.left + r.width / 2).toBeCloseTo(300);
    expect(300 - (r.top + r.height)).toBeCloseTo(SIZE.dragFinger);
    hold.abort();
  });

  it("a sideways pull can be a scroll instead of a drag", () => {
    const scrolled: number[] = [];
    const { s } = session({ intent: (dx, dy) => (dy < 0 && Math.abs(dy) > Math.abs(dx) ? "drag" : "scroll"), onScroll: (dx) => scrolled.push(dx) });
    window.dispatchEvent(pointer("pointermove", 150, 520));
    expect(s.state).toBe("scroll");
    expect(scrolled).toEqual([20]);
    expect(host.querySelector("af-drag-ghost")).toBeNull();
    window.dispatchEvent(pointer("pointerup", 150, 520));
    expect(s.state).toBe("done");
  });

  it("a picture dropped while still in the air flies in before the ring, and an aborted landing frees the waiting panel", async () => {
    vi.useFakeTimers();
    // a wide target: the pointer is on it but far from its picture area, so the ghost is in the air at the drop
    const area: Rect = { left: 900, top: 100, width: 60, height: 80 };
    const { s } = session({ hit: () => ({ id: "row", accepts: true, shape: area }) });
    window.dispatchEvent(pointer("pointermove", 130, 470));
    await vi.advanceTimersByTimeAsync(0);
    window.dispatchEvent(pointer("pointermove", 400, 470));
    expect(s.snapped).toBeNull();
    window.dispatchEvent(pointer("pointerup", 400, 470));
    const ghost = s.ghost!;
    await vi.advanceTimersByTimeAsync(DUR.base + 1);
    expect(ghost.hasAttribute("data-seated"), "still flying").toBe(false);
    await vi.advanceTimersByTimeAsync(DUR.slow - DUR.base);
    expect(ghost.hasAttribute("data-seated")).toBe(true);
    expect(landing()).toBe(true);
    s.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(landing()).toBe(false);
  });

  it("reduced motion keeps the feedback without movement: every shape cuts in, the drop fades in place", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
    vi.useFakeTimers();
    const { s } = session();
    window.dispatchEvent(pointer("pointermove", 130, 470));
    await vi.advanceTimersByTimeAsync(0);
    window.dispatchEvent(pointer("pointermove", 650, 150));
    const ghost = s.ghost!;
    expect(ghost.dataset.phase).toBe("over");
    // the picture is in the frame at once: the shape is there, only no transition carries it
    expect(s.rect).toEqual(FRAME);
    const sheet = (AfDragGhost.styles as unknown as { cssText: string }[]).map((c) => c.cssText).join("\n");
    const reducedBlock = sheet.slice(sheet.indexOf("prefers-reduced-motion"));
    for (const sel of [".pos", ".box", ".pic", ":host([data-glide]) .pos", ':host([data-phase="land"]) .pos']) expect(reducedBlock).toContain(sel);
    expect(reducedBlock).toMatch(/transition-property:\s*opacity/);
    expect(reducedBlock).toMatch(/\.tilt\s*\{\s*rotate:\s*none/);
    // no hover lift and a ring that only fades
    expect(reducedBlock).toMatch(/\.hover\s*\{\s*scale:\s*none/);
    expect(reducedBlock).toMatch(/animation-name:\s*af-drag-seat-still/);
    const before = transformOf(ghost, ".pos");
    window.dispatchEvent(pointer("pointerup", 650, 150));
    expect(transformOf(ghost, ".pos")).toBe(before);
    // the landing still says so: the ring at once, then the picture fades where it is
    expect(ghost.hasAttribute("data-seated")).toBe(true);
    await vi.advanceTimersByTimeAsync(DUR.image);
    expect(ghost.hasAttribute("data-gone")).toBe(true);
    await vi.advanceTimersByTimeAsync(DUR.fast + 1);
    expect(host.querySelector("af-drag-ghost")).toBeNull();
  });

  it("carries a count and the pictures behind for a selection", async () => {
    const { s } = session({
      count: 3,
      stack: [
        { src: "/b.webp", aspect: 1 },
        { src: "/c.webp", aspect: 1 },
      ],
    });
    const ghost = await lifted(s);
    await ghost.updateComplete;
    expect(ghost.shadowRoot!.querySelector(".count")!.textContent).toBe("3");
    expect(ghost.shadowRoot!.querySelectorAll(".card")).toHaveLength(2);
    s.abort();
  });

  it("a plain click is no drag and is not swallowed; the click after a drag is", async () => {
    vi.useFakeTimers();
    const dragged = session().s;
    window.dispatchEvent(pointer("pointermove", 130, 470));
    await vi.advanceTimersByTimeAsync(0);
    window.dispatchEvent(pointer("pointerup", 300, 300));
    let swallowed = 0;
    const count = () => swallowed++;
    host.addEventListener("click", count);
    host.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(swallowed, "the click that ends a drag is no click").toBe(0);
    host.removeEventListener("click", count);
    await vi.advanceTimersByTimeAsync(DUR.slow + 1);
    expect(dragged.state).toBe("done");
    vi.useRealTimers();
    const { s, calls } = session();
    window.dispatchEvent(pointer("pointerup", 130, 520));
    expect(s.state).toBe("done");
    expect(calls.end).toEqual([false]);
    let clicked = 0;
    const onClick = () => clicked++;
    host.addEventListener("click", onClick);
    host.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(clicked).toBe(1);
  });
});
