#!/usr/bin/env node
/* global $ -- the page's shortcut into the lab root's shadow tree, set by the bundle */
/**
 * Lab: the look of af-month and af-entity-picker on their own, without the panel around them. It bundles the two
 * components with esbuild into one page, mounts them on the design tokens (light and dark) and measures bounding boxes
 * at 320, 390, 768 and 1280 px with long German names, with the keyboard focus ring and under forced colours:
 *
 *   picker: the dialog title, the search field, the area headings, the icons and the state words stand on the sheet's
 *     inset on both sides; nothing runs past the dialog; the focus ring of a row is drawn inside the scroll area.
 *   month: today's underline and the day's bar keep a clear gap in every combination of today, own, other, skipped and
 *     added, and today moves no bar; the grid never runs wider than its box; the legend sample keeps its size beside a
 *     long label; the focus ring of a day is inside the scroll area; under forced colours the tones stay apart.
 *
 *   node lab/component-look.mjs [--out .lab-out/component-look] [--shots <dir>]
 *
 * Writes results.json to --out and exits 1 on any failed check. With --shots it also takes the pictures of the states
 * (light and dark theme, 1280 and 390 px) into that folder.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright";
import { measureDialog, measureFocusRing, measureMonth, setupPage } from "./component-look-measure.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "../src");
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] ?? "1"]] : acc), []));
const out = resolve(args.out ?? ".lab-out/component-look");
const shotsDir = args.shots ? resolve(args.shots) : null;
mkdirSync(out, { recursive: true });
if (shotsDir) mkdirSync(shotsDir, { recursive: true });

const WIDTHS = [320, 390, 768, 1280];
const TOL = 0.5;

/** The page's script: the two components on the tokens, plus a root element that carries them like the panel shell. */
async function bundle() {
  const inlineCss = {
    name: "inline-css",
    setup(b) {
      b.onResolve({ filter: /\?inline$/ }, (a) => ({ path: resolve(a.resolveDir, a.path.replace(/\?inline$/, "")), namespace: "inline" }));
      b.onLoad({ filter: /.*/, namespace: "inline" }, (a) => ({ contents: readFileSync(a.path, "utf8"), loader: "text" }));
    },
  };
  const entry = `
    import { LitElement, html } from "lit";
    import "${src}/components/af-month.ts";
    import "${src}/components/af-entity-picker.ts";
    import { baseStyles, tokenStyles } from "${src}/styles/base.ts";
    import { setLanguage } from "${src}/i18n/index.ts";
    setLanguage("de", "24");
    class LabRoot extends LitElement {
      static styles = [tokenStyles, baseStyles];
      render() { return html\`<div id="stage" style="overflow:auto"><af-month id="month"></af-month><af-entity-picker id="picker"></af-entity-picker></div>\`; }
    }
    customElements.define("lab-root", LabRoot);
    globalThis.$ = (sel) => document.querySelector("lab-root").shadowRoot.querySelector(sel);
  `;
  const res = await build({
    stdin: { contents: entry, resolveDir: src, loader: "ts" },
    bundle: true,
    write: false,
    format: "esm",
    target: "es2022",
    plugins: [inlineCss],
    loader: { ".json": "json" },
    tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } },
  });
  return res.outputFiles[0].text;
}

