// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { LitElement } from "lit";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { dominantKind, KIND_COLOUR, type CallKind } from "../src/views/schedules/budget-meter";
import "../src/views/schedules/settings-view";
import "../src/views/schedules/usage-charts";

/**
 * Design system 5.10 and tokens 8a: every kind of call has one chart token, and the meter, its legend,
 * the hourly columns, the week strip and the per-frame bars all draw with that same token.
 */

const NOW = Date.UTC(2026, 11, 10, 12);
const KINDS = Object.keys(KIND_COLOUR) as CallKind[];
const tokens = readFileSync(join(__dirname, "../src/styles/tokens.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const light = tokens.slice(tokens.indexOf(":host {"), tokens.indexOf(":host([dark])"));
const dark = tokens.slice(tokens.indexOf(":host([dark])"), tokens.indexOf(':host([size="narrow"])'));
const decl = (block: string, name: string): string | undefined => new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1]?.trim();

const cssOf = (tag: string): string => ((document.createElement(tag).constructor as typeof LitElement).elementStyles ?? []).map((x) => (x as { cssText: string }).cssText).join("\n");

function luminance(hex: string): number {
  const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

beforeAll(() => {
  setLanguage("de", "24");
});

describe("usage chart colours", () => {
  it("takes every kind's colour from a chart token declared in both themes, at least 3:1 on the card", () => {
    expect(KIND_COLOUR).toEqual({ status: "--af-chart-status", confirm: "--af-chart-confirm", command: "--af-chart-command" });
    for (const token of Object.values(KIND_COLOUR)) expect(decl(light, token), token).toBeDefined();
    expect(decl(light, "--af-chart-confirm")).toBe("var(--af-sending)");
    const cards = { light: "#ffffff", dark: decl(dark, "--af-surface-raised")! };
    for (const [theme, block] of [
      ["light", light],
      ["dark", dark],
    ] as const) {
      for (const token of ["--af-chart-status", "--af-chart-command"]) {
        const value = decl(block, token)!;
        expect(value, `${token} in ${theme} is a colour literal`).toMatch(/^#[0-9a-f]{6}$/i);
        expect(contrast(value, cards[theme]), `${token} on the ${theme} card`).toBeGreaterThanOrEqual(3);
      }
      expect(decl(block, "--af-chart-reserve"), `the ${theme} reserve is a tint of the command colour`).toMatch(/^color-mix\(in srgb, var\(--af-chart-command\) \d+%, var\(--af-surface-raised\)\)$/);
    }
  });

  it("draws each meter segment and its legend swatch with the same token", async () => {
    const meter = cssOf("af-budget-meter");
    const segment = (cls: string): string => new RegExp(`\\.seg\\.${cls} > span \\{\\s*background: var\\(([^)]+)\\)`).exec(meter)?.[1] ?? "";
    const drawn = { status: segment("used"), confirm: segment("confirm"), command: segment("command") };
    expect(drawn).toEqual(KIND_COLOUR);

    const store = new Store({ now: () => NOW });
    await store.start(createMockTransport({ delayScale: 0, fixture: "default", now: () => NOW }));
    const host = document.createElement("div") as unknown as LitElement;
    const view = document.createElement("af-view-settings") as LitElement;
    document.body.append(host as unknown as Node);
    new ContextProvider(host, { context: storeContext, initialValue: store });
    (host as unknown as HTMLElement).append(view);
    await view.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
    await view.updateComplete;
    const root = view.shadowRoot!;
    const swatches = Object.fromEntries(KINDS.map((k) => [k, root.querySelector<HTMLElement>(`.register .swatch.${k}`)?.style.getPropertyValue("--swatch")]));
    expect(swatches).toEqual(Object.fromEntries(KINDS.map((k) => [k, `var(${drawn[k]})`])));

    // hourly columns, week strip and per-frame bars take the colour of today's main kind
    const main = dominantKind(store.state.usage.by_kind);
    expect(root.querySelector("af-day-curve")?.getAttribute("kind")).toBe(main);
    expect(root.querySelector("af-week-strip")?.getAttribute("kind")).toBe(main);
    expect(root.querySelector(".pf")?.closest<HTMLElement>(".block")?.style.getPropertyValue("--kind")).toBe(`var(${KIND_COLOUR[main]})`);
    expect(cssOf("af-view-settings")).toMatch(/\.pf \.bar i \{[^}]*background: var\(--kind\)/);
    // the per-frame rows keep their own height and breathing room, so a bar never touches the next thumb
    expect(cssOf("af-view-settings")).toMatch(/\.pf \{[^}]*padding-block: var\(--af-space-2\);[^}]*min-height: var\(--af-thumb-sm\)/);
    (host as unknown as HTMLElement).remove();
  });

  it("draws the reserve under the fills, so commands that ran into it keep their colour", async () => {
    const meter = document.createElement("af-budget-meter") as unknown as LitElement & Record<string, unknown>;
    Object.assign(meter, { used: 5000, share: 5000, reserve: 500, kinds: { status: 4100, confirm: 550, command: 350 } });
    document.body.append(meter);
    await meter.updateComplete;
    const parts = [...meter.shadowRoot!.querySelector(".rule")!.children].map((el) => el.className);
    expect(parts.indexOf("reserve")).toBeGreaterThanOrEqual(0);
    expect(parts.indexOf("reserve"), "the fills paint over the reserve").toBeLessThan(parts.indexOf("fills"));
    meter.remove();
  });

  it("maps the kind attribute of the hourly columns and the week strip onto the same tokens", () => {
    for (const tag of ["af-day-curve", "af-week-strip"]) {
      const css = cssOf(tag);
      expect(css, tag).toMatch(/:host \{\s*--kind: var\(--af-chart-status\);/);
      for (const k of KINDS.filter((x) => x !== "status")) expect(css, `${tag} ${k}`).toMatch(new RegExp(`:host\\(\\[kind="${k}"\\]\\) \\{\\s*--kind: var\\(${KIND_COLOUR[k]}\\);`));
    }
    expect(cssOf("af-day-curve")).toMatch(/\.col i \{[^}]*background: var\(--kind\)/);
    expect(cssOf("af-week-strip")).toMatch(/\.bar i \{[^}]*background: var\(--kind\)/);
  });

  it("picks the kind with the most calls, status when counts are missing or tied", () => {
    expect(dominantKind(null)).toBe("status");
    expect(dominantKind({ status: 10, confirm: 10, command: 10 })).toBe("status");
    expect(dominantKind({ status: 3, confirm: 9, command: 4 })).toBe("confirm");
    expect(dominantKind({ status: 3, confirm: 2, command: 8 })).toBe("command");
  });
});
