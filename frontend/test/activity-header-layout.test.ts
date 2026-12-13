// @vitest-environment happy-dom
import type { LitElement } from "lit";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser } from "playwright";
import "../src/views/frames/activity-view";

/**
 * The real stylesheet of the activity view laid out in Chromium. The groups hold registers as wide as they are with
 * short and with long frame names, so the layout is proven independent of the data. Skipped where no Chromium runs.
 */
const css = ((customElements.get("af-view-activity") as typeof LitElement).elementStyles as { cssText: string }[]).map((x) => x.cssText).join("\n");
// vitest stubs css imports, so the token files are read from the frontend folder it runs in
const tokens = ["tokens.css", "tokens-features.css"].map((f) => readFileSync(join(process.cwd(), "src/styles", f), "utf8")).join("\n");

// [Ergebnis, Rahmen] widths of the registers in CSS px: demo names, and Daniel's real long frame names
const SHORT: [number, number] = [637, 259];
const LONG: [number, number] = [637, 534]; // measured by the lab (activityLongNames fixture)
const HUGE: [number, number] = [720, 560];

let browser: Browser | undefined;
beforeAll(async () => {
  try {
    browser = await chromium.launch();
  } catch {
    browser = undefined;
  }
});
afterAll(async () => {
  await browser?.close();
});

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** Lays the header out at each content width in turn, on one page. */
async function layAll(contents: number[], [a, b]: [number, number]) {
  const page = await browser!.newPage({ viewport: { width: Math.max(...contents) + 200, height: 600 } });
  try {
    await page.setContent("<body></body>");
    return await page.evaluate(
      ({ css, tokens, contents, a, b }) => {
        const host = document.createElement("div");
        document.body.append(host);
        const root = host.attachShadow({ mode: "open" });
        root.innerHTML = `<style>${tokens}\n${css}</style><div class="filters"><div class="field"><span>Ergebnis</span><div style="overflow-x:auto;min-width:0"><div style="width:${a}px;height:28px"></div></div></div><div class="field"><span>Rahmen</span><div style="overflow-x:auto;min-width:0"><div style="width:${b}px;height:28px"></div></div></div><af-field class="search"><div style="height:36px"></div></af-field></div>`;
        const box = (el: Element): Box => {
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        };
        const q = (s: string) => root.querySelector(s)!;
        return contents.map((content) => {
          host.style.cssText = `width:${content}px;margin:0 100px`;
          return { fields: [...root.querySelectorAll(".field")].map(box), search: box(q(".search")), header: box(q(".filters")) };
        });
      },
      { css, tokens, contents, a, b },
    );
  } finally {
    await page.close();
  }
}
const lay = async (content: number, widths: [number, number]) => (await layAll([content], widths))[0]!;

// the lines align on their bottoms (flex-end, the search sits one rule width lower), so bottoms 2 px apart are one line
const rows = (m: { fields: Box[]; search: Box }) => {
  const bottoms = [...m.fields, m.search].map((b) => b.bottom).sort((x, y) => x - y);
  return bottoms.filter((v, i) => i === 0 || v - bottoms[i - 1]! > 2).length;
};

describe("activity filter header layout (real CSS in Chromium)", () => {
  for (const [name, content, widths, maxRows] of [
    ["demo names at 1440 px", 1376, SHORT, 1],
    ["long names at 1440 px (1376 content)", 1376, LONG, 2],
    ["long names at 2560 px", 2496, LONG, 1],
    ["tablet 768 px", 720, SHORT, 2],
    ["long names at tablet 768 px", 720, LONG, 3],
    ["groups wider than the line", 1100, HUGE, 2],
  ] as const) {
    it(`${name}: at most ${maxRows} line(s), groups on the left edge, search ends on the right edge`, async (ctx) => {
      if (!browser) return ctx.skip();
      const m = await lay(content, widths);
      expect(m.fields[0]!.left).toBeCloseTo(m.header.left, 0);
      expect(rows(m)).toBeLessThanOrEqual(maxRows);
      expect(m.search.right).toBeCloseTo(m.header.right, 0);
      // never narrower than its placeholder needs (150 px text + 30 px of icon and padding): wraps instead of clipping
      expect(m.search.right - m.search.left).toBeGreaterThanOrEqual(180);
      // a search that wraps starts on the left edge or sits after a group, never stranded alone at the right
      const alone = m.fields.every((f) => f.bottom <= m.search.top + 1);
      if (alone) expect(m.search.left).toBeCloseTo(m.header.left, 0);
    });
  }

  it("long names at 1440 px: the groups share the first line whole, the search wraps below them on the left edge", async (ctx) => {
    if (!browser) return ctx.skip();
    const m = await lay(1376, LONG);
    expect(m.fields[1]!.top).toBeCloseTo(m.fields[0]!.top, 0);
    expect(m.fields[1]!.right - m.fields[1]!.left).toBeCloseTo(LONG[1], 0);
    expect(m.search.top).toBeGreaterThanOrEqual(m.fields[0]!.bottom);
    expect(m.search.left).toBeCloseTo(m.header.left, 0);
  });

  it("the groups and the search stand a wide column gap apart, so a register's last word never reads as cut", async (ctx) => {
    if (!browser) return ctx.skip();
    const m = await lay(2496, LONG);
    expect(m.fields[1]!.left - m.fields[0]!.right).toBeGreaterThanOrEqual(32);
    expect(m.search.left - m.fields[1]!.right).toBeGreaterThanOrEqual(32);
  });

  // behaviour over a range of widths instead of one pixel sum: wherever the line breaks, the result is clean
  it("long names from 1000 to 1520 px of content: never a cut group, never a stranded search, two lines at most", async (ctx) => {
    if (!browser) return ctx.skip();
    const contents = Array.from({ length: 131 }, (_, i) => 1000 + i * 4);
    const all = await layAll(contents, LONG);
    for (const [i, m] of all.entries()) {
      const at = `at ${contents[i]} px`;
      m.fields.forEach((f, i) => expect(f.right - f.left, at).toBeGreaterThanOrEqual(LONG[i]! - 0.5));
      expect(rows(m), at).toBeLessThanOrEqual(2);
      expect(m.search.right, at).toBeCloseTo(m.header.right, 0);
      const alone = m.fields.every((f) => f.bottom <= m.search.top + 1);
      if (alone) expect(m.search.left, at).toBeCloseTo(m.header.left, 0);
    }
  });

  it("the search keeps room for its placeholder", () => {
    expect(css).toMatch(/\.search\s*\{[^}]*min-width:\s*calc\(var\(--af-toolbar-field-w\) \* 0\.75\)/);
  });

  it("a filter group carries no rule", () => {
    expect(css).not.toMatch(/\.field\s*\+\s*\.field/);
    expect(css).not.toMatch(/\.field\s*\{[^}]*border-left/);
  });
});
