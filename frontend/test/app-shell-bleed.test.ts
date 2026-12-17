// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { ArtframeStudioPanel } from "../src/app-shell";
import { AfRouterOutlet } from "../src/components/af-router-outlet";

/** Rough selector specificity as (classes + attributes + pseudo-classes), enough for these class-only rules. */
const weight = (selector: string) => (selector.match(/[.[:]/g) ?? []).length;

const rules = (styles: unknown) => {
  const list = [styles].flat(Infinity) as { cssText: string }[];
  const css = list
    .map((s) => s.cssText)
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel = "", body = ""]) => ({
    selectors: sel.split(",").map((s) => s.trim()),
    body,
  }));
};

describe.each([
  ["router outlet", AfRouterOutlet.styles],
  ["app shell (boot states)", ArtframeStudioPanel.styles],
])("%s content column", (_name, styles) => {
  it("pads every page to the app bar's edges and never caps its width", () => {
    const column = rules(styles).filter((r) => r.selectors.includes(".column"));
    expect(column.some((r) => /padding-inline:\s*var\(--af-edge\)/.test(r.body))).toBe(true);
    expect(column.some((r) => /max-width/.test(r.body))).toBe(false);
  });

  it("drops the column padding for a bleed screen, whatever sized rule pads the column", () => {
    const all = rules(styles);
    const padded = all
      .filter((r) => /padding/.test(r.body))
      .flatMap((r) => r.selectors)
      .filter((s) => /\.column$/.test(s));
    expect(padded.length).toBeGreaterThan(0);
    const reset = all
      .filter((r) => /padding:\s*0\s*;/.test(r.body))
      .flatMap((r) => r.selectors)
      .filter((s) => /\.column\.bleed$/.test(s));
    const best = Math.max(...reset.map(weight));
    for (const s of padded) expect(best, s).toBeGreaterThan(weight(s));
  });
});

describe("router outlet layer", () => {
  it("never scroll-anchors, so a page that swaps content in place (library scopes) does not jump", () => {
    const layer = rules(AfRouterOutlet.styles).filter((r) => r.selectors.includes(".layer"));
    expect(layer.some((r) => /overflow-anchor:\s*none/.test(r.body))).toBe(true);
  });
});

describe("app shell main", () => {
  it("keeps the dock reserve on every route that does not own the dock (no editor edge variant)", () => {
    expect(rules(ArtframeStudioPanel.styles).some((r) => r.selectors.includes("main.edge"))).toBe(false);
  });

  it("takes the drop overlay from the scrim and drop border tokens", () => {
    const css = rules(ArtframeStudioPanel.styles)
      .map((r) => r.body)
      .join("\n");
    expect(css).toContain("var(--af-scrim-soft)");
    expect(css).toContain("var(--af-border-drop)");
  });
});
