// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_MARK_PATH, BRAND_STRIP } from "../src/brand/mark";
import { AfBrandMark } from "../src/components/af-brand-mark";
import { AfToolbar } from "../src/components/af-toolbar";

type IconSets = Record<string, { getIcon(name: string): Promise<{ path: string }> }>;

const cssOf = (styles: unknown): string =>
  [styles]
    .flat(Infinity)
    .map((s) => (s as { cssText?: string }).cssText ?? "")
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

/** The body of every rule whose selector matches `sel`, joined. */
const bodies = (css: string, sel: RegExp): string =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => sel.test(m[1]!.trim()))
    .map((m) => m[2]!.trim())
    .join(";");

const tokens = readFileSync(join(__dirname, "../src/styles/tokens.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const darkAt = tokens.indexOf(":host([dark])");
const valueOf = (block: string, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim();

describe("brand mark", () => {
  it("registers artframe:mark with Home Assistant's custom icon sets", async () => {
    const own = { getIcon: async () => ({ path: "M0 0" }) };
    (window as unknown as { customIcons: IconSets }).customIcons = { other: own };
    await import("../src/icons");
    const sets = (window as unknown as { customIcons: IconSets }).customIcons;
    expect(sets.other).toBe(own);
    expect((await sets.artframe!.getIcon("mark")).path).toBe(BRAND_MARK_PATH);
    expect((await sets.artframe!.getIcon("nope")).path).toBe("");
  });

  it("draws the coloured brand: frame, mat, picture and the six ink strip, not the one colour glyph", async () => {
    const el = document.createElement("af-brand-mark");
    document.body.append(el);
    await el.updateComplete;
    const svg = el.shadowRoot!.querySelector("svg")!;
    expect(svg.getAttribute("viewBox")).toBe("0 0 28 28");
    for (const part of ["edge", "frame", "mat", "ink"]) expect(svg.querySelector(`.${part}`), part).not.toBeNull();
    expect([...svg.querySelectorAll(".strip rect")].map((r) => r.getAttribute("fill"))).toEqual([...BRAND_STRIP]);
    expect(svg.querySelector(`path[d="${BRAND_MARK_PATH}"]`)).toBeNull();
    el.remove();
  });

  it("paints frame and mat from the brand tokens, with a light frame in the dark theme", () => {
    const css = cssOf(AfBrandMark.styles);
    expect(bodies(css, /^\.frame$/)).toContain("fill: var(--af-brand-frame)");
    expect(bodies(css, /^\.edge$/)).toContain("fill: var(--af-brand-frame-edge)");
    expect(bodies(css, /^\.mat$/)).toContain("fill: var(--af-brand-mat)");
    expect(bodies(css, /^\.ink$/)).toContain("fill: var(--af-brand-ink)");
    expect(bodies(css, /^:host$/)).toContain("width: var(--af-brand-size)");
    expect(darkAt).toBeGreaterThan(0);
    const light = tokens.slice(0, darkAt);
    const dark = tokens.slice(darkAt);
    for (const name of ["--af-brand-frame", "--af-brand-frame-edge"]) {
      expect(valueOf(light, name), `${name} light`).toBeTruthy();
      expect(valueOf(dark, name), `${name} dark`).toBeTruthy();
      expect(valueOf(dark, name)).not.toBe(valueOf(light, name));
    }
    for (const name of ["--af-brand-mat", "--af-brand-ink"]) expect(valueOf(light, name), name).toBeTruthy();
  });

  it("is the toolbar brand instead of the registration mark", async () => {
    const bar = document.createElement("af-toolbar");
    document.body.append(bar);
    await bar.updateComplete;
    const brand = bar.shadowRoot?.querySelector(".brand");
    expect(brand?.querySelector("af-brand-mark")).not.toBeNull();
    bar.remove();
  });

  it("never underlines the brand: its hover is the quiet layer", () => {
    const css = cssOf(AfToolbar.styles);
    const all = bodies(css, /\.brand(?![-\w])/);
    expect(all).not.toMatch(/underline/);
    expect(all).not.toMatch(/text-decoration-color/);
    expect(bodies(css, /\.brand:hover/)).toBe("background-color: var(--af-layer-hover);");
  });
});
