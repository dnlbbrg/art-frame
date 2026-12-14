import { describe, expect, it } from "vitest";
import { revealScroll } from "../../src/editor/stage-mat";

/* the 320 px tool row of Zuschnitt: tiles start at 16, 96, … 80 wide, snap padding 56, row 320 of 618 */
const starts = [16, 96, 176, 200, 280, 360, 439, 519];
const snaps = starts.map((s) => s - 56);

describe("revealScroll", () => {
  it("moves to a snap point that keeps the open tile 56 px clear of the right edge", () => {
    const to = revealScroll({ left: 360, right: 440 }, 51, 320, 298, snaps, 56)!;
    expect(snaps.map((p) => Math.max(0, p))).toContain(to);
    expect(to + 320 - 440).toBeGreaterThanOrEqual(56);
  });

  it("never lands on the nearer snap point that leaves the tile under the fade", () => {
    /* a plain target (440 + 56 - 320 = 176) was snapped back to 144 and left Zoom 24 px from the edge */
    expect(revealScroll({ left: 360, right: 440 }, 51, 320, 298, snaps, 56)).toBe(224);
  });

  it("moves left to a snap point that keeps the clear on the left edge", () => {
    const to = revealScroll({ left: 96, right: 176 }, 224, 320, 298, snaps, 56)!;
    expect(96 - to).toBeGreaterThanOrEqual(56);
    expect(to).toBe(40);
  });

  it("goes to the row's end or start when no snap point keeps the clear", () => {
    expect(revealScroll({ left: 519, right: 603 }, 51, 320, 298, snaps, 56)).toBe(298);
    expect(revealScroll({ left: 16, right: 96 }, 120, 320, 298, snaps, 56)).toBe(0);
  });

  it("leaves the row where it is when the tile already has its clear", () => {
    expect(revealScroll({ left: 200, right: 280 }, 51, 320, 298, snaps, 56)).toBeNull();
  });
});