const CANDIDATES = [
  ["person.kim", "Kim Hoffmann-Schneider mit einem sehr langen Anzeigenamen im Haushalt", "Abstellraum neben dem ehemaligen Heizungskeller im Untergeschoss", "home", "zu Hause", "unterwegs"],
  ["person.alex", "Alex", "Wohnzimmer", "home", "zu Hause", "unterwegs"],
  ["schedule.arbeitszeit", "Arbeitszeit Montag bis Freitag mit Gleitzeitregelung", "Büro", "on", "aktiv", "inaktiv"],
  ["binary_sensor.fenster", "Fenster Küche", "Küche", "on", "offen", "zu"],
  ["input_boolean.gaeste", "Gästemodus", "Abstellraum neben dem ehemaligen Heizungskeller im Untergeschoss", "off", "an", "aus"],
  ["switch.stehlampe", "Stehlampe", null, "off", "an", "aus"],
  ["switch.fernseher", "Fernseher", null, "on", "an", "aus"],
  ["binary_sensor.haustuer", "Haustür geöffnet oder angelehnt", "Flur", "off", "offen", "geschlossen"],
  ["input_boolean.urlaub", "Urlaubsmodus", "Flur", "off", "an", "aus"],
  ["input_boolean.kinder", "Kinder im Haus", "Kinderzimmer", "on", "an", "aus"],
  ["schedule.muell", "Müllabfuhr", "Garten", "off", "aktiv", "inaktiv"],
  ["binary_sensor.bewegung", "Bewegungsmelder Garage", "Garage", "off", "Bewegung", "ruhig"],
].map(([entity_id, name, area, state, on_label, off_label]) => ({ entity_id, name, area, state, on_label, off_label }));

const LEGEND = { own: "Dieser Zeitplan mit einem sehr langen Namen für die Wohnzimmerwand", other: "Andere Zeitpläne", skipped: "Ausgelassen" };

/** Sixteen days: every combination of own, other, skipped and added. The bars are laid side by side, never over one another. */
function monthDays() {
  return Array.from({ length: 16 }, (_, i) => {
    const d = i + 1;
    const flags = { own: !!(i & 1), other: !!(i & 2), skipped: !!(i & 4), added: !!(i & 8) };
    const tones = ["own", "other", "skipped"].filter((tone) => flags[tone]);
    const span = 1440 / Math.max(tones.length, 1);
    return {
      date: `2026-12-${String(d).padStart(2, "0")}`,
      bars: tones.map((tone, k) => ({ from: k * span, to: (k + 1) * span, tone })),
      added: flags.added,
      label: `Tag ${d}`,
    };
  });
}

const html = (dark) => `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>html,body{margin:0;background:${dark ? "#111" : "#fafafa"}}body{font-family:system-ui,sans-serif}</style></head>
<body><lab-root ${dark ? "dark" : ""} style="display:block;min-height:100vh;box-sizing:border-box;padding:16px;color:${dark ? "#f2f2f2" : "#111"}"></lab-root></body></html>`;

const failures = [];
const results = [];
const record = (what, ok, got, wanted) => {
  results.push({ what, ok: !!ok, got, ...(wanted === undefined ? {} : { wanted }) });
  if (!ok) failures.push(`${what}: got ${JSON.stringify(got)}${wanted === undefined ? "" : `, wanted ${JSON.stringify(wanted)}`}`);
};

async function monthChecks(page, tag, picture) {
  const m = await page.evaluate(measureMonth);
  if (picture) await shoot(page, picture);
  const wanted = m.space2;
  const closest = m.rows.filter((r) => r.today).reduce((a, r) => (r.gap < a.gap ? r : a), { gap: Infinity });
  record(`${tag} month: today's underline keeps at least ${wanted}px from the bar in every combination`, closest.gap >= wanted - TOL, `${closest.gap}px on day ${closest.d}`, `>= ${wanted}px`);
  record(
    `${tag} month: today's underline is ${m.rows[0].underlineW}px, not thicker than the bar`,
    m.rows.every((r) => !r.today || r.underlineW <= 2),
    m.rows.find((r) => r.today)?.underlineW,
    "<= 2",
  );
  const moved = m.rows.filter((r) => r.today && Math.abs(r.trackTop - m.rows.find((o) => o.d === r.d && !o.today).trackTop) > TOL).map((r) => r.d);
  record(`${tag} month: today moves no bar`, moved.length === 0, moved, []);
  record(
    `${tag} month: every bar lies in its track and the track in its day`,
    m.rows.every((r) => r.inside && r.trackInDay),
    m.rows.filter((r) => !r.inside || !r.trackInDay).map((r) => r.d),
    [],
  );
  record(`${tag} month: the grid stays inside its box`, m.overflow <= TOL && m.over <= TOL, { overflow: m.overflow, over: m.over }, "no overflow");
  record(`${tag} month: the legend sample keeps its width beside a long label`, Math.abs(m.sample - m.sampleWanted) <= TOL, m.sample, m.sampleWanted);
  for (const [side, date] of [
    ["Monday", "2026-12-14"],
    ["Sunday", "2026-12-20"],
  ]) {
    const ring = await page.evaluate(measureFocusRing, `day:${date}`);
    record(`${tag} month: a keyboard focused ${side} draws a ring that no scroll area clips`, ring.outline !== "none" && ring.width >= 2 && ring.cut.length === 0, ring, "visible ring, nothing cut");
  }
}

