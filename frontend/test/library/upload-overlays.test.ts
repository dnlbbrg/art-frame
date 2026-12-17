import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cssRule, flatCss, flatSource } from "../support/css-text";

const src = (path: string): string => readFileSync(join(__dirname, "../../src", path), "utf8");

describe("loading files into the library or an album: what stands around the drop target", () => {
  it("rings the open album's frame and an album row in the rail with the same accent outline token", () => {
    expect(src("styles/tokens-features.css")).toMatch(/--af-border-drop-album: var\(--af-rule-w\) solid var\(--af-accent\);/);
    expect(cssRule(flatCss(src("views/library/drop-frame.ts")), ".mains.drop.album::after")).toContain("border: var(--af-border-drop-album)");
    expect(flatSource(src("views/library/lib-rail.ts"))).toContain("--_drop-border: var(--af-border-drop-album)");
  });

  it("lets a drop target take its own outline, ink by default", () => {
    expect(flatSource(src("components/af-drag-ghost.ts"))).toContain("outline: var(--_drop-border, var(--af-border-drop));");
  });

  it("draws the frame a space outside the picture area so no tile or field touches it", () => {
    const css = flatCss(src("views/library/drop-frame.ts"));
    expect(flatSource(src("views/library/drop-frame.ts"))).toContain("margin: calc(-1 * var(--af-space-3));");
    // sticky measures the line's own box, the negative margin does not move it: any other offset stops the line above the visible edge
    expect(cssRule(css, ".mains.drop::before")).toMatch(/(^|; )bottom: 0;/);
    expect(flatSource(src("views/library/drop-frame.ts"))).toContain(':host([size="narrow"]) .mains.drop::after');
  });

  it("lifts the wide toast above the strip the delivery dock covers, so it never lies over the dock", () => {
    expect(flatSource(src("app-shell.ts"))).toContain('"calc(max(var(--af-space-6), var(--af-dock-reserve, 0px)) + var(--af-selbar-lift, 0px))"');
  });
});
