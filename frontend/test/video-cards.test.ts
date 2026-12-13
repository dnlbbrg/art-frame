import { describe, expect, it } from "vitest";

type Cards = {
  duration(seconds: number): string;
  cardProblems(buf: Buffer): string[];
  VIDEOS: { id: string; file: string; seconds: number; title: string }[];
};
// @ts-expect-error plain ESM script without types
const cards = (await import("../lab/video-cards.mjs")) as unknown as Cards;

const webp = (size: number) => {
  const b = Buffer.alloc(size);
  b.write("RIFF", 0, "latin1");
  b.write("WEBP", 8, "latin1");
  return b;
};

describe("video cards", () => {
  it("formats the length like YouTube", () => {
    expect(cards.duration(823)).toBe("13:43");
    expect(cards.duration(59)).toBe("0:59");
    expect(cards.duration(3725)).toBe("1:02:05");
  });

  it("accepts a small WebP and names what is wrong otherwise", () => {
    expect(cards.cardProblems(webp(5000))).toEqual([]);
    expect(cards.cardProblems(Buffer.from("not an image at all"))).toEqual(["not a WebP"]);
    expect(cards.cardProblems(webp(1_000_000))).toEqual(["1000000 bytes, not under 1 MB"]);
  });

  it("lists each video once with a WebP file name", () => {
    expect(new Set(cards.VIDEOS.map((v) => v.id)).size).toBe(cards.VIDEOS.length);
    for (const v of cards.VIDEOS) expect(v.file).toMatch(/^video-[a-z-]+\.webp$/);
  });
});
