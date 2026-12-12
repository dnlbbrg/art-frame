import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { compare, findingsOf } from "../scripts/check-knip.mjs";

describe("check-knip", () => {
  const report = {
    issues: [
      {
        file: "src/a.ts",
        files: [],
        exports: [
          { name: "B", line: 3 },
          { name: "A", line: 1 },
        ],
        types: [],
        dependencies: [],
      },
      { file: "package.json", files: [], exports: [], types: [], devDependencies: [{ name: "left-pad" }] },
      { file: "src/gone.ts", files: [{ name: "src/gone.ts" }], exports: [], types: [] },
    ],
  };

  it("flattens knip's report into sorted `<file> <kind> <name>` lines", () => {
    expect(findingsOf(report)).toEqual(["package.json devDependencies left-pad", "src/a.ts exports A", "src/a.ts exports B", "src/gone.ts files src/gone.ts"]);
    expect(findingsOf({ issues: [] })).toEqual([]);
  });

  it("fails on a new finding and on a stale baseline entry", () => {
    const now = ["src/a.ts exports A", "src/a.ts exports B"];
    expect(compare(now, now)).toEqual({ added: [], stale: [] });
    expect(compare(now, ["src/a.ts exports A"])).toEqual({ added: ["src/a.ts exports B"], stale: [] });
    expect(compare(["src/a.ts exports A"], now)).toEqual({ added: [], stale: ["src/a.ts exports B"] });
  });

  it("the committed baseline is sorted, unique and holds only unused exports and types (no files, no dependencies)", () => {
    const baseline: string[] = JSON.parse(readFileSync(join(__dirname, "../knip-baseline.json"), "utf8"));
    expect([...new Set(baseline)].sort()).toEqual(baseline);
    for (const line of baseline) expect(line, line).toMatch(/^src\/\S+ (exports|types) \S+$/);
  });
});
