// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright";

/**
 * The app bar of a medium panel, laid out in Chromium: from 600 px on, with and without Home Assistant's menu button, in
 * both languages, upload and settings stand whole inside the bar and no section is cut. A phone held sideways (667 px)
 * once pushed the settings button out of the bar. Without a Chromium the suite fails on purpose
 * (run `npx playwright install chromium`).
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (f: string): string => join(root, "src", f).replace(/\\/g, "/");

async function bundle(): Promise<string> {
  const entry = `
    import { tokenStyles } from ${JSON.stringify(src("styles/base"))};
    import { setLanguage } from ${JSON.stringify(src("i18n/index"))};
    import ${JSON.stringify(src("components/af-toolbar"))};
    window.mountBar = async (menu, lang) => {
      setLanguage(lang, "24");
      const host = document.createElement("div");
      document.body.style.margin = "0";
      document.body.replaceChildren(host);
      const shell = host.attachShadow({ mode: "open" });
      shell.adoptedStyleSheets = [tokenStyles.styleSheet];
      const bar = document.createElement("af-toolbar");
      bar.size = "medium";
      bar.haMenu = menu;
      shell.append(bar);
      await bar.updateComplete;
      return bar;
    };`;
  const id = "\0toolbar-geometry-entry";
  const out = (await build({
    configFile: false,
    root,
    logLevel: "silent",
    define: { __LAB__: "true" },
    plugins: [{ name: "entry", resolveId: (s) => (s === "virtual:toolbar-geometry" ? id : null), load: (s) => (s === id ? entry : null) }],
    build: { write: false, minify: false, target: "es2022", rollupOptions: { input: "virtual:toolbar-geometry", output: { format: "iife", name: "toolbarGeometry" } } },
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
    throw new Error(`Chromium is required for the app bar test, install it with "npx playwright install chromium": ${String(e)}`, { cause: e });
  }
}, 60_000);
afterAll(async () => {
  await browser?.close();
}, 60_000);

const WIDTHS = [600, 640, 667, 700, 740, 768, 820, 900, 1199];

describe("the app bar of a medium panel", () => {
  for (const menu of [false, true]) {
    for (const lang of ["de", "en"]) {
      it(`keeps every section, upload and settings inside the bar (${lang}${menu ? ", with Home Assistant's menu button" : ""})`, async () => {
        const page = await browser.newPage({ viewport: { width: 1199, height: 400 } });
        try {
          await page.setContent("<body></body>");
          await page.addScriptTag({ content: script });
          for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: 400 });
            const m = await page.evaluate(
              async ([menu, lang]) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the test bundle hangs its helper on window untyped
                const bar = (await (window as any).mountBar(menu, lang)) as HTMLElement;
                await new Promise((r) => requestAnimationFrame(() => r(null)));
                const root = bar.shadowRoot!;
                const nav = root.querySelector("af-segmented-nav")!;
                const right = (el: Element): number => el.getBoundingClientRect().right;
                const links = [...nav.shadowRoot!.querySelectorAll("a")];
                return {
                  links: links.length,
                  lastLink: Math.max(...links.map(right)),
                  firstAction: root.querySelector(".actions")!.getBoundingClientRect().left,
                  settings: right(root.querySelector(".settings")!.firstElementChild!.shadowRoot!.querySelector("button")!),
                };
              },
              [menu, lang] as const,
            );
            expect(m.links).toBe(5);
            expect(m.lastLink, `${width} px: the last section ends before the actions`).toBeLessThanOrEqual(m.firstAction);
            expect(m.settings, `${width} px: the settings button stands inside the bar`).toBeLessThanOrEqual(width);
          }
        } finally {
          await page.close();
        }
      });
    }
  }
});
