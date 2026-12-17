import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cssRule, readFlatCss } from "../support/css-text";

const css = readFlatCss(join(__dirname, "../../src/views/library"), "library-view-styles.ts");

describe("the library toolbar next to a docked sheet", () => {
  it("never narrows the search field below its placeholder, as the activity search does", () => {
    expect(cssRule(css, ".search")).toContain("min-width: calc(var(--af-toolbar-field-w) * 0.75)");
  });

  it("wraps the controls that do not fit whole instead of squeezing the search", () => {
    expect(cssRule(css, ".bar")).toContain("flex-wrap: wrap");
  });
});
