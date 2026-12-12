import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { makeArt } from "../src/data/art";
import demo from "../lab/demo/pictures.json";
import { imageEntry } from "../src/data/fixtures";

const flag = globalThis as { __afDemo?: unknown };
const DEMO_PICTURES = demo.pictures;

afterEach(() => {
  delete flag.__afDemo;
});

describe("demo pictures", () => {
  it("stay off without the lab flag: generated art, no file reference", () => {
    expect(makeArt(3).url.startsWith("data:image/svg+xml")).toBe(true);
    expect(imageEntry(0, 0).credit).toBeUndefined();
  });

  it("give a portrait box a portrait photograph and a wide box a landscape one", () => {
    flag.__afDemo = demo;
    const slugOf = (url: string) => url.replace(/^.*\/demo\//, "").replace(/-thumb\.webp$/, "");
    const portrait = DEMO_PICTURES.find((p) => p.slug === slugOf(makeArt(0).url));
    const wide = DEMO_PICTURES.find((p) => p.slug === slugOf(makeArt(0, 400, 300).url));
    expect(portrait?.landscape).toBe(false);
    expect(wide?.landscape).toBe(true);
    expect(makeArt(0).full).toMatch(/-full\.webp$/);
  });

  it("make the library image carry the photograph's German title and the credit", () => {
    flag.__afDemo = demo;
    const image = imageEntry(1, 0);
    expect(image.title).toBe(DEMO_PICTURES.find((p) => image.thumb_url.includes(p.slug))?.title);
    expect(image.credit).toMatchObject({ name: "Daniel Boberg", site: "Unsplash" });
    expect(image.image_url).toMatch(/-full\.webp$/);
  });

  it("number a repeated photograph instead of repeating its title", () => {
    flag.__afDemo = demo;
    const portraits = DEMO_PICTURES.filter((p) => !p.landscape).length;
    expect(makeArt(portraits).title).toBe(`${makeArt(0).title} 2`);
  });
});

describe("demo pictures in the shipped source", () => {
  it("name no photograph in src: the table lives in lab/demo/pictures.json only", () => {
    const names = [demo.base, demo.credit.name, ...DEMO_PICTURES.flatMap((p) => [p.slug, p.title])];
    const hits = readdirSync(resolve(__dirname, "../src"), { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".ts"))
      .filter((f) => {
        const text = readFileSync(resolve(__dirname, "../src", f), "utf8");
        return names.some((n) => text.includes(n));
      });
    expect(hits).toEqual([]);
  });
});
