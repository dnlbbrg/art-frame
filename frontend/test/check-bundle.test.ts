import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { countRuntimePackages, findDemoLeaks, findDependencyProblems, findProblems, gzipSize } from "../scripts/check-bundle.mjs";

const budgets = JSON.parse(readFileSync(resolve(__dirname, "../../quality/budgets.json"), "utf8"));
const bundle = budgets.bundle;
const ENTRY = bundle.entry_gzip.budget as number;
const CHUNK = bundle.chunk_gzip.budget as number;
const TOTAL = bundle.total_raw.budget as number;

const file = (name: string, gzip: number, raw = gzip) => ({ name, raw, gzip });

describe("check-bundle", () => {
  it("passes at the budget", () => {
    const files = [file("artframe-studio.js", 27), file("chunks/main.js", ENTRY), file("chunks/af-studio.js", CHUNK)];
    expect(findProblems(files, "chunks/main.js", bundle)).toEqual([]);
  });

  it("fails when the entry chunk is over its gzip budget", () => {
    const problems: string[] = findProblems([file("chunks/main.js", ENTRY + 1)], "chunks/main.js", bundle);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("entry chunk");
  });

  it("measures the entry by gzip, not by raw bytes", () => {
    expect(findProblems([file("chunks/main.js", ENTRY, ENTRY * 3)], "chunks/main.js", bundle)).toEqual([]);
  });

  it("fails when any other chunk is over the per-chunk gzip budget", () => {
    const problems: string[] = findProblems([file("chunks/main.js", 1000), file("chunks/library-view.js", CHUNK + 1)], "chunks/main.js", bundle);
    expect(problems).toEqual([`chunks/library-view.js: ${CHUNK + 1} bytes gzip, budget ${CHUNK}`]);
  });

  it("fails when the raw total is over its budget", () => {
    const files = Array.from({ length: 10 }, (_, i) => file(`chunks/c${i}.js`, 10, Math.ceil(TOTAL / 10) + 1));
    expect(findProblems([file("chunks/main.js", 1), ...files], "chunks/main.js", bundle).some((p: string) => p.startsWith("bundle total"))).toBe(true);
  });

  it("fails when the entry chunk is missing", () => {
    expect(findProblems([file("chunks/x.js", 1)], "chunks/main.js", bundle)).toHaveLength(1);
  });

  it("keeps each budget within the ratchet of its measurement", () => {
    for (const key of ["entry_gzip", "chunk_gzip", "total_raw"]) {
      const { measured, budget } = bundle[key];
      expect(budget).toBe(Math.ceil(measured * (1 + budgets.ratchet_percent / 100)));
    }
  });

  it("gzips smaller than the raw bytes for repetitive text", () => {
    expect(gzipSize(Buffer.from("a".repeat(10_000)))).toBeLessThan(100);
  });

  it("counts runtime packages from the lockfile, skipping dev and the root", () => {
    const lock = { packages: { "": {}, "node_modules/lit": {}, "node_modules/vite": { dev: true }, "node_modules/x": { devOptional: true }, "node_modules/lucide": {} } };
    expect(countRuntimePackages(lock)).toBe(2);
  });

  it("matches the committed lockfile against the budget", () => {
    const lock = JSON.parse(readFileSync(resolve(__dirname, "../package-lock.json"), "utf8"));
    expect(countRuntimePackages(lock)).toBeLessThanOrEqual(budgets.runtime_packages_frontend.budget);
  });

  it("fails on a new runtime package or a Python requirement", () => {
    expect(findDependencyProblems({ frontend: 11, python: 0 }, budgets)).toEqual([]);
    const problems: string[] = findDependencyProblems({ frontend: 12, python: 1 }, budgets);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("frontend runtime packages: 12");
    expect(problems[1]).toContain("manifest.json requirements: 1");
  });
});

describe("check-bundle demo leaks", () => {
  it("passes a chunk without a demo photograph", () => {
    expect(findDemoLeaks([{ name: "chunks/art.js", text: "url:`data:image/svg+xml`" }])).toEqual([]);
  });

  it("fails a chunk that names the demo path or a credit", () => {
    const problems: string[] = findDemoLeaks([
      { name: "chunks/art.js", text: 'base:"/artframe_studio_static/demo"' },
      { name: "chunks/x.js", text: "Daniel Boberg" },
    ]);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("chunks/art.js");
  });
});
