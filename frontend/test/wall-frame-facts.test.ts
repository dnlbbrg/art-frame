// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright";

/**
 * The facts of a frame's panel on the wall ("Zeigt gerade", "Diashow", "Akku"), laid out in Chromium: in every row the
 * value's words stand on the baseline of their label. The battery value starts with an icon, which has no baseline of
 * its own and once lifted the figure 2 to 3 px above "Akku". Without a Chromium the suite fails on purpose
 * (run `npx playwright install chromium`).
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
    import ${JSON.stringify(src("views/wall/wall-panels"))};
    window.mountPanel = async () => {
      const store = new Store();
      await store.start(createMockTransport({ delayScale: 0 }));
      const host = document.createElement("div");
      new ContextProvider(host, { context: storeContext, initialValue: store });
      new ContextProvider(host, { context: sizeContext, initialValue: "narrow" });
      document.body.append(host);
      const shell = host.attachShadow({ mode: "open" });
      shell.adoptedStyleSheets = [tokenStyles.styleSheet];
      const panels = store.state.frames.map((f) => {
        const panel = document.createElement("af-wall-frame-detail");
        panel.deviceId = f.info.device_id;
        shell.append(panel);
        return panel;
      });
      await Promise.all(panels.map((p) => p.updateComplete));
      return panels;
    };`;
  const id = "\0wall-fact-geometry-entry";
  const out = (await build({
    configFile: false,
    root,
    logLevel: "silent",
    define: { __LAB__: "true" },
    plugins: [{ name: "entry", resolveId: (s) => (s === "virtual:wall-fact-geometry" ? id : null), load: (s) => (s === id ? entry : null) }],
    build: { write: false, minify: false, target: "es2022", rollupOptions: { input: "virtual:wall-fact-geometry", output: { format: "iife", name: "wallFactGeometry" } } },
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
    throw new Error(`Chromium is required for the fact geometry test, install it with "npx playwright install chromium": ${String(e)}`, { cause: e });
  }
}, 60_000);
afterAll(async () => {
  await browser?.close();
}, 60_000);

interface Row {
  label: string;
  battery: boolean;
  /** Value baseline minus label baseline in px. */
  offset: number;
}

async function measure(width: number): Promise<Row[]> {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  try {
    await page.setContent("<body></body>");
    await page.addScriptTag({ content: script });
    return await page.evaluate(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the test bundle hangs its helper on window untyped
      const panels = (await (window as any).mountPanel()) as HTMLElement[];
      await new Promise((r) => setTimeout(r, 300));
      // an empty inline block stands on the baseline of the words it follows
      const baseline = (el: Element): number => {
        const probe = document.createElement("span");
        probe.style.cssText = "display:inline-block;width:0;height:0";
        el.append(probe);
        const y = probe.getBoundingClientRect().bottom;
        probe.remove();
        return y;
      };
      return panels.flatMap((p) =>
        [...p.shadowRoot!.querySelectorAll(".rows .row")].map((row) => {
          const dt = row.querySelector("dt")!;
          const battery = row.querySelector(".battery");
          return { label: dt.textContent?.trim() ?? "", battery: !!battery, offset: baseline(battery ?? row.querySelector("dd")!) - baseline(dt) };
        }),
      );
    });
  } finally {
    await page.close();
  }
}

describe("the fact rows of a frame panel", () => {
  for (const width of [390, 1280]) {
    it(`stand with label and value on one baseline at ${width} px, the battery row too`, async () => {
      const rows = await measure(width);
      // without a battery row and a plain one beside it the test proves nothing
      expect(rows.some((r) => r.battery)).toBe(true);
      expect(rows.some((r) => !r.battery)).toBe(true);
      for (const r of rows) expect(Math.abs(r.offset), `${r.label}: ${r.offset} px`).toBeLessThanOrEqual(0.5);
    });
  }
});
