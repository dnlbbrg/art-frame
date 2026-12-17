import { describe, expect, it } from "vitest";
import { libGridStyles } from "../../src/views/library/lib-grid-styles";
import { LibImport } from "../../src/views/library/lib-import";
import { LibTidyNotices } from "../../src/views/library/lib-tidy";
import { libraryViewStyles } from "../../src/views/library/library-view-styles";
import { cssRule, flatCss } from "../support/css-text";

const view = flatCss(libraryViewStyles.cssText);
const sheet = (styles: unknown): string =>
  flatCss(
    [styles]
      .flat(Infinity)
      .map((s) => (s as { cssText?: string }).cssText ?? "")
      .join("\n"),
  );

describe("the phone's selection bar", () => {
  it("takes the full width, so its actions share the row instead of crowding into the left of it", () => {
    // the wide bar is as wide as its content (width: max-content): the phone's bar sits on both edges and must say so
    expect(cssRule(view, ".selbar")).toContain("width: max-content");
    expect(cssRule(view, ':host([size="narrow"]) .selbar')).toMatch(/left: 0;.*right: 0;.*width: auto;/);
  });
});

describe("a tile's foot", () => {
  it("lets the lock drop under the words when the tile is too narrow for both, so a day count is never cut", () => {
    expect(cssRule(sheet(libGridStyles), ".foot")).toMatch(/flex-wrap: wrap;/);
  });
});

describe("the notes under the phone toolbar", () => {
  it("put the sentence on the full row and its action under it, left on the sentence's edge", () => {
    const note = cssRule(view, ".top .note");
    expect(note).toContain("flex-direction: column");
    expect(note).toContain("align-items: flex-start");
    expect(note).not.toContain("justify-content: space-between");
  });
});

describe("the lines above the grid", () => {
  it("stand on the content edge on wide, the page gutter already insets them, and inset themselves on a phone", () => {
    expect(cssRule(view, ".line")).toBe("padding: var(--af-space-3) 0 0;");
    expect(cssRule(view, ':host([size="narrow"]) .line')).toBe("padding-inline: var(--af-space-4);");
    const notices = sheet(LibTidyNotices.styles);
    expect(cssRule(notices, ".line")).toBe("padding: var(--af-space-3) 0 0;");
    expect(cssRule(notices, '.line[size="narrow"]')).toBe("padding-inline: var(--af-space-4);");
  });
});

describe("the page header's actions", () => {
  it("put a menu trigger on a control high line, on the top of it, so it stands on a plain button's baseline", () => {
    expect(cssRule(view, ".actions af-menu")).toBe("line-height: var(--af-control-h);");
    expect(cssRule(view, ".actions af-menu af-button")).toBe("vertical-align: top;");
  });
});

describe("the import dialog's way out of a source without pictures", () => {
  it("stands under the sentence, past the error's marker and gap", () => {
    expect(cssRule(sheet(LibImport.styles), ".other")).toBe("margin: 0 0 var(--af-space-3) calc(var(--af-mark) + var(--af-space-3));");
  });
});
