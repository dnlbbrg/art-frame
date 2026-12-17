// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { html, render } from "lit";
import { describe, expect, it } from "vitest";
import { AfBanner } from "../src/components/af-banner";
import { withCode } from "../src/components/af-theme-hint";
import { LibGrid } from "../src/views/library/lib-grid";
import { AfDayCurve, AfWeekStrip } from "../src/views/schedules/usage-charts";

const cssOf = (styles: unknown): string =>
  [styles]
    .flat(Infinity)
    .map((s) => (s as { cssText?: string }).cssText ?? "")
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

describe("design rules", () => {
  it("callouts carry no coloured edge strip above 1 px: the banner shows the state swatch, the failed tile its icon", () => {
    const banner = cssOf(AfBanner.styles);
    expect(banner).not.toMatch(/\.bar::before/);
    expect(banner).toMatch(/\.swatch \{[^}]*--swatch: var\(--tone\)/);
    const fail = cssOf(LibGrid.styles).match(/ \.fail \{[^}]*\}/)?.[0] ?? "";
    expect(fail).toContain("background");
    expect(fail).not.toMatch(/box-shadow|border-(top|left|right|bottom)/);
  });

  it("the current hour in the day curve carries a live edge in the text colour, today in the week strip the text colour, never the accent", () => {
    const curve = cssOf(AfDayCurve.styles);
    expect(curve).not.toContain("--af-accent");
    expect(curve).toMatch(/\.col\.now i \{[^}]*box-shadow: inset 0 var\(--af-rule-w\) var\(--af-text\)/);
    expect(cssOf(AfWeekStrip.styles)).toMatch(/\.today \.bar i \{[^}]*background: var\(--af-text\)/);
  });

  it("ships the theme file without developer notes", () => {
    const yaml = readFileSync(join(__dirname, "../../custom_components/artframe_studio/themes/artframe_studio.yaml"), "utf8");
    expect(yaml.split("\n").filter((l) => l.trim().startsWith("#")).length).toBeLessThanOrEqual(1);
    expect(yaml).not.toMatch(/localhost|bundle|unverified|checked on/i);
  });

  it("sets file names and config lines in the theme steps as code", () => {
    const host = document.createElement("div");
    render(html`${withCode("Ergänze in `configuration.yaml` unter `frontend:` die Zeile.")}`, host);
    expect([...host.querySelectorAll("code")].map((c) => c.textContent)).toEqual(["configuration.yaml", "frontend:"]);
    expect(host.textContent).not.toContain("`");
  });
});
