#!/usr/bin/env node
/**
 * Gate "help-inline": every guide text link ("Mehr dazu ↗", af-help text) follows its sentence inline and is exactly
 * as large as it. In a rendered page it finds each visible af-help[text] through all shadow roots and measures:
 *   - the sentence it belongs to: the parent of the slot it is assigned to (af-empty's p.text, .sentence, p.closing),
 *     else its own parent element. Never a heading, never missing;
 *   - font size, family, weight and line height of the link and of its label against that sentence (computed style);
 *   - host and anchor are inline (no block of their own), the label is one line;
 *   - placement "inline" (words before it): the label starts on the line of the last of those words, unless that line
 *     has no room for it; placement "closing-line" (nothing before it, as after af-empty's causes list or the activity
 *     steps): the link stands on the first line of its own paragraph, directly under the block before it (a gap of at
 *     most two lines);
 *   - a text link that is a child of af-empty is assigned to its help slot;
 *   - new tab, external mark, accessible name (visible words first, then the topic) and a focus ring on keyboard focus.
 * A value that cannot be read is a failure (no field of a record may be null), so no check passes without running.
 *
 * look-gate runs it without a page: then it judges the source (every text link inside an af-empty carries
 * slot="help", no stylesheet outside af-help sets an af-help's display).
 *
 *   npm run lab:help -- --port <free port> --out <dir>      (after npm run build:lab, or with LAB_BUNDLE)
 *
 * opens the views that show one (slideshows, sleep, library, frames, activity, wall, the shell's failed and not set up
 * statements, an open activity row and the onboarding) at 390x844 and 1440x900, light and dark, de and en, and writes
 * a PNG per shot (scrolled to the state's link) and results.json.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Runs in the page: one record per visible text guide link (window.__helpLinks keeps them for focusedLink). */
