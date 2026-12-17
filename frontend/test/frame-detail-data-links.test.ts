// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "vite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright";

/**
 * Every af-help text link has a 44 px hit area (a::after). This file renders the places where such a link stands beside
 * another control or link and measures that no two hit areas overlap, at 390 and 1440 px. Verdict per place (file:line
 * of the af-help in frontend/src at the time of writing):
 *  fixed: schedules/editor.ts:334 (.fix stacks the button and the link), frames/frame-detail.ts:1378 and :1379
 *         (.data-links); the settings storage card's two links are list rows of their own (no af-help text link)
 *  ruled out by the measurement below: frames/frame-detail.ts:1168 (the flow gap keeps the hit area out of the ticket
 *         card), schedules/day-line.ts:175, onboarding/onboarding-view.ts:1058 and :1090
 * The other af-help text links stand alone in an af-empty slot, a card footer or a paragraph of their own.
 *
 * The device data links of the frame detail and the download rows of the settings storage card, laid out in
 * Chromium from the real components: the real template renders in the real element tree (af-button, af-help,
 * af-disclosure) from the mock store, so reverting the template or the stylesheet fails here. Without a Chromium the
 * suite fails on purpose (run `npx playwright install chromium`): a silent skip would leave the links unguarded.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (f: string): string => join(root, "src", f).replace(/\\/g, "/");

/** Bundles the real views with the mock transport into one script for the page. */
async function bundle(): Promise<string> {
  const entry = `
    import { ContextProvider } from "@lit/context";
    import { sizeContext } from ${JSON.stringify(src("data/layout"))};
    import { buildFixture } from ${JSON.stringify(src("data/fixtures"))};
    import ${JSON.stringify(src("views/schedules/editor"))};
    import ${JSON.stringify(src("views/schedules/day-line"))};
    import ${JSON.stringify(src("views/onboarding/onboarding-view"))};
    import { createMockTransport } from ${JSON.stringify(src("data/mock"))};
    import { Store, storeContext } from ${JSON.stringify(src("data/store"))};
    import { tokenStyles } from ${JSON.stringify(src("styles/base"))};
    import ${JSON.stringify(src("views/frames/frame-detail"))};
    import ${JSON.stringify(src("views/schedules/settings-view"))};
    window.fixtureOf = (now) => buildFixture("default", now);
    window.mountView = async (tag, props) => {
      const store = new Store();
      await store.start(createMockTransport({ delayScale: 0 }));
      const host = document.createElement("div");
      new ContextProvider(host, { context: storeContext, initialValue: store });
      new ContextProvider(host, { context: sizeContext, initialValue: window.innerWidth < 600 ? "narrow" : "wide" });
      document.body.append(host);
      const el = document.createElement(tag);
      Object.assign(el, props?.(store) ?? {});
      if (tag === "af-schedule-editor") el.open = true;
      // the panel shell owns the tokens on its :host, so the views get them from a shadow host of their own
      const shell = host.attachShadow({ mode: "open" });
      shell.adoptedStyleSheets = [tokenStyles.styleSheet];
      shell.append(el);
      return el;
    };`;
  const id = "\0link-geometry-entry";
  const out = (await build({
    configFile: false,
    root,
    logLevel: "silent",
    define: { __LAB__: "true" },
    plugins: [{ name: "entry", resolveId: (s) => (s === "virtual:link-geometry" ? id : null), load: (s) => (s === id ? entry : null) }],
    build: { write: false, minify: false, target: "es2022", rollupOptions: { input: "virtual:link-geometry", output: { format: "iife", name: "linkGeometry" } } },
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
    throw new Error(`Chromium is required for the link geometry test, install it with "npx playwright install chromium": ${String(e)}`, { cause: e });
  }
}, 60_000);
afterAll(async () => {
  await browser?.close();
}, 60_000);

interface Box {
  top: number;
  bottom: number;
  height: number;
  hitTop: number;
  hitBottom: number;
}

/** Finds the element by walking the shadow roots, then reads each link's own box and its a::after hit area. */
async function measure(tag: string, rootSelector: string, props: string, open?: string): Promise<Box[]> {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  const errors: string[] = [];
  try {
    await page.setContent("<body></body>");
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.addScriptTag({ content: script });
    const boxes = await page.evaluate(
      async ({ tag, rootSelector, props, open }) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the lab bundle hangs its helpers on window untyped
        const w = window as any;
        const el = await w.mountView(tag, new Function("store", `return ${props}`));
        const find = (from: ParentNode, sel: string): Element | null => {
          const hit = from.querySelector(sel);
          if (hit) return hit;
          for (const n of from.querySelectorAll("*")) {
            const inner = n.shadowRoot && find(n.shadowRoot, sel);
            if (inner) return inner;
          }
          return null;
        };
        const until = async (f: () => unknown): Promise<void> => {
          for (let i = 0; i < 60 && !f(); i++) await new Promise((r) => setTimeout(r, 25));
          if (!f()) throw new Error(`never rendered: ${rootSelector}`);
        };
        await until(() => find(el.shadowRoot, rootSelector));
        if (open) (find(el.shadowRoot, open) as HTMLElement & { open: boolean }).open = true;
        await new Promise((r) => setTimeout(r, 300));
        const links = find(el.shadowRoot, rootSelector)!;
        return [...links.children].map((c) => {
          const r = c.getBoundingClientRect();
          const a = c.shadowRoot?.querySelector("a") ?? c;
          const after = getComputedStyle(a, "::after");
          const ar = a.getBoundingClientRect();
          const h = Math.max(ar.height, parseFloat(after.height) || 0);
          const mid = (ar.top + ar.bottom) / 2;
          return { top: r.top, bottom: r.bottom, height: r.height, hitTop: mid - h / 2, hitBottom: mid + h / 2 };
        });
      },
      { tag, rootSelector, props, open },
    );
    expect(errors, "page script errors").toEqual([]);
    return boxes;
  } finally {
    await page.close();
  }
}

