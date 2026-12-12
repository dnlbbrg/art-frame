// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { setLanguage } from "../src/i18n";
import { AfFrameDetail } from "../src/views/frames/frame-detail";
import { cssOf, ownCss } from "./frames-css";

beforeAll(() => setLanguage("de"));

afterEach(() => {
  document.body.innerHTML = "";
  setLanguage("de");
  vi.restoreAllMocks();
});

/* ------------------------------------------------------------------ FRAMES-NEUTRAL-SELECTION */

describe("selection and focus on pictures are neutral", () => {
  it("frame album, frame card and tray use the neutral picture tokens, never the red rule", async () => {
    const { AfFrameAlbum } = await import("../src/views/frames/frame-album");
    const { AfFrameUnit } = await import("../src/views/frames/frame-unit");
    const { AfViewFrames } = await import("../src/views/frames/frames-view");
    const ring = "box-shadow: var(--af-picture-focus-ring);";
    for (const cls of [AfFrameAlbum, AfFrameUnit]) {
      const css = ownCss(cls);
      expect(css).not.toContain("--af-selected-rule");
      expect(css).not.toMatch(/outline:\s*2px solid var\(--af-focus\)/);
      expect(css).toContain(ring);
    }
    expect(cssOf(AfFrameAlbum)).toMatch(/\.cell\.on \.thumb::after\s*\{[^}]*background:\s*var\(--af-picture-select\)/);
    expect(cssOf(AfFrameUnit)).toMatch(/:host\(\[drop\]\) \.hang::before\s*\{[^}]*border:\s*var\(--af-border-select\)/);
    // the tray tile is the shared af-thumb: its neutral ring and focus come with it, the view keeps none of its own
    expect(ownCss(AfViewFrames)).not.toContain("--af-selected-rule");
    expect(ownCss(AfViewFrames)).not.toMatch(/\.tile\[aria-pressed/);
    const { AfFramesTray } = await import("../src/views/frames/frames-tray");
    expect(ownCss(AfFramesTray)).not.toContain("--af-selected-rule");
    expect(ownCss(AfFramesTray)).not.toMatch(/\.tile\[aria-pressed/);
  });

  it("the current frame in the switcher keeps the red nav rule", () => {
    expect(cssOf(AfFrameDetail)).toMatch(/\.mini\[aria-current="page"\]::after\s*\{[^}]*--af-selected-rule/);
  });
});

/* ------------------------------------------------------------------ FRAMES-MOBILE-TOP-GAP */

describe("phone list: the regular gap above the first room", () => {
  it("tight top spacing on narrow", async () => {
    const { AfViewFrames } = await import("../src/views/frames/frames-view");
    const css = cssOf(AfViewFrames);
    expect(css).toMatch(/:host\(\[narrow\]\) \.wall\s*\{[^}]*padding:\s*var\(--af-space-4\) 0 var\(--af-page-end\)/);
    // wide: the same top and end inset as every other view, so the title does not jump between tabs
    expect(css).toMatch(/\.wall\s*\{[^}]*padding:\s*var\(--af-page-top\) 0 var\(--af-page-end\)/);
    expect(css).toMatch(/:host\(\[narrow\]\) \.board\s*\{[^}]*padding-top:\s*var\(--af-space-2\)/);
  });
});
