import { describe, expect, it } from "vitest";
import {
  dragOffset,
  stepIndex,
  swipeDirection,
} from "../src/views/mobile/logic";

describe("swipe", () => {
  it("settles on the neighbour after a far or fast swipe and stays after a short one", () => {
    expect(swipeDirection(-150, 0.1, 390)).toBe(1);
    expect(swipeDirection(150, 0.1, 390)).toBe(-1);
    expect(swipeDirection(-40, 0.1, 390)).toBe(0);
    expect(swipeDirection(-40, 0.8, 390)).toBe(1);
    expect(swipeDirection(-3, 0.9, 390)).toBe(0);
  });
  it("rubber bands at the ends and clamps the index", () => {
    expect(dragOffset(100, false, true)).toBe(30);
    expect(dragOffset(-100, true, false)).toBe(-30);
    expect(dragOffset(-100, true, true)).toBe(-100);
    expect(stepIndex(0, -1, 3)).toBe(0);
    expect(stepIndex(2, 1, 3)).toBe(2);
    expect(stepIndex(1, 1, 3)).toBe(2);
  });
});

describe("kept mobile helpers", () => {
  it("export only what live code imports (no leftovers of the deleted m-* screens)", async () => {
    expect(Object.keys(await import("../src/views/mobile/m-common")).sort()).toEqual(["registerStrings"]);
    expect(Object.keys(await import("../src/views/mobile/logic")).sort()).toEqual(["dragOffset", "stepIndex", "swipeDirection"]);
    expect(Object.keys(await import("../src/views/mobile/chrome")).sort()).toEqual([
      "TOOLBAR_BACK_EVENT",
      "TOOLBAR_EVENT",
      "toolbarSignature",
    ]);
  });
});

describe("mobile copy", () => {
  it("has no dash punctuation in the mobile sources", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const dir = new URL("../src/views/mobile/", import.meta.url);
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".ts"))) {
      expect(readFileSync(new URL(f, dir), "utf8"), f).not.toMatch(/[—–]/);
    }
  });
});

describe("mobile views follow the shared tokens", () => {
  it("has no token or control finding in src/views/mobile", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    // @ts-expect-error the lint script is plain JavaScript
    const { scanFile } = await import("../scripts/check-tokens.mjs");
    const dir = "src/views/mobile/";
    const found: string[] = [];
    for (const f of readdirSync(dir).filter((n) => n.endsWith(".ts"))) {
      for (const hit of scanFile(dir + f, readFileSync(dir + f, "utf8"))) found.push(`${f}:${hit.line} ${hit.rule} ${hit.value}`);
    }
    expect(found).toEqual([]);
  });
});
