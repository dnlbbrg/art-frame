import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { span } from "../src/data/battery-span";

interface Vector {
  low: number;
  high: number | null;
  lang: "de" | "en";
  text: string;
}

const vectors = (
  JSON.parse(readFileSync(
    fileURLToPath(new URL("../../tests/fixtures/battery_copy_vectors.json", import.meta.url)),
    "utf-8",
  )) as {
    cases: Vector[];
  }
).cases;

describe("battery span rounding", () => {
  it("reads a real vector file", () => {
    expect(vectors.length).toBeGreaterThan(100);
  });

  it("matches the shared vectors of the Python model", () => {
    for (const c of vectors) expect(span(c.low, c.high, c.lang), JSON.stringify(c)).toBe(c.text);
  });
});