/** The open dialog has finished its opening motion. */
const settled = (page) =>
  page.waitForFunction(() => {
    const panel = $("#picker")?.shadowRoot?.querySelector("af-sheet")?.shadowRoot?.querySelector(".panel");
    return !!panel && panel.getAnimations().length === 0 && panel.getBoundingClientRect().height > 0;
  });

async function pickerChecks(page, tag, picture) {
  await page.evaluate(() => $("#picker").shadowRoot.querySelector(".trigger af-list-item").shadowRoot.querySelector(".row").click());
  await settled(page);
  if (picture) await shoot(page, picture);
  const d = await page.evaluate(measureDialog);
  const left = d.panel.left + d.inset;
  const right = d.panel.right - d.inset;
  const near = (a, b) => Math.abs(a - b) <= TOL;
  record(`${tag} picker: the dialog title starts ${d.inset}px inside the dialog`, near(d.title, left), d.title - d.panel.left, d.inset);
  record(`${tag} picker: the search field starts on the title's edge`, near(d.field.left, d.title), d.field.left, d.title);
  record(`${tag} picker: the search field ends on the dialog's content edge`, near(d.field.right, right), d.field.right, right);
  record(
    `${tag} picker: the area headings start on the title's edge`,
    d.areas.every((a) => near(a, d.title)),
    d.areas,
    d.title,
  );
  record(
    `${tag} picker: the row icons start on the title's edge`,
    d.icons.every((a) => near(a, d.title)),
    [...new Set(d.icons)],
    d.title,
  );
  record(
    `${tag} picker: the state words end on the dialog's content edge`,
    d.metas.every((a) => a <= right + TOL),
    Math.max(...d.metas),
    `<= ${right}`,
  );
  record(
    `${tag} picker: the rows run from dialog edge to dialog edge`,
    d.rows.every(([l, r]) => near(l, d.panel.left) && near(r, d.panel.right)),
    d.rows[0],
    [d.panel.left, d.panel.right],
  );
  record(`${tag} picker: the dialog stays inside the screen`, d.panel.left >= 0 && d.panel.right <= d.viewport + TOL && d.overflowX <= TOL, { panel: d.panel, overflowX: d.overflowX }, "inside");
  const ring = await page.evaluate(measureFocusRing, "row");
  record(`${tag} picker: a keyboard focused row draws a ring that no scroll area clips`, ring.outline !== "none" && ring.width >= 2 && ring.cut.length === 0, ring, "visible ring, nothing cut");
}

