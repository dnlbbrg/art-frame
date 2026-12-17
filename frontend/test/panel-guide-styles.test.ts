import { describe, expect, it } from "vitest";
import { AfBanner } from "../src/components/af-banner";
import { AfEmpty } from "../src/components/af-empty";
import { dockStyles } from "../src/components/af-dock-styles";
import { libraryViewStyles } from "../src/views/library/library-view-styles";
import { settingsViewStylesMore } from "../src/views/schedules/settings-view-styles-more";

const cssOf = (styles: unknown): string =>
  [styles]
    .flat(Infinity)
    .map((x) => (x as { cssText?: string }).cssText ?? "")
    .join("\n");

describe("panel guide defects (styles)", () => {
  it("Speicher: the download links are list rows of the card, no padded text block", () => {
    const css = cssOf(settingsViewStylesMore);
    expect(css).not.toMatch(/\.store-links/);
    expect(css).toMatch(/\.group > af-menu \+ af-list-item[^{]*\{[^}]*border-top: var\(--af-border\)/);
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

  it("Banner: the help icon at the end of the action hangs by --af-help-hang, on narrow it moves to the row end", () => {
    const css = cssOf(AfBanner.styles);
    expect(css).toMatch(/::slotted\(af-help\) \{[^}]*margin-inline-end: var\(--af-help-hang\)/);
    expect(css).toMatch(/\[size="narrow"\]\) ::slotted\(af-help\) \{[^}]*margin-inline-start: auto/);
  });

  it("Empty section: its one action keeps its own width on the left on narrow, only a page's actions stretch", () => {
    const css = cssOf(AfEmpty.styles);
    expect(css).toMatch(/\[size="narrow"\]:not\(\[tier="section"\]\)\) \.actions \{[^}]*flex-direction: column/);
    expect(css).toMatch(/\[size="narrow"\]:not\(\[tier="section"\]\)\) \.actions ::slotted\(\*\) \{[^}]*width: 100%/);
    expect(css).not.toMatch(/\[size="narrow"\]\) \.actions ::slotted\(\*\)/);
  });

  it("Dock bar: the timer is a quiet meta fact, the picture's name stays the strong text", () => {
    const css = cssOf(dockStyles);
    expect(css).toMatch(/\.bar \.time \{[^}]*color: var\(--af-text-2\)[^}]*font: var\(--af-type-meta\)/);
    expect(css).toMatch(/\.bar \.title \{[^}]*font: var\(--af-type-picture\)/);
  });
});