export function measure() {
  const links = [];
  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      if (el.localName === "af-help" && el.hasAttribute("text")) links.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(document.querySelector("artframe-studio-panel").shadowRoot);
  const style = (el) => {
    if (!el) return null;
    const s = getComputedStyle(el);
    return { size: s.fontSize, family: s.fontFamily, weight: s.fontWeight, lineHeight: s.lineHeight };
  };
  // the boxes of the words only (the icon sits on the middle of the line, its box starts higher)
  const rects = (node) =>
    [...node.childNodes]
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .flatMap((n) => {
        const range = document.createRange();
        range.selectNodeContents(n);
        return [...range.getClientRects()].filter((r) => r.width > 0);
      });
  const inline = (el) => /^inline/.test(getComputedStyle(el).display);
  const tag = (el) => (el ? `${el.localName}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : ""}` : null);
  window.__helpLinks = links.filter((help) => help.shadowRoot?.querySelector("a")?.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  return window.__helpLinks.map((help) => {
    const a = help.shadowRoot.querySelector("a");
    const label = a.querySelector(".label");
    const marker = help.assignedSlot ?? help;
    const sentence = marker.parentElement ?? marker.getRootNode().host ?? null;
    // the words of the sentence in front of the link, in rendered order
    // (from the last block in front of it: a link under a list or a row of blocks starts its own line)
    let lead = null;
    if (sentence?.contains(marker)) {
      let start = marker;
      while (start.previousSibling && !(start.previousSibling.nodeType === Node.ELEMENT_NODE && !inline(start.previousSibling))) start = start.previousSibling;
      const range = document.createRange();
      range.setStartBefore(start);
      range.setEndBefore(marker);
      lead = { text: range.toString().replace(/\s+/g, " ").trim(), rects: [...range.getClientRects()].filter((r) => r.width > 0) };
    }
    const first = label ? (rects(label)[0] ?? label.getBoundingClientRect()) : null;
    const box = sentence?.getBoundingClientRect() ?? null;
    const lineHeightPx = parseFloat(getComputedStyle(a).lineHeight) || null;
    const empty = help.parentElement?.localName === "af-empty" ? help.parentElement : null;
    const record = {
      topic: help.getAttribute("topic"),
      words: label?.textContent.trim() ?? null,
      name: (a.getAttribute("aria-label") ?? a.textContent).replace(/\s+/g, " ").trim(),
      sentenceTag: tag(sentence),
      placement: lead === null ? null : lead.text ? "inline" : "closing-line",
      link: style(a),
      label: style(label),
      sentence: style(sentence),
      hostDisplay: getComputedStyle(help).display,
      anchorDisplay: getComputedStyle(a).display,
      labelLines: label ? new Set(rects(label).map((r) => Math.round(r.top))).size : null,
      linkTop: first ? Math.round(first.top) : null,
      labelWidth: label ? Math.round(label.getBoundingClientRect().width) : null,
      lineHeightPx,
      inEmptyUnslotted: empty ? help.assignedSlot?.name !== "help" : false,
      newTab: a.target === "_blank",
      externalMark: !!a.querySelector("af-icon[name=external]"),
    };
    if (record.placement === "inline") {
      // the label starts on the line of the last word before it, or wraps because that line has no room for it
      const last = lead.rects.at(-1) ?? null;
      const pad = parseFloat(getComputedStyle(sentence).paddingInlineEnd) || 0;
      record.sentenceText = lead.text;
      record.leadLastTop = last ? Math.round(last.top) : null;
      record.roomOnLeadLine = last && box ? Math.round(box.right - pad - last.right) : null;
    } else if (record.placement === "closing-line") {
      // nothing before it in its paragraph: the paragraph sits right under the block before it (a list, the step columns)
      const prev = sentence.previousElementSibling;
      const below = prev?.getBoundingClientRect() ?? null;
      record.prevBlockTag = tag(prev);
      record.gapAbove = below && box ? Math.round(box.top - below.bottom) : null;
      record.linkOffsetInParagraph = first && box ? Math.round(first.top - box.top) : null;
    }
    return record;
  });
}

/** Runs in the page: which link of the last measure() has the focus (-1 for none) and whether it shows a ring. */
export function focusedLink() {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  const i = window.__helpLinks.findIndex((help) => help.shadowRoot.querySelector("a") === el);
  if (i < 0) return { i, ring: false };
  const s = getComputedStyle(el);
  return { i, ring: el.matches(":focus-visible") && (s.outlineStyle !== "none" || s.boxShadow !== "none") };
}

/** Tabs through the page until every measured link had the focus, and notes its ring on each record. */
export async function focusRings(page, records) {
  for (const r of records) r.focusRing = false;
  for (let n = 0, seen = 0; n < 400 && seen < records.length; n++) {
    await page.keyboard.press("Tab");
    const { i, ring } = await page.evaluate(focusedLink);
    if (i >= 0 && records[i].focusRing === false) [records[i].focusRing, seen] = [ring, seen + 1];
  }
}

/** The failures of one link record; any value that was not read fails. */
export function judge(r) {
  const fails = [];
  const need = (ok, what) => ok || fails.push(what);
  for (const [k, v] of Object.entries(r)) need(v !== null && v !== undefined, `${k} not read`);
  need(!/^h[1-6]\b/.test(r.sentenceTag ?? ""), `sentence is ${r.sentenceTag}`);
  for (const k of ["size", "family", "weight", "lineHeight"]) {
    need(!!r.link?.[k] && r.link[k] === r.sentence?.[k], `link ${k} ${r.link?.[k]} vs sentence ${r.sentence?.[k]}`);
    need(!!r.label?.[k] && r.label[k] === r.sentence?.[k], `label ${k} ${r.label?.[k]} vs sentence ${r.sentence?.[k]}`);
  }
  need(r.hostDisplay === "inline", `host display ${r.hostDisplay}`);
  need(r.anchorDisplay === "inline", `anchor display ${r.anchorDisplay}`);
  need(r.labelLines === 1, `label over ${r.labelLines} lines`);
  if (r.placement === "inline") {
    const sameLine = Math.abs(r.linkTop - r.leadLastTop) < r.lineHeightPx / 2;
    need(sameLine || r.roomOnLeadLine < r.labelWidth, `link on its own line (${r.linkTop - r.leadLastTop}px under the sentence, ${r.roomOnLeadLine}px room left)`);
  } else if (r.placement === "closing-line") {
    need(r.linkOffsetInParagraph >= 0 && r.linkOffsetInParagraph < r.lineHeightPx, `link ${r.linkOffsetInParagraph}px into its paragraph, not on its first line`);
    need(r.gapAbove >= 0 && r.gapAbove <= 2 * r.lineHeightPx, `closing line ${r.gapAbove}px under ${r.prevBlockTag}`);
  }
  need(!r.inEmptyUnslotted, "text link in af-empty outside the help slot");
  need(r.newTab, "no new tab");
  need(r.externalMark, "no external mark");
  need(!!r.words && r.name.startsWith(r.words) && r.name.length > r.words.length + 2, `accessible name "${r.name}"`);
  need(r.focusRing, "no focus ring");
  return fails;
}

// what judge() asserts on every link; a link's `fails` lists the ones it broke
export const ASSERTIONS = [
  "every measured field was read (no null)",
  "sentence found and not a heading",
  "link and label font size, family, weight and line height equal the sentence's",
  "host and anchor display inline, label on one line",
  "inline: label starts on the line of the last word before it, or that line has no room for it",
  "closing-line: link on the first line of its own paragraph, at most two lines under the block before it",
  "in af-empty only through the help slot",
  "new tab, external mark, accessible name with the visible words first, focus ring on Tab",
];

/** Without a page: the source keeps the rule (text links in an af-empty go through its help slot, nothing restyles af-help's display). */
export function checkSource(srcDir) {
  const fails = [];
  const files = readdirSync(srcDir, { recursive: true }).filter((f) => f.endsWith(".ts"));
  for (const f of files) {
    const src = readFileSync(join(srcDir, f), "utf8");
    for (const m of src.matchAll(/<af-empty[\s\S]*?<\/af-empty>/g))
      for (const help of m[0].matchAll(/<af-help\b[^>]*>/g)) if (/\stext\b/.test(help[0]) && !/slot="help"/.test(help[0])) fails.push(`${f}: ${help[0]} inside af-empty without slot="help"`);
    if (f.endsWith("af-help.ts")) continue;
    for (const m of src.matchAll(/([^{};`]*\baf-help\b[^{};`]*)\{([^}]*)\}/g)) if (/(^|[\s;])display\s*:/.test(m[2])) fails.push(`${f}: "${m[1].trim()}" sets an af-help's display`);
  }
  return fails;
}

