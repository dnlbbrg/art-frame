// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { AfSegmentedNav } from "../src/components/af-segmented-nav";

const rules = (styles: unknown) => {
  const css = ([styles].flat(Infinity) as { cssText: string }[])
    .map((s) => s.cssText)
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel = "", body = ""]) => ({ sel: sel.trim(), body }));
};

/** Every rule for a state (hover, active) of a nav item. */
const stateRules = (styles: unknown) => rules(styles).filter((r) => /:hover|:active/.test(r.sel));

describe("section navigation hover and press", () => {
  it("never paints a background on hover or press", () => {
    expect(stateRules(AfSegmentedNav.styles).length).toBeGreaterThan(0);
    for (const r of stateRules(AfSegmentedNav.styles)) expect(r.body, r.sel).not.toMatch(/background/);
    expect(rules(AfSegmentedNav.styles).some((r) => /\.label::before/.test(r.sel))).toBe(false);
  });

  it("rests in --af-rest, previews the mark on hover and takes the level colour when pressed", () => {
    const all = rules(AfSegmentedNav.styles);
    expect(all.find((r) => /^a,\s*button$/.test(r.sel))!.body).toMatch(/color:\s*var\(--af-rest\)/);
    const hover = all.filter((r) => /:hover::after/.test(r.sel));
    expect(hover.some((r) => /--_rule:\s*var\(--af-mark-preview\)/.test(r.body))).toBe(true);
    const pressed = all.filter((r) => /:active:not\(\[aria-current="page"\]\)::after/.test(r.sel));
    expect(pressed.some((r) => /--_rule:\s*var\(--af-place-mark\)/.test(r.body))).toBe(true);
  });

  it("fades its marks in 120 ms (--af-dur-state) and only their opacity", () => {
    const layers = rules(AfSegmentedNav.styles)
      .filter((r) => r.sel.includes("::after"))
      .filter((r) => /transition/.test(r.body));
    expect(layers.length).toBeGreaterThan(0);
    for (const r of layers) expect(r.body).toMatch(/transition:\s*opacity var\(--af-dur-state\) var\(--af-ease-state\)/);
  });
});
