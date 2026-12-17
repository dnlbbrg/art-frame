// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import type { AfSheet } from "../src/components/af-sheet";
import "../src/components/af-sheet";

const made: Element[] = [];
afterEach(() => {
  for (const el of made.splice(0)) el.remove();
});

/** Stand-in for the browser's animations: a finished animation keeps its last frame until it is cancelled. */
function fakeAnimations(): { held: (el: Element) => number; finish: () => void; restore: () => void } {
  const pending: (() => void)[] = [];
  const all = new WeakMap<Element, { cancelled: boolean; endsHidden: boolean }[]>();
  const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
  const before = { animate: proto.animate, getAnimations: proto.getAnimations };
  proto.animate = function (this: Element, frames: Keyframe[]) {
    const entry = {
      ready: Promise.resolve(),
      cancelled: false,
      endsHidden: frames[frames.length - 1]?.opacity === 0,
      cancel() {
        entry.cancelled = true;
      },
    };
    all.set(this, [...(all.get(this) ?? []), entry]);
    return Object.assign(entry, { finished: new Promise<void>((r) => pending.push(r)) });
  };
  proto.getAnimations = function (this: Element) {
    return (all.get(this) ?? []).filter((a) => !a.cancelled);
  };
  return {
    finish: () => pending.splice(0).forEach((r) => r()),
    held: (el) => (all.get(el) ?? []).filter((a) => !a.cancelled && a.endsHidden).length,
    restore: () => Object.assign(proto, before),
  };
}

const tick = (): Promise<void> => new Promise((ok) => setTimeout(ok, 0));

describe("sheet reopened while it is still leaving", () => {
  it("is not held hidden by the exit animation that was still running", async () => {
    const fake = fakeAnimations();
    try {
      const s = document.createElement("af-sheet") as AfSheet;
      s.heading = "Regel";
      s.variant = "dialog";
      document.body.append(s);
      made.push(s);
      s.open = true;
      await s.updateComplete;
      await tick();
      const panel = s.shadowRoot!.querySelector(".panel") as HTMLElement;
      const scrim = s.shadowRoot!.querySelector(".scrim") as HTMLElement;
      expect(panel, "the panel is rendered").toBeTruthy();
      s.open = false; // starts the exit
      await s.updateComplete;
      expect(fake.held(panel), "the exit is running on the panel").toBe(1);
      s.open = true; // back before the exit ended
      await s.updateComplete;
      await tick();
      fake.finish();
      await tick();
      await s.updateComplete;
      expect(s.shadowRoot!.querySelector(".panel")).toBe(panel);
      expect(fake.held(panel), "no earlier exit animation keeps the panel at opacity 0").toBe(0);
      if (scrim) expect(fake.held(scrim), "nor the scrim").toBe(0);
    } finally {
      fake.restore();
    }
  });
});
