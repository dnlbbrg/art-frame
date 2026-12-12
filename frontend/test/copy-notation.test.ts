import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* One notation per concept in user copy. */
const read = (p: string): string => readFileSync(new URL(p, import.meta.url), "utf8");
const sources = [
  "../src/i18n/de.json",
  "../src/i18n/en.json",
  "../src/views/frames/strings.ts",
  "../src/views/schedules/strings.ts",
];

describe("copy notation", () => {
  it("writes an aspect ratio with no-break spaces around the colon, as 3 : 4", () => {
    for (const p of sources) {
      const text = read(p);
      expect(text, p).not.toMatch(/(Hochformat|Querformat|Portrait|Landscape) \d:\d/);
    }
  });

  it("German copy says hochladen, not Upload", () => {
    expect(read("../src/i18n/de.json")).not.toMatch(/"[^"]*\bUpload\b[^"]*"\s*[,}]/);
    for (const file of ["strings", "sleep-strings"]) expect(read(`../src/views/schedules/${file}.ts`)).not.toMatch(/\["[^"]*\bUpload\b/);
  });
});
