// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { flip } from "../src/styles/motion";

/**
 * A finished animation that still fills (fill "both" or "forwards") keeps its element a stacking
 * context forever. On the frame detail that trapped the ⋯ menu popover under later blocks, so the
 * lower menu items swallowed clicks. Entrance animations must therefore fill "backwards" only.
 */
function spied(count: number): { els: HTMLElement[]; calls: KeyframeAnimationOptions[] } {
  const calls: KeyframeAnimationOptions[] = [];
  const els = Array.from({ length: count }, () => {
    const el = document.createElement("div");
    el.animate = vi.fn((_frames: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) => {
      calls.push(options as KeyframeAnimationOptions);
      return { finished: Promise.resolve() } as unknown as Animation;
    });
    document.body.append(el);
    return el;
  });
  return { els, calls };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("entrance animations leave nothing behind", () => {
  it("flip fills backwards only", async () => {
    const { els, calls } = spied(2);
    let shifted = false;
    for (const el of els) el.getBoundingClientRect = () => ({ left: shifted ? 40 : 0, top: 0, width: 10, height: 10, right: 10, bottom: 10, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    await flip(els, () => {
      shifted = true;
    });
    expect(calls).toHaveLength(2);
    for (const options of calls) expect(options.fill).toBe("backwards");
  });
});
