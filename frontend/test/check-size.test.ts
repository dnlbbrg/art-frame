import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { LIMIT, baseline, countLines, findSizeProblems, isSource, shrink } from "../scripts/check-size.mjs";

describe("check-size", () => {
  it("passes when listed files stay and new files stay under the limit", () => {
    expect(findSizeProblems({ "a.ts": 500, "b.ts": LIMIT }, { "a.ts": 500 })).toEqual([]);
  });

  it("fails when a listed file grows", () => {
    expect(findSizeProblems({ "a.ts": 501 }, { "a.ts": 500 })).toEqual(["a.ts: 501 lines, ratchet 500 (grew by 1; split it)"]);
  });

  it("fails when a new file crosses the limit", () => {
    expect(findSizeProblems({ "new.py": LIMIT + 1 }, {})).toEqual([`new.py: ${LIMIT + 1} lines, new over ${LIMIT} (split it)`]);
  });

  it("records shrinking and drops files under the limit or gone", () => {
    expect(shrink({ "a.ts": 450, "b.ts": 300 }, { "a.ts": 500, "b.ts": 420, "gone.ts": 900 })).toEqual({ "a.ts": 450 });
  });

  it("never raises a count when updating", () => {
    expect(shrink({ "a.ts": 600 }, { "a.ts": 500 })).toEqual({ "a.ts": 500 });
  });

  it("builds a baseline of the files over the limit", () => {
    expect(baseline({ "a.ts": 401, "b.ts": 400 })).toEqual({ "a.ts": 401 });
  });

  it("treats hand-written code as source, the bundle, docs and data not", () => {
    expect(isSource("frontend/src/app.ts")).toBe(true);
    expect(isSource("custom_components/artframe_studio/store.py")).toBe(true);
    expect(isSource("scripts/gate-fast.sh")).toBe(true);
    expect(isSource("custom_components/artframe_studio/frontend/chunks/main-x.js")).toBe(false);
    expect(isSource("docs/x.ts")).toBe(false);
    expect(isSource("frontend/package-lock.json")).toBe(false);
    expect(isSource("tests/snapshots/x.ambr")).toBe(false);
  });

  it("counts lines like an editor", () => {
    expect(countLines("a\nb\n")).toBe(2);
    expect(countLines("a\nb")).toBe(2);
  });

  it("holds the committed ratchet: every listed file is over the limit", () => {
    const ratchet = JSON.parse(readFileSync(resolve(__dirname, "../../quality/size-ratchet.json"), "utf8"));
    for (const lines of Object.values(ratchet.files)) expect(lines).toBeGreaterThan(ratchet.limit);
  });
});
