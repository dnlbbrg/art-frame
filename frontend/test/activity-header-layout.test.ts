// @vitest-environment happy-dom
import type { LitElement } from "lit";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser } from "playwright";
import "../src/views/frames/activity-view";

/**
 * The real stylesheet of the activity view laid out in Chromium. The toolbar holds selects as wide as they get with
 * short and with long frame names, so the layout is proven independent of the data. Skipped where no Chromium runs.
 */
const css = ((customElements.get("af-view-activity") as typeof LitElement).elementStyles as { cssText: string }[]).map((x) => x.cssText).join("\n");
// vitest stubs css imports, so the token files are read from the frontend folder it runs in
const tokens = ["tokens.css", "tokens-features.css"].map((f) => readFileSync(join(process.cwd(), "src/styles", f), "utf8")).join("\n");

// [Ergebnis, Rahmen] widths of the selects in CSS px: demo names, and a long frame name (capped at 1.5 x the field width)
const SHORT: [number, number] = [150, 130];
const LONG: [number, number] = [230, 360];

let browser: Browser | undefined;
beforeAll(async () => {
  try {
    browser = await chromium.launch();
  } catch {
    browser = undefined;
  }
}, 60_000);
afterAll(async () => {
  await browser?.close();
});

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** Lays the toolbar out at each content width in turn, on one page. */
async function layAll(contents: number[], [a, b]: [number, number], reset = true) {
  const page = await browser!.newPage({ viewport: { width: Math.max(...contents) + 200, height: 600 } });
  try {
    await page.setContent("<body></body>");
    return await page.evaluate(
      ({ css, tokens, contents, a, b, reset }) => {
        const host = document.createElement("div");
        document.body.append(host);
        const root = host.attachShadow({ mode: "open" });
        root.innerHTML = `<style>${tokens}\n${css}</style><div class="toolbar"><af-field class="search"><div style="height:40px"></div></af-field><af-filter-select><div style="width:${a}px;height:40px"></div></af-filter-select><af-filter-select><div style="width:${b}px;height:40px"></div></af-filter-select>${reset ? '<af-button style="display:block;width:150px;height:36px"></af-button>' : ""}</div>`;
        const box = (el: Element): Box => {
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        };
        const q = (s: string) => root.querySelector(s)!;
        return contents.map((content) => {
          host.style.cssText = `width:${content}px;margin:0 100px`;
          return {
            items: [...q(".toolbar").children].map(box),
            search: box(q(".search")),
            toolbar: box(q(".toolbar")),
          };
        });
      },
      { css, tokens, contents, a, b, reset },
    );
  } finally {
    await page.close();
  }
}

const mid = (b: Box) => (b.top + b.bottom) / 2;
const oneRow = (m: { items: Box[] }) => Math.max(...m.items.map(mid)) - Math.min(...m.items.map(mid)) <= 3;

describe("activity toolbar layout (real CSS in Chromium)", () => {
  for (const [name, content, widths] of [
    ["demo names at 1024 px (976 content)", 976, SHORT],
    ["long names at 1024 px (976 content)", 976, LONG],
    ["long names at 1440 px", 1376, LONG],
    ["long names at 2560 px", 2496, LONG],
  ] as const) {
    it(`${name}: one row, left edge on the toolbar, search between its floor and its cap`, async (ctx) => {
      if (!browser) return ctx.skip();
      const [m] = await layAll([content], widths);
      expect(oneRow(m!)).toBe(true);
      expect(m!.items[0]!.left).toBeCloseTo(m!.toolbar.left, 0);
      const w = m!.search.right - m!.search.left;
      expect(w).toBeGreaterThanOrEqual(180 - 0.5); // never narrower than its placeholder
      expect(w).toBeLessThanOrEqual(360 + 0.5); // capped, it does not stretch across a wide screen
      expect(m!.items.at(-1)!.right).toBeLessThanOrEqual(m!.toolbar.right + 0.5);
    });
  }

  it("below the one-row width whole fields wrap and nothing leaves the line", async (ctx) => {
    if (!browser) return ctx.skip();
    const contents = Array.from({ length: 40 }, (_, i) => 330 + i * 16);
    for (const [i, m] of (await layAll(contents, LONG)).entries()) {
      for (const b of m.items) {
        expect(b.right, `at ${contents[i]} px`).toBeLessThanOrEqual(m.toolbar.right + 0.5);
        expect(b.left, `at ${contents[i]} px`).toBeGreaterThanOrEqual(m.toolbar.left - 0.5);
      }
    }
  });

  it("the search keeps room for its placeholder and is capped", () => {
    expect(css).toMatch(/\.toolbar af-field\.search\s*\{[^}]*min-width:\s*calc\(var\(--af-toolbar-field-w\) \* 0\.75\)/);
    expect(css).toMatch(/\.toolbar af-field\.search\s*\{[^}]*max-width:\s*calc\(var\(--af-toolbar-field-w\) \* 1\.5\)/);
  });

  it("the reset link is neutral, never the accent", () => {
    expect(css).toMatch(/\.toolbar af-button\.reset\s*\{[^}]*--af-link-color:\s*var\(--af-text-2\)/);
  });

  it("the toolbar carries no rule between its fields", () => {
    expect(css).not.toMatch(/\.toolbar[^{]*\{[^}]*border-(left|bottom)/);
  });
});
