// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright";

/**
 * The info lines of a frame row (next change with the clock, battery fact, runtime with the battery) stand under each
 * other. Laid out in Chromium from the real af-frame-unit with the mock store: every icon starts at the same x, has
 * the same width, and every line's text starts at the same x after it. A different icon size or gap on one line
 * fails here. Without a Chromium the suite fails on purpose (run `npx playwright install chromium`).
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (f: string): string => join(root, "src", f).replace(/\\/g, "/");

async function bundle(): Promise<string> {
  const entry = `
    import { ContextProvider } from "@lit/context";
    import { sizeContext } from ${JSON.stringify(src("data/layout"))};
    import { createMockTransport } from ${JSON.stringify(src("data/mock"))};
    import { Store, storeContext } from ${JSON.stringify(src("data/store"))};
    import { tokenStyles } from ${JSON.stringify(src("styles/base"))};
    import ${JSON.stringify(src("views/frames/frame-unit"))};
    window.mountUnits = async () => {
      const store = new Store();
      await store.start(createMockTransport({ delayScale: 0 }));
      const host = document.createElement("div");
      new ContextProvider(host, { context: storeContext, initialValue: store });
      new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
      document.body.append(host);
      const shell = host.attachShadow({ mode: "open" });
      shell.adoptedStyleSheets = [tokenStyles.styleSheet];
      const units = store.state.frames.map((f) => f.info.device_id).map((id) => {
        const unit = document.createElement("af-frame-unit");
        unit.deviceId = id;
        // undefined: the forecast is still read, so the row keeps the runtime line's place with the same layout
        unit.runtime = undefined;
        shell.append(unit);
        return unit;
      });
      await Promise.all(units.map((u) => u.updateComplete));
      return units;
    };`;
  const id = "\0unit-line-geometry-entry";
  const out = (await build({
    configFile: false,
    root,
    logLevel: "silent",
    define: { __LAB__: "true" },
    plugins: [{ name: "entry", resolveId: (s) => (s === "virtual:unit-line-geometry" ? id : null), load: (s) => (s === id ? entry : null) }],
    build: { write: false, minify: false, target: "es2022", rollupOptions: { input: "virtual:unit-line-geometry", output: { format: "iife", name: "unitLineGeometry" } } },
  })) as { output: { code: string }[] };
  return out.output[0]!.code;
}

let browser: Browser;
let script: string;
beforeAll(async () => {
  script = await bundle();
  try {
    browser = await chromium.launch();
  } catch (e) {
    throw new Error(`Chromium is required for the line geometry test, install it with "npx playwright install chromium": ${String(e)}`, { cause: e });
  }
}, 60_000);
afterAll(async () => {
  await browser?.close();
}, 60_000);

interface Line {
  kind: string;
  iconLeft: number;
  iconWidth: number;
  textLeft: number;
}

async function measure(width: number): Promise<Line[][]> {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors: string[] = [];
  try {
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setContent("<body></body>");
    await page.addScriptTag({ content: script });
    const rows = await page.evaluate(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the lab bundle hangs its helpers on window untyped
      const units = (await (window as any).mountUnits()) as HTMLElement[];
      await new Promise((r) => setTimeout(r, 300));
      return units.map((u) =>
        [...u.shadowRoot!.querySelectorAll(".line.fact, .line.runtime")]
          .filter((l) => l.querySelector(":scope > af-icon"))
          .map((l) => {
            const icon = l.querySelector(":scope > af-icon")!.getBoundingClientRect();
            const text = l.querySelector(":scope > span")!.getBoundingClientRect();
            return { kind: l.className, iconLeft: icon.left, iconWidth: icon.width, textLeft: text.left };
          }),
      );
    });
    expect(errors, "page script errors").toEqual([]);
    return rows;
  } finally {
    await page.close();
  }
}

describe("frame row: the info lines share one icon column", () => {
  for (const width of [390, 1440]) {
    it(`starts every icon and every text at the same x at ${width} px`, async () => {
      const rows = (await measure(width)).filter((r) => r.length >= 2);
      // the fixture has rows with a next change above the kept runtime line; without one the test proves nothing
      expect(rows.length).toBeGreaterThan(0);
      for (const lines of rows) {
        const [first] = lines;
        for (const l of lines) {
          expect(l.iconWidth, `${l.kind} icon width`).toBeCloseTo(16, 0);
          expect(l.iconLeft, `${l.kind} icon x`).toBeCloseTo(first!.iconLeft, 0);
          expect(l.textLeft, `${l.kind} text x`).toBeCloseTo(first!.textLeft, 0);
        }
      }
    });
  }
});
