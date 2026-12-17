// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { LibGrid } from "../src/views/library/lib-grid";

const css = [LibGrid.styles]
  .flat(Infinity)
  .map((s) => (s as { cssText?: string }).cssText ?? "")
  .join(" ")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ");

describe("library tile chips on a narrow tile", () => {
  it("wraps a frame name into a second line instead of cutting it with an ellipsis", () => {
    const chip = /\.chip\.frame \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(chip).toMatch(/white-space: normal/);
    expect(chip).toMatch(/min-height: var\(--af-chip-height\)/);
    expect(/\.chip\.frame \.name \{([^}]*)\}/.exec(css)?.[1]).not.toMatch(/text-overflow/);
  });

  it("drops the lock under the chips when both do not fit side by side", () => {
    expect(/\.foot \{([^}]*)\}/.exec(css)?.[1]).toMatch(/flex-wrap: wrap/);
  });
});
