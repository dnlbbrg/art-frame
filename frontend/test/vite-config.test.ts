import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import config from "../vite.config";

describe("bundle output", () => {
  it("empties the bundle folder first, so a chunk the build no longer emits never stays behind", () => {
    // The folder holds nothing but this build's output (both entries and their chunks).
    expect(config.build?.emptyOutDir).toBe(true);
    expect(config.build?.outDir).toMatch(/custom_components\/artframe_studio\/frontend$/);
  });

  it("gives every chunk a content hash, so the browser cache never serves an old one", () => {
    // Home Assistant caches static files for a month; panel.py versions only the entry.
    const source = readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8");
    expect(source).toMatch(/chunkFileNames: "chunks\/\[name\]-\[hash\]\.js"/);
  });

  it("keeps the mock and the fixtures out of the shipped bundle: only the lab build reaches them", () => {
    // __LAB__ is false in `npm run build`, so these branches and their dynamic imports are tree-shaken away.
    const shell = readFileSync(new URL("../src/app-shell.ts", import.meta.url), "utf8");
    expect(readFileSync(new URL("../src/data/open-transport.ts", import.meta.url), "utf8")).toMatch(/if \(__LAB__ && fixture\) \{[\s\S]*?import\("\.\/mock"\)/);
    expect(shell).toMatch(/function mockRequested[^{]*\{\s*[^\n]*\n\s*if \(!__LAB__\) return null;/);
    expect(readFileSync(new URL("../vite.config.ts", import.meta.url), "utf8")).toMatch(/LAB_BUILD/);
  });
});
