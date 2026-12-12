import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, needsShrink, shrink, targetSize, type Decoded, type ShrinkDeps } from "../src/data/shrink";

const blob = (size: number): Blob => ({ size }) as Blob;

function deps(sizes: number[], fail = false): ShrinkDeps & { qualities: number[]; closed: number } {
  const state = { qualities: [] as number[], closed: 0 };
  return Object.assign(state, {
    decode: async (): Promise<Decoded> => {
      if (fail) throw new Error("cannot decode");
      return { width: 8000, height: 6000, close: () => (state.closed += 1) };
    },
    encode: async (_i: Decoded, _s: [number, number], quality: number): Promise<Blob> => {
      state.qualities.push(quality);
      return blob(sizes.shift()!);
    },
  });
}

describe("needsShrink", () => {
  it("is false at exactly 40000000 bytes and true at 40000001", () => {
    expect(needsShrink({ name: "a.jpg", type: "image/jpeg", size: MAX_UPLOAD_BYTES })).toBe(false);
    expect(needsShrink({ name: "a.jpg", type: "image/jpeg", size: MAX_UPLOAD_BYTES + 1 })).toBe(true);
  });

  it("is true for HEIC by type and by extension", () => {
    expect(needsShrink({ name: "a", type: "image/heic", size: 10 })).toBe(true);
    expect(needsShrink({ name: "IMG_1.HEIF", type: "", size: 10 })).toBe(true);
  });
});

describe("targetSize", () => {
  it("keeps exactly 16000000 pixels and scales 16000001 to at most 16000000", () => {
    expect(targetSize(4000, 4000)).toEqual([4000, 4000]);
    const [w, h] = targetSize(16_000_001, 1);
    expect(w * h).toBeLessThanOrEqual(16_000_000);
    const [w2, h2] = targetSize(8000, 6000);
    expect(w2 * h2).toBeLessThanOrEqual(16_000_000);
    expect(Math.abs(w2 / h2 - 8000 / 6000)).toBeLessThan(0.001);
  });

  it("never upscales", () => {
    expect(targetSize(10, 20)).toEqual([10, 20]);
  });
});

describe("shrink", () => {
  const big = new File(["x"], "Urlaub.png", { type: "image/png" });

  it("encodes at 0.92 and names the copy with a jpg extension", async () => {
    const d = deps([1000]);
    const out = await shrink(big, d);
    expect(out.file.name).toBe("Urlaub.jpg");
    expect(out.file.type).toBe("image/jpeg");
    expect(out.size).toEqual(targetSize(8000, 6000));
    expect(d.qualities).toEqual([0.92]);
    expect(d.closed).toBe(1);
  });

  it("retries once at 0.80 then fails with size", async () => {
    const d = deps([MAX_UPLOAD_BYTES + 1, MAX_UPLOAD_BYTES + 1]);
    await expect(shrink(big, d)).rejects.toMatchObject({ code: "size" });
    expect(d.qualities).toEqual([0.92, 0.8]);
    const ok = deps([MAX_UPLOAD_BYTES + 1, MAX_UPLOAD_BYTES]);
    await expect(shrink(big, ok)).resolves.toBeTruthy();
  });

  it("reports heic when a HEIC file cannot be decoded, invalid_image otherwise", async () => {
    await expect(shrink(new File(["x"], "a.heic"), deps([], true))).rejects.toMatchObject({ code: "heic" });
    await expect(shrink(big, deps([], true))).rejects.toMatchObject({ code: "invalid_image" });
  });
});