export default {
  name: "help-inline",
  async run(page, ctx) {
    const fails = checkSource(ctx?.srcDir ?? fileURLToPath(new URL("../../src", import.meta.url)));
    if (!page) return fails;
    const records = await page.evaluate(measure);
    await focusRings(page, records);
    for (const r of records) fails.push(...judge(r).map((f) => `${r.sentenceTag}: ${f}`));
    return fails;
  },
};

// ---------- command line: the views with a text guide link, with screenshots and results.json ----------
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { mkdirSync, writeFileSync } = await import("node:fs");
  const { chromium } = await import("playwright");
  const { shoot, startServer } = await import("../lab-common.mjs");
  const { stateUrl } = await import("../state-url.mjs");
  const firstrunStates = (await import("../states-firstrun.mjs")).default;

  const args = Object.fromEntries(process.argv.slice(2).flatMap((a, i, all) => (a.startsWith("--") ? [[a.slice(2), all[i + 1]]] : [])));
  if (!args.port || !args.out) throw new Error("--port <free port> --out <dir>");
  const out = resolve(args.out);
  mkdirSync(out, { recursive: true });

  /** Sets a field on the library view and renders it again (states the fixtures alone do not reach). */
  const onLibrary = (change) => async (page) => {
    const done = await page.evaluate((src) => {
      const find = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.localName === "af-view-library") return el;
          const inner = el.shadowRoot && find(el.shadowRoot);
          if (inner) return inner;
        }
        return null;
      };
      const view = find(document.querySelector("artframe-studio-panel").shadowRoot);
      if (!view) return false;
      new Function("view", src)(view);
      view.requestUpdate();
      return true;
    }, change);
    if (!done) throw new Error("no library view");
    await page.waitForTimeout(700);
  };
  /**
   * Opens the finished activity rows (their list item's row button); the first shown one went through a full frame, so
   * it has step sentences for the link to follow, the others end on the closing line.
   */
  const openRows = async (page) => {
    await page.evaluate(async () => {
      const rows = [];
      const walk = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.localName === "af-activity-row") rows.push(el);
          if (el.shadowRoot) walk(el.shadowRoot);
        }
      };
      walk(document.querySelector("artframe-studio-panel").shadowRoot);
      const shown = rows.find((r) => r.delivery?.phase === "shown");
      if (shown) Object.assign(shown.delivery.timings, { prepare: 1.2, backup: 2.5, evict: 1.8, upload: 3.4, confirm: 23 });
      for (const row of rows) {
        row.requestUpdate();
        await row.updateComplete;
        row.shadowRoot.querySelector("af-list-item")?.shadowRoot?.querySelector("button.row[aria-expanded=false]")?.click();
      }
    });
    await page.waitForTimeout(600);
  };
  /** The act of a state of the first run's lab state file (it opens one onboarding step). */
  const actOf = (list, name) => {
    const state = list.find((s) => s.name === name);
    if (!state?.act) throw new Error(`no lab state ${name}`);
    return state.act;
  };

  // `topic`: the link the shot scrolls to (default: the first one on the page); every visible link is measured
  const STATES = [
    { name: "slideshows-empty", fixture: "schedNone", route: "schedules", topic: "help.schedules.suggestion" },
    { name: "sleep-empty", fixture: "sleepleer", route: "schedules", topic: "help.sleep" },
    { name: "library-empty", fixture: "nopictures", route: "library" },
    { name: "library-disk-full", fixture: "default", route: "library", act: onLibrary("view.diskFullRun = true;") },
    { name: "library-albums-empty", fixture: "default", route: "library", act: onLibrary("for (const a of view.store.value.state.albums) a.image_ids = [];") },
    { name: "frames-empty", fixture: "empty", route: "frames" },
    { name: "activity-empty", fixture: "empty", route: "activity" },
    { name: "activity-row-open", fixture: "phases", route: "activity", act: openRows, topic: "help.send.phases" },
    { name: "wall-empty", fixture: "empty", route: "wall" },
    { name: "shell-failed", fixture: "failed", route: "frames" },
    { name: "shell-not-set-up", fixture: "notsetup", route: "frames" },
    { name: "onboarding-frames", fixture: "firstrun", route: "onboarding", act: actOf(firstrunStates, "frames") },
    { name: "onboarding-walls", fixture: "firstrun", route: "onboarding", act: actOf(firstrunStates, "walls") },
    { name: "onboarding-automation", fixture: "firstrun", route: "onboarding", act: actOf(firstrunStates, "automation"), topic: "help.automation" },
    { name: "onboarding-done", fixture: "firstrun", route: "onboarding", act: actOf(firstrunStates, "done") },
  ];
  const VIEWPORTS = [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ];

  const results = { generatedAt: new Date().toISOString(), assertions: ASSERTIONS, shots: [], fails: [] };
  const server = await startServer(Number(args.port));
  let browser;
  try {
    browser = await chromium.launch();
    for (const vp of VIEWPORTS)
      for (const theme of ["light", "dark"]) {
        const context = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: "reduce", locale: "de-DE" });
        for (const lang of ["de", "en"])
          for (const state of STATES) {
            const file = `${state.name}-w${vp.width}-${theme}-${lang}.png`;
            const page = await context.newPage();
            try {
              await page.goto(stateUrl(Number(args.port), { fixture: state.fixture, route: state.route, dark: theme === "dark", lang }), { waitUntil: "networkidle" });
              await page.evaluate(() => document.fonts.ready);
              await page.waitForTimeout(900);
              if (state.act) await state.act(page, vp);
              // the shot shows the state's link: scrolled to the middle of the screen (a link below the fold is still measured)
              const scrolled = await page.evaluate(async (topic) => {
                const all = [];
                const walk = (root) => {
                  for (const el of root.querySelectorAll("*")) {
                    if (el.localName === "af-help" && el.hasAttribute("text") && el.shadowRoot?.querySelector("a")?.checkVisibility()) all.push(el);
                    if (el.shadowRoot) walk(el.shadowRoot);
                  }
                };
                walk(document.querySelector("artframe-studio-panel").shadowRoot);
                const target = topic ? all.find((el) => el.getAttribute("topic") === topic) : all[0];
                target?.scrollIntoView({ block: "center" });
                await new Promise((r) => setTimeout(r, 400));
                return target ? target.getAttribute("topic") : null;
              }, state.topic ?? null);
              const records = await page.evaluate(measure);
              await shoot(page, join(out, file));
              await focusRings(page, records);
              const links = records.map((r) => ({ ...r, fails: judge(r) }));
              const fails = [
                ...(links.length ? [] : ["no text guide link on screen"]),
                ...(scrolled ? [] : [`link ${state.topic ?? "(first)"} to scroll to not found`]),
                ...links.flatMap((r) => r.fails.map((f) => `${r.sentenceTag}: ${f}`)),
              ];
              results.shots.push({ file: join(out, file), state: state.name, width: vp.width, theme, lang, shownTopic: scrolled, pass: fails.length === 0, links });
              results.fails.push(...fails.map((f) => `${file}: ${f}`));
            } catch (e) {
              results.fails.push(`${file}: ${String(e).split("\n")[0]}`);
            } finally {
              await page.close();
            }
          }
        await context.close();
      }
  } finally {
    await browser?.close();
    server.close();
  }
  results.pass = results.fails.length === 0;
  results.links = results.shots.reduce((n, s) => n + s.links.length, 0);
  results.placements = results.shots.flatMap((s) => s.links).reduce((acc, r) => ({ ...acc, [r.placement]: (acc[r.placement] ?? 0) + 1 }), {});
  writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
  console.log(results.fails.length ? results.fails.join("\n") : `pass: ${results.links} links in ${results.shots.length} shots`);
  process.exit(results.pass ? 0 : 1);
}
