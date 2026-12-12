import { describe, expect, it } from "vitest";
import { AfBanner } from "../src/components/af-banner";
import { libraryViewStyles } from "../src/views/library/library-view-styles";
import { settingsViewStylesMore } from "../src/views/schedules/settings-view-styles-more";

const cssOf = (styles: unknown): string =>
  [styles]
    .flat(Infinity)
    .map((x) => (x as { cssText?: string }).cssText ?? "")
    .join("\n");

describe("panel guide defects (styles)", () => {
  it("Speicher: the closing download links take the card's inner inset", () => {
    const rule = /\.group > \.store-backup \{([^}]*)\}/.exec(cssOf(settingsViewStylesMore))?.[1] ?? "";
    expect(rule).toMatch(/padding: var\(--af-space-3\) var\(--af-space-4\) var\(--af-space-4\)/);
  });

  it("Library: the rejected notice is inset only on the narrow layout", () => {
    const css = cssOf(libraryViewStyles);
    expect(css).not.toMatch(/\n\s*\.rejected \{[^}]*padding/);
    expect(css).toMatch(/:host\(\[size="narrow"\]\) \.rejected \{[^}]*padding: 0 var\(--af-space-4\)/);
  });

  it("Banner: narrow keeps the action and its help icon on one row under the sentence", () => {
    const css = cssOf(AfBanner.styles);
    expect(css).not.toMatch(/\[size="narrow"\]\) \.bar \{[^}]*flex-direction: column/);
    expect(css).toMatch(/\[size="narrow"\]\) \.bar \{[^}]*flex-wrap: wrap/);
    expect(css).toMatch(/\[size="narrow"\]\) \.text \{[^}]*flex: 1 0 100%/);
  });
});
