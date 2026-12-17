import { describe, expect, it } from "vitest";
import { boxDownsample, dither, SPECTRA6 } from "../../src/editor/proof-pixels";

describe("proof display downsample", () => {
  it("averages a black and white checkerboard to uniform grey", () => {
    const W = 8;
    const src = new Uint8ClampedArray(W * W * 4);
    for (let i = 0; i < W * W; i += 1) {
      const v = ((i % W) + Math.floor(i / W)) % 2 ? 255 : 0;
      src.set([v, v, v, 255], i * 4);
    }
    const out = boxDownsample(src, W, W, 4, 4);
    for (let i = 0; i < 16; i += 1) expect(Array.from(out.slice(i * 4, i * 4 + 3))).toEqual([128, 128, 128]);
  });

  it("keeps the mean colour of a dithered picture at a fractional scale", () => {
    const W = 60;
    const H = 40;
    const px = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i += 1) px.set([170, 140, 120, 255], i * 4);
    const ink = dither(px, W, H);
    const out = boxDownsample(ink, W, H, 17, 11);
    const mean = [0, 0, 0];
    for (let i = 0; i < 17 * 11; i += 1) for (let c = 0; c < 3; c += 1) mean[c]! += out[i * 4 + c]! / (17 * 11);
    expect(mean[0]).toBeCloseTo(170, -1);
    expect(mean[1]).toBeCloseTo(140, -1);
    expect(mean[2]).toBeCloseTo(120, -1);
    const pure = new Set(SPECTRA6.map((p) => p.join(",")));
    let inks = 0;
    for (let i = 0; i < 17 * 11; i += 1) if (pure.has(Array.from(out.slice(i * 4, i * 4 + 3)).join(","))) inks += 1;
    expect(inks / (17 * 11)).toBeLessThan(0.5);
  });
});
