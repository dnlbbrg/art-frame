import { describe, expect, it } from "vitest";
import { buildLut, defaultRecipe, effectiveTone, fromV2, migrateV1, toneRgba, toV2, type Recipe } from "../../src/editor/recipe";
import { setCrop } from "../../src/editor/geometry";

const lutAt = (lut: Uint8Array, ch: number, i: number): number => lut[ch * 256 + i]!;

describe("editor recipe: wire form", () => {
  it("round trips geometry, tone, helper, mat and crops", () => {
    const rec: Recipe = defaultRecipe();
    rec.q = 1;
    rec.fh = true;
    rec.angle = -2.4;
    rec.pv = 12;
    rec.tone.exposure = 12;
    rec.tone.highlights = -24;
    rec.helper = "punch";
    rec.amount = 70;
    rec.levels = { black: 0.0118, white: 0.9731, gamma: 0.9412 };
    rec.mat = { pct: 6, color: "black" };
    const g = { w: 1600, h: 1200, rec };
    setCrop(g, [600, 900], 1.6, "3:4");
    const v2 = toV2(g);
    expect(v2.geometry).toEqual({ rot90: 1, flip_h: false, flip_v: true, straighten: -2.4, perspective: { v: 12, h: 0 } });
    expect(v2.crops["4:3"]).toBeUndefined();
    expect(v2.crops["3:4"]?.made_for).toBe("portrait");
    const back = fromV2(v2, 1600, 1200);
    expect(back.q).toBe(1);
    expect(back.fh).toBe(true);
    expect(back.fv).toBe(false);
    expect(back.tone).toEqual(rec.tone);
    expect(back.helper).toBe("punch");
    expect(back.mat).toEqual({ pct: 6, color: "black" });
    expect(back.crops["3:4"]!.z).toBeCloseTo(1.6, 3);
    expect(back.crops["3:4"]!.cx).toBeCloseTo(rec.crops["3:4"]!.cx, 4);
  });

  it("reads a missing or foreign recipe as the default", () => {
    expect(fromV2(null, 10, 10)).toEqual(defaultRecipe());
  });

  it("migrates the old enhancement factors", () => {
    const rec = migrateV1([0.3, 0.7], { brightness: 2, contrast: 1.2, saturation: 0.5 });
    expect(rec.focal).toEqual([0.3, 0.7]);
    expect(rec.tone.exposure).toBe(50);
    expect(rec.tone.contrast).toBe(25);
    expect(rec.tone.saturation).toBe(-50);
  });
});

describe("editor recipe: tone", () => {
  it("adds the Kräftig offsets scaled by the amount and drops a soloed control", () => {
    const rec = defaultRecipe();
    rec.helper = "punch";
    rec.amount = 50;
    rec.levels = { black: 0, white: 1, gamma: 1 };
    rec.tone.contrast = 10;
    expect(effectiveTone(rec).tone.contrast).toBe(19);
    expect(effectiveTone(rec, "contrast").tone.contrast).toBe(9);
    expect(effectiveTone(defaultRecipe()).levels).toBeNull();
  });

  it("is the identity at zero", () => {
    const lut = buildLut(defaultRecipe().tone);
    for (let i = 0; i < 256; i += 1) expect(lutAt(lut, 1, i)).toBe(i);
  });

  it("stays monotonic over the extremes of every control", () => {
    for (const key of ["exposure", "contrast", "highlights", "shadows", "warmth"] as const) {
      for (const v of [-100, 100]) {
        const tone = { ...defaultRecipe().tone, [key]: v };
        const lut = buildLut(tone, { black: 0.05, white: 0.9, gamma: 0.8 }, 1);
        for (let ch = 0; ch < 3; ch += 1) for (let i = 1; i < 256; i += 1) expect(lutAt(lut, ch, i)).toBeGreaterThanOrEqual(lutAt(lut, ch, i - 1));
      }
    }
  });

  it("matches the shared golden entries the server tests too", () => {
    const tone = { ...defaultRecipe().tone, exposure: 25, contrast: 30, shadows: 20, highlights: -40, warmth: 50 };
    const lut = buildLut(tone, { black: 0.02, white: 0.95, gamma: 0.9 }, 0.8);
    expect([0, 64, 128, 192, 255].map((i) => lutAt(lut, 0, i))).toEqual(GOLDEN.red);
    expect([0, 64, 128, 192, 255].map((i) => lutAt(lut, 2, i))).toEqual(GOLDEN.blue);
  });
});

// Shared with tests/test_imaging_recipe.py (the server LUT must give the same entries).
const GOLDEN = { red: [18, 86, 163, 219, 230], blue: [18, 82, 156, 213, 230] };

describe("tone on the blurred Einpassen background", () => {
  // values from the server's apply_tone (imaging_recipe.py) on the pixel (200, 60, 30)
  const toned = (set: (r: Recipe) => void): number[] => {
    const rec = defaultRecipe();
    set(rec);
    const px = new Uint8ClampedArray([200, 60, 30, 255]);
    toneRgba(px, rec);
    return [...px];
  };
  it("turns a picture grey at saturation -100, like the server", () => {
    expect(toned((r) => (r.tone.saturation = -100))).toEqual([98, 98, 98, 255]);
  });
  it("follows exposure and saturation together within one level of the server", () => {
    const [r, g, b, a] = toned((x) => Object.assign(x.tone, { saturation: -50, exposure: 30 }));
    for (const [v, want] of [
      [r, 180],
      [g, 97],
      [b, 79],
    ] as const)
      expect(Math.abs(v! - want)).toBeLessThanOrEqual(1);
    expect(a).toBe(255);
  });
  it("leaves a picture without tone changes as it is", () => {
    expect(toned(() => undefined)).toEqual([200, 60, 30, 255]);
  });
});
