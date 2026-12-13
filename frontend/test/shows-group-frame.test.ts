import { describe, expect, it } from "vitest";
import { showsEditorStyles } from "../src/views/frames/shows-editor-styles";

describe("shows editor groups", () => {
  it("a group inside the source group draws no border of its own", () => {
    const css = showsEditorStyles.cssText;
    expect(css).toMatch(/\.group af-disclosure \.group \{\s*border: 0;/);
  });
});
