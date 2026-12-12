import { describe, expect, it } from "vitest";
import { WALL_STRINGS } from "../src/views/wall/strings";

describe("wall copy", () => {
  it("has the same keys in German and English, only wall keys, no dash punctuation", () => {
    expect(Object.keys(WALL_STRINGS.de).sort()).toEqual(Object.keys(WALL_STRINGS.en).sort());
    for (const lang of [WALL_STRINGS.de, WALL_STRINGS.en]) {
      for (const [key, value] of Object.entries(lang)) {
        expect(key.startsWith("wall."), key).toBe(true);
        expect(value, key).not.toMatch(/[—–]/);
      }
    }
  });

  it("writes German with real umlauts, never transliterated", () => {
    for (const [key, value] of Object.entries(WALL_STRINGS.de)) {
      expect(value, key).not.toMatch(/Praesent|Rueck|\bfuer\b|Fuer\b|aender|Groess|loesch|waehl|Hintergrue|ueber/i);
    }
    expect(WALL_STRINGS.de["wall.present"]).toBe("Präsentieren");
  });
});
