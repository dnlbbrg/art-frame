// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { settingsViewStylesMore } from "../src/views/schedules/settings-view-styles-more";
import { weekStripStyles } from "../src/views/schedules/usage-chart-styles";

const sheet = (styles: unknown[]): string =>
  styles
    .map((s) => (s as { cssText?: string }).cssText ?? "")
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (css: string, selector: string): string => {
  for (const [, sel = "", body = ""] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (sel.replace(/\s+/g, " ").trim() === selector) return body.replace(/\s+/g, " ").trim();
  return "";
};

describe("a chart part read out: the other rows step back without making their words unreadable", () => {
  const settings = sheet(settingsViewStylesMore);
  const week = sheet(weekStripStyles);

  it.each([
    [settings, ".register.reading li:not(.on)", ".register.reading li:not(.on) .swatch"],
    [settings, ".pfs.reading .pf:not(.on)", ".pfs.reading .pf:not(.on) .bar"],
    [week, ".reading .d:not(.on)", ".reading .d:not(.on) .bar"],
  ])("%#: the row rests in the quiet text colour and only its mark fades", (css, row, mark) => {
    expect(rule(css, row)).toBe("color: var(--af-text-3);");
    expect(rule(css, mark)).toBe("opacity: var(--af-chart-dim);");
  });

  it("lets the storage legend rest in the quiet text colour with its figures, and never fades the text", () => {
    expect(rule(settings, ".store-legend.reading li:not(.on), .store-legend.reading li:not(.on) b")).toBe("color: var(--af-text-3);");
    expect(settings).not.toMatch(/\.store-legend\.reading[^{]*\{[^}]*opacity/);
  });
});
