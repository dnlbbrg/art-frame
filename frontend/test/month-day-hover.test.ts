// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import "../src/components/af-month";

const css = (): string =>
  (customElements.get("af-month") as unknown as { styles: unknown[] }).styles
    .flat(Infinity)
    .map((x) => (x as { cssText?: string }).cssText ?? "")
    .join(" ");

describe("a day of the month grid", () => {
  it("takes the hover layer, the one cue of a quiet button, unless it is disabled", () => {
    expect(css()).toMatch(/@media \(hover: hover\) \{\s*\.day:hover:not\(\[aria-disabled="true"\]\) \{\s*background-color: var\(--af-layer-hover\)/);
  });
});