async function forcedColoursChecks(browser, js) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, forcedColors: "active", colorScheme: "light" });
  const page = await ctx.newPage();
  try {
    await page.setContent(html(false));
    await page.addScriptTag({ type: "module", content: js });
    await page.waitForFunction(() => globalThis.$?.("#month"));
    await page.evaluate(setupPage, [monthDays(), LEGEND, CANDIDATES]);
    await page.evaluate(() => ($("#stage").style.width = "358px"));
    await page.waitForTimeout(200);
    await shoot(page, "month-forced-colors-390.png");
    const tones = await page.evaluate(() => {
      const m = $("#month");
      const paint = (cls) => {
        const el = m.shadowRoot.querySelector(`.track .${cls}`);
        const cs = getComputedStyle(el);
        return { fill: cs.backgroundColor, edge: cs.borderTopColor, edgeW: cs.borderTopWidth, h: el.getBoundingClientRect().height };
      };
      const canvas = getComputedStyle(document.body).backgroundColor;
      const day = m.shadowRoot.querySelector('[data-date="2026-12-16"] .num');
      return {
        canvas,
        own: paint("own"),
        other: paint("other"),
        skipped: paint("skipped"),
        today: getComputedStyle(day).borderBottomColor,
        todayW: getComputedStyle(day).borderBottomWidth,
        plainW: getComputedStyle(m.shadowRoot.querySelector('[data-date="2026-12-15"] .num')).borderBottomWidth,
      };
    });
    record("forced colours month: an own bar is painted, not the canvas", tones.own.fill !== tones.canvas, tones.own.fill, `not ${tones.canvas}`);
    record("forced colours month: an other bar is painted, not the canvas", tones.other.fill !== tones.canvas, tones.other.fill, `not ${tones.canvas}`);
    record("forced colours month: own and other differ in more than a hue", tones.own.fill !== tones.other.fill, [tones.own.fill, tones.other.fill], "different");
    record("forced colours month: a skipped bar keeps an outline", tones.skipped.edgeW !== "0px" && tones.skipped.edge !== tones.canvas, tones.skipped, "an edge");
    // a transparent border is painted in forced colours, so only today may have a border at all
    record("forced colours month: only today has an underline", tones.todayW === "2px" && tones.plainW === "0px", [tones.todayW, tones.plainW], ["2px", "0px"]);
    await page.evaluate(() => $("#picker").shadowRoot.querySelector(".trigger af-list-item").shadowRoot.querySelector(".row").click());
    await settled(page);
    await shoot(page, "picker-dialog-forced-colors-390.png");
    const rule = await page.evaluate(() => {
      const row = $("#picker").shadowRoot.querySelector("af-list-item[selected]").shadowRoot.querySelector(".row");
      const before = getComputedStyle(row, "::before");
      return { fill: before.backgroundColor, opacity: before.opacity, canvas: getComputedStyle(document.body).backgroundColor };
    });
    record("forced colours picker: the rule of the chosen row is painted", rule.fill !== rule.canvas && rule.opacity === "1", rule, "a fill that is not the canvas");
    const ring = await page.evaluate(measureFocusRing, "row");
    record("forced colours picker: a keyboard focused row keeps its ring", ring.outline !== "none" && ring.width >= 2, ring, "visible ring");
  } finally {
    await ctx.close();
  }
}

/** A picture of one state: the element and what it shows. */
async function shoot(page, name, clip) {
  if (!shotsDir) return;
  await page.screenshot({ path: join(shotsDir, name), ...(clip ? { clip } : {}) });
}

async function run() {
  const js = await bundle();
  const browser = await chromium.launch();
  try {
    for (const dark of [false, true]) {
      for (const width of WIDTHS) {
        const tag = `${dark ? "dark" : "light"} ${width}px`;
        const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: dark ? "dark" : "light" });
        const page = await ctx.newPage();
        try {
          await page.setContent(html(dark));
          await page.addScriptTag({ type: "module", content: js });
          await page.waitForFunction(() => globalThis.$?.("#month") && customElements.get("af-entity-picker"));
          await page.evaluate(setupPage, [monthDays(), LEGEND, CANDIDATES]);
          await page.evaluate((w) => ($("#stage").style.width = `${w - 32}px`), width);
          await page.waitForTimeout(200);
          const shown = width === 1280 || width === 390;
          const theme = dark ? "dark-" : "";
          await monthChecks(page, tag, shown && `${theme}month-${width}.png`);
          await pickerChecks(page, tag, shown && `${theme}picker-dialog-${width}.png`);
        } finally {
          await ctx.close();
        }
      }
    }
    await forcedColoursChecks(browser, js);
  } finally {
    await browser.close();
  }
  writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
  const passed = results.filter((r) => r.ok).length;
  console.log(`${passed} of ${results.length} checks passed`);
  for (const f of failures) console.log(`FAIL ${f}`);
  process.exit(failures.length ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