function expectRows(boxes: Box[], count: number): void {
  expect(boxes).toHaveLength(count);
  for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(44);
  for (let i = 1; i < boxes.length; i++) {
    // the rows keep the text action gap (8 px) between them, so the 44 px hit areas of the links never overlap
    expect(boxes[i]!.top - boxes[i - 1]!.bottom).toBeGreaterThanOrEqual(8);
    expect(boxes[i]!.hitTop - boxes[i - 1]!.hitBottom).toBeGreaterThanOrEqual(8 - 0.5);
  }
}

describe("text links sit one per row, a touch target tall (real components in Chromium)", () => {
  it("frame detail device data: open in HA, guide and entities", async () => {
    const boxes = await measure("af-frame-detail", ".data-links", `({ deviceId: store.state.frames[0].info.device_id })`, ".data-disclosure");
    expectRows(boxes, 3);
  });
});

describe("the settings storage card ends in rows, not floating text lines (real components in Chromium)", () => {
  it("the two guide links are full rows like the row above them, edge to edge with a divider, at 320, 390 and 1440 px, the label wrapping instead of ending in an ellipsis", async () => {
    for (const width of [320, 390, 1440]) {
      const rows = await storageRows(width);
      expect(rows.links, "download and media browser").toHaveLength(2);
      for (const l of rows.links) {
        if (width > 320) expect(Math.abs(l.height - rows.above.height), "one row height like every other row (a hairline apart)").toBeLessThanOrEqual(1);
        expect(l.height).toBeGreaterThanOrEqual(56);
        expect(l.wraps, 'the label wraps instead of ending in an ellipsis at a narrow width (nowrap cut it to "Bibliothek im Medienbrowser öffn…" at 320)').toBe(true);
        expect(l.external, "opens a new tab").toBe(true);
        expect(l.arrow, "the trailing external arrow").toBe(true);
      }
      expect(rows.links[0]!.top - rows.above.bottom, "no hole between the row above and the first link").toBeLessThanOrEqual(1);
      expect(rows.links[1]!.top - rows.links[0]!.bottom, "the links follow each other").toBeLessThanOrEqual(1);
      expect(rows.links[0]!.divider, "a hairline above the first link").toBe(true);
      expect(rows.links[1]!.divider, "and above the second").toBe(true);
    }
  });
});

interface LinkRow {
  top: number;
  bottom: number;
  height: number;
  external: boolean;
  arrow: boolean;
  divider: boolean;
  /** The label may wrap (the default row is nowrap with an ellipsis; fonts differ between machines, so the rule is measured, not the cut). */
  wraps: boolean;
}

