import { describe, expect, it } from "vitest";
import { showsEditorStyles } from "../src/views/frames/shows-editor-styles";

describe("shows editor groups", () => {
  it("the albums to tick are their own group, spaced by a token, not nested in the source group", () => {
    const css = showsEditorStyles.cssText;
    expect(css).toMatch(/\.albums \{\s*margin-top: var\(--af-space-4\);/);
    expect(css).not.toMatch(/\.group af-disclosure/);
  });
});
