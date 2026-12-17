import { describe, expect, it } from "vitest";
import { buildFixture } from "../src/data/fixtures";
import { COVERAGE_COMBOS } from "../src/data/fixtures/frames-coverage";
import {
  colorsFor,
  frameGeometry,
  frameLook,
  geometryOf,
  homeLongest,
  MIN_SLOT_SHARE,
  scaleRaised,
  SIZE_CLASSES,
  slotScale,
  TRUE_SCALE_FROM,
  type FrameGen,
  type FrameLook,
} from "../src/data/frame-specs";
import { frameUnits, SLOT_UNITS } from "../src/views/frames/logic";

const NOW = Date.UTC(2026, 11, 10, 12);

describe("frames coverage fixture", () => {
  it("covers every pair of generation, size, colour and mounting", () => {
    const factors = (c: (typeof COVERAGE_COMBOS)[number]): string[] => [`g${c.gen}`, `s${c.size}`, `c${c.other}`, `m${c.mounting}`];
    const seen = new Set(
      COVERAGE_COMBOS.flatMap((c) =>
        factors(c).flatMap((a, i) =>
          factors(c)
            .slice(i + 1)
            .map((b) => `${a}|${b}`),
        ),
      ),
    );
    const levels = [
      ["g1", "g2"],
      ["s0", "s1", "s2"],
      ["cfalse", "ctrue"],
      ["m0", "m90", "m180", "m270"],
    ];
    const missing = levels.flatMap((x, i) => levels.slice(i + 1).flatMap((y) => x.flatMap((a) => y.map((b) => `${a}|${b}`)))).filter((p) => !seen.has(p));
    expect(missing).toEqual([]);
  });

  it("builds frames whose look is the combination, at its true geometry", () => {
    const frames = buildFixture("framescoverage", NOW).bootstrap.frames;
    expect(frames).toHaveLength(COVERAGE_COMBOS.length);
    frames.forEach((f, i) => {
      const c = COVERAGE_COMBOS[i]!;
      const look = frameLook(f.info);
      expect([look.gen, look.size, look.color === "other", look.orientation]).toEqual([c.gen, SIZE_CLASSES[c.gen][c.size], c.other, c.mounting % 180 === 0 ? "portrait" : "landscape"]);
      const g = geometryOf(look);
      expect(look.orientation === "portrait" ? g.h > g.w : g.w > g.h).toBe(true);
      expect(g.windowW).toBeLessThanOrEqual(g.w);
      expect(g.windowH).toBeLessThanOrEqual(g.h);
    });
  });

  it("is admin for framescoverage and not for framescoveragenonadmin", () => {
    expect(buildFixture("framescoverage", NOW).bootstrap.is_admin).toBe(true);
    expect(buildFixture("framescoveragenonadmin", NOW).bootstrap.is_admin).toBe(false);
  });
});

describe("the line under the frame's name", () => {
  it("is only model and size; the outer size and the scale note live in Größe und Rahmen", async () => {
    const { physicalSummary, outerSize } = await import("../src/views/frames/frame-physical");
    const { setLanguage } = await import("../src/i18n");
    setLanguage("de", "24");
    const [factory, , other] = buildFixture("framescoverage", NOW).bootstrap.frames;
    const { sizeLabel } = await import("../src/views/frames/frame-physical");
    expect(physicalSummary(other!.info)).toBe(`AI Art Frame, ${sizeLabel("31.5")}`);
    expect(physicalSummary(factory!.info)).toBe(`AI Art Frame, ${sizeLabel("7.3")}`);
    expect(physicalSummary(factory!.info)).not.toContain("cm");
    // a swapped frame's own outer size is unknown: none is claimed
    expect(outerSize(other!.info)).toBeNull();
    expect(outerSize(factory!.info)).toBe("Außenmaß 20\u00a0×\u00a025\u00a0cm");
  });
});

describe("the readable minimum keeps the order of the real sizes (O1)", () => {
  const long = (look: FrameLook): number => Math.max(geometryOf(look).w, geometryOf(look).h);
  // every generation, size, colour and orientation
  const looks: FrameLook[] = ([1, 2] as FrameGen[]).flatMap((gen) =>
    SIZE_CLASSES[gen].flatMap((size) => colorsFor(gen).flatMap((color) => (["portrait", "landscape"] as const).map((orientation) => ({ gen, size, color, orientation, sizeAssumed: false })))),
  );
  const longest = Math.max(...looks.map(long));

  it("a frame that is really smaller is never drawn larger, in a mini, a list slot or on the stage", () => {
    for (const slot of [36, SLOT_UNITS, 330]) {
      const drawn = (look: FrameLook): number => long(look) * slotScale(look, slot, longest);
      for (const a of looks)
        for (const b of looks) {
          if (long(a) < long(b)) expect(drawn(a)).toBeLessThan(drawn(b));
          if (long(a) === long(b)) expect(drawn(a)).toBeCloseTo(drawn(b), 9);
        }
    }
  });

  it("the framescoverage list keeps a Gen 1 7.3 in smaller than every 31.5 in", () => {
    const frames = buildFixture("framescoverage", NOW).bootstrap.frames;
    const unitLong = (f: (typeof frames)[number]): number => {
      const g = geometryOf(frameLook(f.info));
      return (frameUnits(f, frames) * Math.max(g.w, g.h)) / g.w;
    };
    const small = frames.find((f) => f.info.generation === 1 && f.info.size_class === "7.3" && f.info.frame_color !== "other")!;
    for (const big of frames.filter((f) => f.info.size_class === "31.5")) expect(unitLong(small)).toBeLessThan(unitLong(big));
  });

  it("frames from TRUE_SCALE_FROM of the longest keep the one scale, smaller ones stay over MIN_SLOT_SHARE", () => {
    const slot = 100;
    for (const look of looks) {
      const share = long(look) / longest;
      const drawn = long(look) * slotScale(look, slot, longest);
      if (share >= TRUE_SCALE_FROM) expect(drawn).toBeCloseTo(slot * share, 9);
      else expect(drawn).toBeGreaterThan(Math.max(slot * share, slot * MIN_SLOT_SHARE));
      expect(scaleRaised(look, longest)).toBe(share < TRUE_SCALE_FROM);
    }
    // a home of 13.3 in frames only is drawn at true scale: 410 : 335
    const home = [frameGeometry(1, "13.3", "landscape"), frameGeometry(2, "13.3", "landscape")];
    expect(home[1]!.w / home[0]!.w).toBeGreaterThanOrEqual(TRUE_SCALE_FROM);
    expect(homeLongest(buildFixture("framescoverage", NOW).bootstrap.frames)).toBe(longest);
  });
});