/** The last two rows of the settings storage card (the guide links) and the row right above them, measured in Chromium. */
async function storageRows(width: number): Promise<{ above: LinkRow; links: LinkRow[] }> {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors: string[] = [];
  try {
    await page.setContent("<body></body>");
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.addScriptTag({ content: script });
    const rows = await page.evaluate(async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the lab bundle hangs its helpers on window untyped
      const el = await (window as any).mountView("af-view-settings", () => ({}));
      for (let i = 0; i < 80 && !el.shadowRoot.querySelector(".side .group .rowx"); i++) await new Promise((r) => setTimeout(r, 25));
      await new Promise((r) => setTimeout(r, 400));
      const group = el.shadowRoot.querySelector(".side .group") as HTMLElement;
      const kids = [...group.children] as HTMLElement[];
      const read = (c: HTMLElement) => {
        const r = c.getBoundingClientRect();
        const a = c.shadowRoot?.querySelector("a");
        return {
          top: r.top,
          bottom: r.bottom,
          height: r.height,
          external: a?.getAttribute("target") === "_blank",
          arrow: !!c.querySelector('af-icon[slot="trailing"][name="external"]'),
          divider: parseFloat(getComputedStyle(c).borderTopWidth) > 0,
          wraps: ((t) => !!t && getComputedStyle(t).whiteSpace === "normal")(c.shadowRoot?.querySelector(".title")),
        };
      };
      return { above: read(kids.at(-3)!), links: kids.slice(-2).map(read) };
    });
    expect(errors, "page script errors").toEqual([]);
    return rows;
  } finally {
    await page.close();
  }
}

/** Page side: every visible af-help[text] hit area against the hit area of every other interactive element. */
const AUDIT = `
  const reach = (el) => [...el.getClientRects()].filter((r) => r.width > 0 && r.height > 0).map((r) => {
    const h = Math.max(r.height, 44), w = Math.max(r.width, 44), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
    return { left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2 };
  });
  const all = [];
  const walk = (root, owner) => {
    for (const n of root.querySelectorAll("*")) {
      if (n.matches("a, button, input, select, textarea, af-button, [tabindex]:not([tabindex='-1'])")) all.push({ n, owner, tag: n.localName + (n.className ? "." + n.className : "") });
      if (n.shadowRoot) walk(n.shadowRoot, n.localName === "af-help" ? n : owner);
    }
  };
  walk(document, null);
  // a sticky or fixed bar floats over every row in turn while the page scrolls; it is no neighbour in the layout
  const floats = (el) => {
    for (let n = el; n; n = n.parentElement ?? n.getRootNode().host) {
      const p = getComputedStyle(n).position;
      if (p === "sticky" || p === "fixed") return true;
    }
    return false;
  };
  for (let i = all.length - 1; i >= 0; i -= 1) if (!all[i].owner && floats(all[i].n)) all.splice(i, 1);
  const helps = all.filter((x) => x.owner && x.owner.hasAttribute("text"));
  const overlaps = [];
  for (const h of helps) {
    const mine = reach(h.n);
    for (const o of all) {
      if (o === h || o.owner === h.owner) continue;
      if (o.n.localName === "button" && o.n.getRootNode().host?.localName === "af-button") continue;
      for (const a of mine) for (const b of reach(o.n)) {
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (x > 0.5 && y > 0.5) overlaps.push(h.owner.getAttribute("topic") + " overlaps " + o.tag + " by " + x.toFixed(1) + "x" + y.toFixed(1));
      }
    }
  }
  return { topics: [...new Set(helps.map((x) => x.owner.getAttribute("topic")))], overlaps };
`;

interface Scenario {
  name: string;
  tag: string;
  /** Source of an expression over (store, fixtureOf) giving the element's properties; `prep` runs before it. */
  props: string;
  prep?: string;
  /** Selector that must render before the audit (found through the shadow roots). */
  ready: string;
  /** Selector of a disclosure to open first. */
  open?: string;
  /** Topics that must be on the page, so an empty audit cannot pass. */
  topics: string[];
  progress?: object;
  /** [above, below]: the link of `below` must keep its whole 44 px hit area under the box of `above` (stacked, not side by side). */
  stacked?: [string, string];
}

