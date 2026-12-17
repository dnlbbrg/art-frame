#!/usr/bin/env node
/**
 * Lab: the "Senden" dialog opened from the library, from mock fixtures only. Shoots six states at 1440x900 and
 * 390x844, light German and dark English, and asserts per shot:
 *   - the dialog panel lies fully inside the viewport,
 *   - no element of the dialog runs out of the panel sideways (and none out of it vertically while the body does not scroll),
 *   - no horizontal scroll on the page or in the dialog body,
 *   - the primary button says what the state needs.
 *
 *   npm run build:lab && node lab/send-dialog.mjs --port 5381 --out <dir>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { SHEETS } from "./sheet-cases.mjs";
import { startServer } from "./lab-common.mjs";
import { stateUrl } from "./state-url.mjs";

const arg = (n, d) => (process.argv.indexOf(`--${n}`) > 0 ? process.argv[process.argv.indexOf(`--${n}`) + 1] : d);
const port = Number(arg("port", 5381));
const out = resolve(arg("out", ".lab-out/send-dialog"));
mkdirSync(out, { recursive: true });

const open = SHEETS.find((s) => s.name === "lib-send").open;

/** In the page: the lib-send element and what a person needs to drive it. */
const IN_PAGE = {
  prepare: ([pictures]) => {
    const all = (root, acc = []) => {
      for (const el of root.querySelectorAll("*")) {
        acc.push(el);
        if (el.shadowRoot) all(el.shadowRoot, acc);
      }
      return acc;
    };
    const send = all(document.querySelector("artframe-studio-panel").shadowRoot).find((e) => e.localName === "lib-send");
    // the pictures of the library tiles; a landscape one first, the dialog gets these instead of the opened tile's picture
    const library = all(document.querySelector("artframe-studio-panel").shadowRoot)
      .filter((e) => e.localName === "af-thumb" && e.image)
      .map((e) => e.image);
    const landscape = library.filter((i) => i.width > i.height);
    const rest = library.filter((i) => !landscape.includes(i));
    send.images = [...landscape, ...rest].slice(0, pictures);
    send.requestUpdate();
    return send.images.length;
  },
  /** Centre of the row (n-th frame row) or of a labelled control. */
  rowAt: (n) => {
    const all = (root, acc = []) => {
      for (const el of root.querySelectorAll("*")) {
        acc.push(el);
        if (el.shadowRoot) all(el.shadowRoot, acc);
      }
      return acc;
    };
    const send = all(document.querySelector("artframe-studio-panel").shadowRoot).find((e) => e.localName === "lib-send");
    const row = send.shadowRoot.querySelectorAll("af-list-item")[n];
    if (!row) return null;
    row.scrollIntoView({ block: "nearest" });
    const r = row.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  },
  /** Frames by portrait first: the row indexes of portrait then landscape frames. */
  order: () => {
    const all = (root, acc = []) => {
      for (const el of root.querySelectorAll("*")) {
        acc.push(el);
        if (el.shadowRoot) all(el.shadowRoot, acc);
      }
      return acc;
    };
    const send = all(document.querySelector("artframe-studio-panel").shadowRoot).find((e) => e.localName === "lib-send");
    const frames = send.store.value.state.frames;
    return [...send.shadowRoot.querySelectorAll("af-list-item")].map((row) => {
      const f = frames.find((x) => x.info.device_id === row.getAttribute("data-id"));
      return f.info.mounting === 90 || f.info.mounting === 270 ? "landscape" : "portrait";
    });
  },
  /** Centre of a segmented option or a checkbox (its host, whose text is the label), by its text. */
  controlAt: (text) => {
    const all = (root, acc = []) => {
      for (const el of root.querySelectorAll("*")) {
        acc.push(el);
        if (el.shadowRoot) all(el.shadowRoot, acc);
      }
      return acc;
    };
    const send = all(document.querySelector("artframe-studio-panel").shadowRoot).find((e) => e.localName === "lib-send");
    const hit = all(send.shadowRoot).find(
      (e) =>
        (e.localName === "button" || e.localName === "af-checkbox" || e.getAttribute("role") === "radio" || e.getAttribute("role") === "switch") &&
        (e.textContent ?? "").trim().startsWith(text) &&
        e.checkVisibility(),
    );
    if (!hit) return null;
    hit.scrollIntoView({ block: "nearest" });
    const r = hit.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  },
  measure: () => {
    const all = (root, acc = []) => {
      for (const el of root.querySelectorAll("*")) {
        acc.push(el);
        if (el.shadowRoot) all(el.shadowRoot, acc);
      }
      return acc;
    };
    const panelRoot = document.querySelector("artframe-studio-panel").shadowRoot;
    const send = all(panelRoot).find((e) => e.localName === "lib-send");
    const dialog = send.shadowRoot.querySelector("af-dialog");
    const panel = dialog.shadowRoot.querySelector(".panel");
    const body = dialog.shadowRoot.querySelector(".body");
    const p = panel.getBoundingClientRect();
    // the dialog's own layer and scrim are its shell; its content is what lib-send and the components in it draw
    const shell = new Set(all(dialog.shadowRoot));
    const inside = all(send.shadowRoot)
      .filter((e) => !shell.has(e))
      .filter((e) => e.checkVisibility() && !["style", "slot", "img"].includes(e.localName));
    const scrolls = body.scrollHeight > body.clientHeight + 1;
    const out = [];
    for (const e of inside) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const side = r.left < p.left - 1 || r.right > p.right + 1;
      const vertical = !scrolls && (r.top < p.top - 1 || r.bottom > p.bottom + 1);
      if (side || vertical) out.push(`${e.localName}.${e.className}`.slice(0, 60));
    }
    const button = send.shadowRoot.querySelector("af-button[variant=primary]");
    return {
      panel: { l: p.left, t: p.top, r: p.right, b: p.bottom },
      viewport: { w: innerWidth, h: innerHeight },
      outside: [...new Set(out)],
      pageScrollsX: document.documentElement.scrollWidth > innerWidth + 1,
      bodyScrollsX: body.scrollWidth > body.clientWidth + 1,
      bodyScrollsY: scrolls,
      label: (button.textContent ?? "").trim(),
      disabled: button.hasAttribute("disabled"),
    };
  },
};

