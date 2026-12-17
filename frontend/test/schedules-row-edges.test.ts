// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright";

/**
 * The edges of the rows on the slideshows page, laid out in Chromium: a slideshow and a sleep time start their words on
 * the page's left edge (a slideshow its picture) and end their last control, the menu or the switch, on the right one, where "Neue Diashow" ends too. The
 * button under a paused slideshow ends on the same edge. Without a Chromium the suite fails on purpose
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
    import ${JSON.stringify(src("views/schedules/schedules-view"))};
    window.mountPage = async (fixture, size) => {
      const store = new Store();
      await store.start(createMockTransport({ delayScale: 0, fixture }));
      const host = document.createElement("div");
      new ContextProvider(host, { context: storeContext, initialValue: store });
      new ContextProvider(host, { context: sizeContext, initialValue: size });
      document.body.append(host);
      const shell = host.attachShadow({ mode: "open" });
      shell.adoptedStyleSheets = [tokenStyles.styleSheet];
      const view = document.createElement("af-view-schedules");
      shell.append(view);
      await view.updateComplete;
      return view;
    };`;
  const id = "\0schedules-row-edges-entry";
  const out = (await build({
    configFile: false,
    root,
    logLevel: "silent",
    define: { __LAB__: "true" },
    plugins: [{ name: "entry", resolveId: (s) => (s === "virtual:schedules-row-edges" ? id : null), load: (s) => (s === id ? entry : null) }],
    build: { write: false, minify: false, target: "es2022", rollupOptions: { input: "virtual:schedules-row-edges", output: { format: "iife", name: "schedulesRowEdges" } } },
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
    throw new Error(`Chromium is required for the row edge test, install it with "npx playwright install chromium": ${String(e)}`, { cause: e });
  }
}, 60_000);
afterAll(async () => {
  await browser?.close();
}, 60_000);

interface Edges {
  page: [number, number];
  /** Left edge of the first picture or word and right edge of the last control, per row. */
  shows: [number, number][];
  sleeps: [number, number][];
  resume: [number, number][];
}

async function measure(fixture: string, width: number): Promise<Edges> {
  const page = await browser.newPage({ viewport: { width, height: 1000 } });
  try {
    await page.setContent("<body style='margin:0'></body>");
    await page.addScriptTag({ content: script });
    return await page.evaluate(
      async ([name, size]) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the test bundle hangs its helper on window untyped
        const view = (await (window as any).mountPage(name, size)) as HTMLElement;
        await new Promise((r) => setTimeout(r, 400));
        const box = (el: Element): DOMRect => el.getBoundingClientRect();
        const edge = (n: number): number => Math.round(n * 10) / 10;
        const words = (el: Element): number => {
          const r = document.createRange();
          r.selectNodeContents(el);
          return r.getBoundingClientRect().left;
        };
        const shadow = view.shadowRoot!;
        const list = box(shadow.querySelector(".list")!);
        const sleep = shadow.querySelector("af-sleep-section")?.shadowRoot;
        return {
          page: [edge(list.left), edge(list.right)] as [number, number],
          shows: [...shadow.querySelectorAll(".list > .row")].map((r) => [edge(box(r.querySelector(".cover")!).left), edge(box(r.querySelector("af-menu")!).right)] as [number, number]),
          sleeps: [...(sleep?.querySelectorAll("af-sleep-plan-row") ?? [])].map((r) => {
            const s = r.shadowRoot!;
            return [edge(words(s.querySelector(".main b")!)), edge(box(s.querySelector("af-switch")!.shadowRoot!.querySelector(".track")!).right)] as [number, number];
          }),
          resume: [...shadow.querySelectorAll(".notes af-button")].map((b) => [edge(box(b).left), edge(box(b).right)] as [number, number]),
        };
      },
      [fixture, width < 600 ? "narrow" : "wide"],
    );
  } finally {
    await page.close();
  }
}

describe("the rows of the slideshows page", () => {
  for (const width of [390, 1280]) {
    it(`start and end on the page edges at ${width} px`, async () => {
      const paused = await measure("default", width);
      expect(paused.shows.length).toBeGreaterThan(1);
      for (const row of paused.shows) expect(row).toEqual(paused.page);
      expect(paused.resume).toHaveLength(1);
      expect(paused.resume[0]![1]).toBe(paused.page[1]);
      if (width === 390) expect(paused.resume[0]![0]).toBe(paused.page[0]);

      const sleeping = await measure("sleepnacht", width);
      expect(sleeping.sleeps.length).toBeGreaterThan(0);
      for (const row of sleeping.sleeps) expect(row).toEqual(sleeping.page);
    });
  }
});