const NOW = Date.UTC(2026, 11, 10, 12);
const FINISHED = { later: false, finished: true };
const scenarios: Scenario[] = [
  {
    name: "editor over-budget fix: apply button and help link",
    tag: "af-schedule-editor",
    props: `(() => { const b = fixtureOf(${NOW}).bootstrap; return { frames: b.frames, places: b.places, ...(b.home ? { home: b.home } : {}), albums: b.albums, rotations: b.rotations, rotation: null, usage: { ...b.usage, used_today: 4999 }, deps: { preview: async () => ({ projected: 0, share: b.usage.share }), save: async (r) => r, cover: () => undefined } }; })()`,
    ready: ".fix af-help",
    stacked: [".fix af-button", ".fix af-help"],
    topics: ["help.schedules.overBudget"],
  },
  {
    name: "frame detail: help link under a ticket",
    tag: "af-frame-detail",
    prep: `const d = store.state.deliveries[0]; if (!d) throw new Error("the default fixture has no delivery"); store.state.deliveries = [{ ...d, device_id: store.state.frames[0].info.device_id, phase: "failed", error: "timeout", updated_at: new Date().toISOString() }];`,
    props: `({ deviceId: store.state.frames[0].info.device_id })`,
    ready: ".notices > af-help",
    stacked: [".notices af-ticket", ".notices > af-help"],
    topics: ["help.send.notShown"],
  },
  {
    name: "sleep day line: help link ends the third note",
    tag: "af-sleep-day-line",
    props: `({ mode: "plans", now: new Date(2026, 11, 10, 12, 0), rows: [{ deviceId: "d", name: "Bett", rests: [], names: [], runs: [{ start: 600, end: 900 }], ticks: [700], figure: { kind: "none" } }] })`,
    ready: "af-disclosure[variant='inline']",
    open: "af-disclosure[variant='inline']",
    topics: ["help.sleep.savings"],
  },
  {
    name: "onboarding automation: help link ends the examples intro",
    tag: "af-view-onboarding",
    props: `({})`,
    progress: { step: "automation", done: ["frames", "walls", "image"], ...FINISHED, finished: false },
    ready: ".examples",
    topics: ["help.automation"],
  },
  {
    name: "onboarding end: help link ends the lead",
    tag: "af-view-onboarding",
    props: `({})`,
    progress: { step: "done", done: ["frames", "walls", "image", "automation"], ...FINISHED },
    ready: ".end .lead",
    topics: ["help.onboarding"],
  },
  {
    name: "frame detail device data: open in HA, guide and entities",
    tag: "af-frame-detail",
    props: `({ deviceId: store.state.frames[0].info.device_id })`,
    ready: ".data-links",
    open: ".data-disclosure",
    topics: ["help.frame.deviceData", "help.automation.entities"],
  },
];

/** Renders the scenario at the width and returns the audit and every page script error. */
async function audit(sc: Scenario, width: number): Promise<{ topics: string[]; overlaps: string[]; stacked: number | null; errors: string[] }> {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  try {
    await page.route("http://localhost/", (r) => r.fulfill({ contentType: "text/html", body: "<body></body>" }));
    if (sc.progress) await page.addInitScript((p) => localStorage.setItem("artframe_studio.onboarding", JSON.stringify(p)), sc.progress);
    await page.clock.setFixedTime(NOW); // what is left of today decides what the budget line offers
    await page.goto("http://localhost/");
    await page.addScriptTag({ content: script });
    const result = await page.evaluate(
      async ({ sc, code }) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the lab bundle hangs its helpers on window untyped
        const w = window as any;
        const make = new Function("store", "fixtureOf", `${sc.prep ?? ""}; return ${sc.props}`);
        const el = await w.mountView(sc.tag, (store: unknown) => make(store, w.fixtureOf));
        const find = (from: ParentNode, sel: string): Element | null => {
          const hit = from.querySelector(sel);
          if (hit) return hit;
          for (const n of from.querySelectorAll("*")) {
            const inner = n.shadowRoot && find(n.shadowRoot, sel);
            if (inner) return inner;
          }
          return null;
        };
        for (let i = 0; i < 80 && !find(el.shadowRoot, sc.ready); i++) await new Promise((r) => setTimeout(r, 25));
        if (!find(el.shadowRoot, sc.ready)) throw new Error(`never rendered: ${sc.ready}`);
        if (sc.open) (find(el.shadowRoot, sc.open) as HTMLElement & { open: boolean }).open = true;
        await new Promise((r) => setTimeout(r, 400));
        const found = new Function(code)() as { topics: string[]; overlaps: string[] };
        let stacked: number | null = null;
        if (sc.stacked) {
          const above = find(el.shadowRoot, sc.stacked[0])!.getBoundingClientRect();
          const link = find(el.shadowRoot, sc.stacked[1])!.shadowRoot!.querySelector("a")!.getBoundingClientRect();
          stacked = (link.top + link.bottom) / 2 - Math.max(link.height, 44) / 2 - above.bottom;
        }
        return { ...found, stacked };
      },
      { sc, code: AUDIT },
    );
    return { ...result, errors };
  } catch (e) {
    throw new Error(`${String(e)}\npage errors: ${errors.join(" | ")}`, { cause: e });
  } finally {
    await page.close();
  }
}

describe("no af-help text link hit area overlaps a neighbouring control (real components in Chromium)", () => {
  for (const width of [390, 1440]) {
    for (const sc of scenarios) {
      it(`${sc.name} at ${width} px`, async () => {
        const r = await audit(sc, width);
        expect(r.errors, "page script errors").toEqual([]);
        for (const topic of sc.topics) expect(r.topics).toContain(topic);
        expect(r.overlaps).toEqual([]);
        if (sc.stacked) expect(r.stacked).toBeGreaterThanOrEqual(-0.5);
      });
    }
  }
});
