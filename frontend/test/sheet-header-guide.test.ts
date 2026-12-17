import { describe, expect, it } from "vitest";
import { AfEmpty } from "../src/components/af-empty";
import { sheetStyles } from "../src/components/af-sheet-styles";
import { cssRule, flatCss } from "./support/css-text";

describe("the guide mark in a sized dialog's header", () => {
  const css = flatCss(sheetStyles.cssText);

  it("stays next to the close button on its line, as in the phone sheet", () => {
    expect(cssRule(css, '.framed.mode-dialog ::slotted([slot="header-actions"])')).toBe("display: inline-flex; align-items: center; height: var(--af-control-h);");
  });

  it("is still hidden in a plain dialog, which has no header row of its own", () => {
    expect(cssRule(css, '.mode-dialog .close, .mode-dialog ::slotted([slot="header-actions"])')).toBe("display: none;");
  });
});

describe("the line after the actions of an empty state", () => {
  const css = flatCss((AfEmpty.styles as unknown as { cssText: string }[]).map((s) => s.cssText).join("\n"));

  it("is the quietest line of the page, in meta type and the second ink, wide or narrow", () => {
    expect(cssRule(css, 'slot[name="after"]::slotted(span)')).toBe("font: var(--af-type-meta); color: var(--af-text-2);");
  });
});