const failures = [];
const results = [];

async function runConfig(browser, { width, height, dark, lang }) {
  const text =
    lang === "de"
      ? { fit: "Einpassen", send: "Senden", one: (n) => `An ${n} senden`, many: (n) => `An ${n} Rahmen senden` }
      : { fit: "Fit", send: "Send", one: (n) => `Send to ${n}`, many: (n) => `Send to ${n} frames` };
  const states = [
    { name: "nothing", pictures: 1, steps: [], expect: () => text.send },
    { name: "one-portrait-fill", pictures: 1, steps: [{ pick: "portrait", n: 1 }], expect: (names) => text.one(names[0]) },
    { name: "one-portrait-fit", pictures: 1, steps: [{ pick: "portrait", n: 1 }, { control: text.fit }], expect: (names) => text.one(names[0]) },
    { name: "three-frames", pictures: 1, steps: [{ pick: "any", n: 3 }], expect: () => text.many(3) },
    { name: "temporary", pictures: 1, steps: [{ pick: "portrait", n: 1 }, { control: lang === "de" ? "Nur vorübergehend" : "Only for a while" }], expect: (names) => text.one(names[0]) },
    { name: "three-pictures", pictures: 3, steps: [{ pick: "any", n: 3 }], expect: () => text.many(3) },
  ];
  for (const state of states) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce", locale: lang === "de" ? "de-DE" : "en-US" });
    const tag = `send-${width}-${dark ? "dark" : "light"}-${lang}-${state.name}`;
    try {
      await page.goto(stateUrl(port, { fixture: "default", route: "library", dark, lang }), { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(800);
      if (!(await open(page))) throw new Error("could not open lib-send");
      await page.waitForTimeout(700);
      await page.evaluate(IN_PAGE.prepare, [state.pictures]);
      await page.waitForTimeout(300);
      const kinds = await page.evaluate(IN_PAGE.order);
      const picked = [];
      for (const step of state.steps) {
        if (step.pick) {
          const rows = kinds.map((k, i) => ({ k, i })).filter((r) => step.pick === "any" || r.k === step.pick);
          for (const r of rows.slice(0, step.n)) {
            const at = await page.evaluate(IN_PAGE.rowAt, r.i);
            await page.mouse.click(at.x, at.y);
            picked.push(r.i);
            await page.waitForTimeout(150);
          }
        } else {
          const at = await page.evaluate(IN_PAGE.controlAt, step.control);
          if (!at) throw new Error(`no control "${step.control}"`);
          await page.mouse.click(at.x, at.y);
          await page.waitForTimeout(150);
        }
      }
      await page.mouse.move(width - 1, 0);
      await page.waitForTimeout(500);
      const names = await page.evaluate((idx) => {
        const all = (root, acc = []) => {
          for (const el of root.querySelectorAll("*")) {
            acc.push(el);
            if (el.shadowRoot) all(el.shadowRoot, acc);
          }
          return acc;
        };
        const send = all(document.querySelector("artframe-studio-panel").shadowRoot).find((e) => e.localName === "lib-send");
        return idx.map((i) =>
          [...send.shadowRoot.querySelectorAll("af-list-item")[i].childNodes]
            .filter((n) => n.nodeType === 3)
            .map((n) => n.textContent)
            .join("")
            .trim(),
        );
      }, picked);
      const m = await page.evaluate(IN_PAGE.measure);
      const fails = [];
      const { panel: p, viewport: v } = m;
      if (p.l < 0 || p.t < 0 || p.r > v.w + 0.5 || p.b > v.h + 0.5) fails.push(`dialog leaves the viewport ${JSON.stringify(p)}`);
      if (m.outside.length) fails.push(`outside the dialog: ${m.outside.join(", ")}`);
      if (m.pageScrollsX || m.bodyScrollsX) fails.push("horizontal scroll");
      const want = state.expect(names);
      if (m.label !== want) fails.push(`button says "${m.label}", wanted "${want}"`);
      if (state.name === "nothing" && !m.disabled) fails.push("the send button is enabled with nothing chosen");
      await page.screenshot({ path: join(out, `${tag}.png`) });
      results.push({ tag, fails, measured: m });
      if (fails.length) failures.push(...fails.map((f) => `${tag}: ${f}`));
      console.log(`${fails.length ? "FAIL" : "ok  "} ${tag}${m.bodyScrollsY ? " (body scrolls)" : ""}${fails.length ? "\n  " + fails.join("\n  ") : ""}`);
    } catch (err) {
      failures.push(`${tag}: ${err.message}`);
      console.log(`FAIL ${tag}: ${err.message}`);
      await page.screenshot({ path: join(out, `${tag}-error.png`) }).catch(() => {});
    } finally {
      await page.close();
    }
  }
}

const server = await startServer(port);
let browser;
try {
  browser = await chromium.launch();
  for (const size of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    for (const mode of [
      { dark: false, lang: "de" },
      { dark: true, lang: "en" },
    ])
      await runConfig(browser, { ...size, ...mode });
  }
} finally {
  await browser?.close();
  server.close();
}
writeFileSync(join(out, "results.json"), JSON.stringify({ failures, results }, null, 2));
console.log(failures.length ? `${failures.length} failure(s)` : "all ok");
process.exit(failures.length ? 1 : 0);
