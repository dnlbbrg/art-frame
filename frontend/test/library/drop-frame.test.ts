import { describe, expect, it } from "vitest";
import { dropFrameStyles } from "../../src/views/library/drop-frame";
import { libraryViewStyles } from "../../src/views/library/library-view-styles";
import { cssRule, flatCss } from "../support/css-text";

const frame = flatCss(dropFrameStyles.cssText);
const view = flatCss(libraryViewStyles.cssText);

describe("the frame around the picture area while files are dragged", () => {
  it("is drawn as one overlay for the library as for an album, in ink and in the accent", () => {
    expect(cssRule(frame, ".mains.drop::after")).toContain("border: var(--af-border-drop)");
    expect(cssRule(frame, ".mains.drop.album::after")).toContain("border: var(--af-border-drop-album)");
    // the overlay shares the area's grid cell and stands above the sticky search bar, so the line is unbroken at the toolbar
    expect(cssRule(frame, ".mains.drop::after, .mains.drop::before")).toMatch(/grid-area: 1 \/ 1;.*z-index: var\(--af-z-local-6\)/);
    expect(cssRule(frame, ".mains.drop::before")).toContain("background: var(--af-text)");
    expect(cssRule(frame, ".mains.drop.album::before")).toContain("background: var(--af-accent)");
  });

  it("stands a space outside the area on wide, so no tile, caption or field touches it", () => {
    expect(cssRule(frame, ".mains.drop::after, .mains.drop::before")).toContain("margin: calc(-1 * var(--af-space-3))");
    expect(cssRule(frame, ':host([size="narrow"]) .mains.drop::after, :host([size="narrow"]) .mains.drop::before')).toContain("margin: 0");
  });

  it("is no outline on the area: an outline sits under the sticky search bar and breaks at the toolbar", () => {
    expect(cssRule(view, ".mains.drop")).toBe("");
    expect(view).not.toMatch(/\.mains\.drop\s*\{[^}]*outline/);
  });

  it("draws none for a refused drag", () => {
    expect(cssRule(frame, ".mains.drop.invalid::after, .mains.drop.invalid::before")).toBe("display: none;");
  });

  it("puts the line that says what happens on the content edge on wide and keeps the inset on a phone", () => {
    expect(cssRule(view, ".drop-line")).toMatch(/^padding: var\(--af-space-3\) 0 0;/);
    expect(cssRule(view, ':host([size="narrow"]) .drop-line')).toContain("padding-inline: var(--af-space-4)");
  });
});
