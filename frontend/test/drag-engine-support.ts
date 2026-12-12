import { afterEach, beforeEach, expect, vi } from "vitest";
import { AfDragGhost, beginDrag, type DragOptions, type DropHit, type Rect } from "../src/components/af-drag-ghost";

/** The thumb that is pressed: 60 x 80 at (100, 500). */
export const THUMB: Rect = { left: 100, top: 500, width: 60, height: 80 };
/** A frame's picture area on the wall: landscape 150 x 100. */
export const FRAME: Rect = { left: 600, top: 100, width: 150, height: 100 };

export const pointer = (type: string, x: number, y: number, extra: Partial<PointerEventInit> = {}): PointerEvent =>
  new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType: "mouse", bubbles: true, cancelable: true, ...extra });

export let host: HTMLElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
});
afterEach(() => {
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A session pressed on the thumb at (130, 520): a quarter down the thumb, in the middle across. */
export function session(extra: Partial<DragOptions> = {}) {
  const calls = { hit: [] as [number, number][], drop: [] as DropHit[], cancel: 0, end: [] as boolean[], commit: 0 };
  const s = beginDrag({
    host,
    down: { clientX: 130, clientY: 520, pointerId: 1, pointerType: "mouse" },
    picture: { src: "/t.webp", avgColor: "#808080", aspect: 3 / 4 },
    source: () => THUMB,
    hit: (x, y) => {
      calls.hit.push([x, y]);
      return x >= FRAME.left && x <= FRAME.left + FRAME.width && y >= FRAME.top && y <= FRAME.top + FRAME.height ? { id: "frame-1", accepts: true, shape: FRAME, commit: () => calls.commit++ } : null;
    },
    onDrop: (_x, _y, hit) => {
      calls.drop.push(hit);
    },
    onCancel: () => calls.cancel++,
    onEnd: (dropped) => calls.end.push(dropped),
    ...extra,
  });
  return { s, calls };
}

export async function lifted(s: ReturnType<typeof session>["s"], x = 130, y = 470): Promise<AfDragGhost> {
  window.dispatchEvent(pointer("pointermove", x, y));
  const ghost = s.ghost!;
  expect(ghost, "the press became a drag").toBeTruthy();
  await ghost.updateComplete;
  await Promise.resolve();
  return ghost;
}

export const transformOf = (ghost: AfDragGhost, sel: string): string => ghost.shadowRoot!.querySelector<HTMLElement>(sel)!.style.transform;
