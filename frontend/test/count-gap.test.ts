// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { AfFilterRegister } from "../src/components/af-filter-register";
import { AfSegmentedNav } from "../src/components/af-segmented-nav";
import { textStyles } from "../src/styles/base";

const cssOf = (styles: unknown): string =>
  [styles]
    .flat(Infinity)
    .map((s) => (s as { cssText?: string }).cssText ?? "")
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

const bodies = (css: string, sel: RegExp): string =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => sel.test(m[1]!.trim()))
    .map((m) => m[2]!.trim())
    .join(";");

/* A count after a label stands
   --af-count-gap from it, on the label's baseline, in tabular figures and the meta colour. */
describe("a count after its label", () => {
  it("the shared .count: meta type, tabular figures after the font shorthand, the meta colour", () => {
    const body = bodies(cssOf(textStyles), /^\.count$/);
    expect(body).toMatch(/font: var\(--af-type-meta\);\s*font-variant-numeric: tabular-nums/);
    expect(body).toContain("color: var(--af-text-3)");
  });

  it("place tabs: the count sits on the label's baseline, the gap token after the label's text", () => {
    const css = cssOf(AfSegmentedNav.styles);
    expect(bodies(css, /^\.face$/)).toContain("align-items: baseline");
    expect(bodies(css, /^\.face \.count$/)).toContain("margin-inline-start: calc(var(--af-count-gap) - var(--af-space-0))");
  });

  it("the filter register uses the same gap, figures and colour", () => {
    const body = bodies(cssOf(AfFilterRegister.styles), /^\.count$/);
    expect(body).toContain("margin-left: var(--af-count-gap)");
    expect(body).toContain("font-variant-numeric: tabular-nums");
    expect(body).toContain("color: var(--af-text-3)");
  });

  it("renders the count beside the label inside the tab's face", async () => {
    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.mode = "tabs";
    nav.items = [{ id: "a", label: "Büro", href: "", count: 1 }];
    document.body.append(nav);
    await nav.updateComplete;
    const face = nav.shadowRoot!.querySelector(".face")!;
    expect([...face.children].map((c) => c.className)).toEqual(["label", "count"]);
    nav.remove();
  });
});
