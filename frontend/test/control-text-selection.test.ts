import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { baseStyles } from "../src/styles/base";

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    return e.isDirectory() ? sources(path) : /\.(ts|css)$/.test(path) ? [path] : [];
  });

describe("text selection on controls", () => {
  it("marks no text on a long press of any button, the delivery bar included", () => {
    const rule = String(baseStyles).match(/\n\s*button\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(rule).toMatch(/-webkit-user-select:\s*none/);
    expect(rule).toMatch(/[^-]user-select:\s*none/);
  });

  it("names the prefixed property beside every user-select: Safari ignores the plain one", () => {
    const bare = sources(join(__dirname, "../src")).filter((f) => {
      const css = readFileSync(f, "utf8");
      return (css.match(/(?<!-)user-select:/g) ?? []).length !== (css.match(/-webkit-user-select:/g) ?? []).length;
    });
    expect(bare).toEqual([]);
  });
});
