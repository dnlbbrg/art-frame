#!/usr/bin/env node
/**
 * Lab for the shared chrome (shared shell): the theme hint line, the strip the delivery dock keeps
 * free, the tooltip above the shell's top bar and the neutral focus ring. Five widths, light and
 * dark, German and English. Writes PNGs and results.json to --out; exits 1 on a failed check.
 *
 *   LAB_BUNDLE=<scratch build> node lab/shell-chrome.mjs --port 5401 --out <dir> [--widths 390,1440]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { startServer } from "./lab-common.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);
const port = Number(args.port ?? 5401);
const out = resolve(args.out ?? ".lab-out/shell-chrome");
const widths = (args.widths ?? "390,768,1024,1440,1920").split(",").map(Number);
const themes = (args.themes ?? "light,dark").split(",");
const langs = (args.langs ?? "de,en").split(",");
mkdirSync(out, { recursive: true });

/** Runs in the page: the first element matching `sel` in any shadow tree of the panel. */
const DEEP = `(sel) => {
  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      if (el.matches(sel)) return el;
      if (el.shadowRoot) { const hit = walk(el.shadowRoot); if (hit) return hit; }
    }
    return null;
  };
  return walk(document.querySelector("artframe-studio-panel").shadowRoot);
}`;

const boxOf = (r) => r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
const meets = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;

const server = await startServer(port);
const results = { generatedAt: new Date().toISOString(), cases: [], failures: 0 };
let browser;
try {
  browser = await chromium.launch();
  for (const width of widths) {
    const narrow = width < 600;
    const vp = { width, height: narrow ? 844 : width >= 1920 ? 1080 : 900 };
    for (const theme of themes) {
      const context = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: "reduce", locale: "de-DE" });
      try {
        for (const lang of langs) {
          const tag = `w${width}-${theme}-${lang}`;
          const page = await context.newPage();
          const errors = [];
          page.on("pageerror", (e) => errors.push(String(e)));
          const fails = [];
          const check = (ok, what) => {
            if (!ok) fails.push(what);
          };
          const open = async (path, extra = {}) => {
            const q = new URLSearchParams({ mock: "1", fixture: "default", dark: theme === "dark" ? "1" : "0", path, lang, ha: "default", ...extra });
            await page.goto(`http://127.0.0.1:${port}/?${q}`, { waitUntil: "networkidle" });
            await page.evaluate(() => document.fonts.ready);
            await page.waitForTimeout(900);
          };
          const deep = (sel) => page.evaluateHandle(`(${DEEP})(${JSON.stringify(sel)})`);
          const hintLine = async () =>
            page.evaluate(() => {
              const hint = document.querySelector("artframe-studio-panel").shadowRoot.querySelector("af-theme-hint");
              const line = hint?.shadowRoot?.querySelector(".line");
              if (!line) return null;
              const text = line.querySelector(".text");
              return {
                box: line.getBoundingClientRect().toJSON(),
                lines: Math.round(text.getBoundingClientRect().height / parseFloat(getComputedStyle(text).lineHeight || "20")),
                cut: text.scrollWidth > text.clientWidth + 0.5,
                take: line.querySelector("button.take")?.getBoundingClientRect().width ?? 0,
                bg: getComputedStyle(line).backgroundColor,
                border: getComputedStyle(line).borderBottomWidth,
              };
            });
          await page.addInitScript(() => {
            if (!sessionStorage.getItem("kept")) localStorage.clear();
          });

          // 1. the hint line on a section page: one line, its own surface, the action and the dismiss icon in view
          await open("/frames");
          const line = await hintLine();
          check(!!line, "hint line shows on Rahmen");
          if (line) {
            check(line.box.height <= 44, `hint line is one compact line (${Math.round(line.box.height)} px)`);
            check(line.take > 40, "the action stays in full");
            check(!line.cut, "the sentence is never cut");
            check(line.border === "1px", "hint line has its hairline");
            check(line.box.right <= width + 0.5, "hint line inside the panel");
          }
          await page.screenshot({ path: join(out, `hint-frames-${tag}.png`) });

          // 2. never in a focused mode
          for (const [name, path] of [
            ["editor", "/library/image/img-0001/studio?for=AA0000000001"],
            ["viewer", "/library/image/img-0001"],
            ["frame-detail", "/frames/AA0000000001"],
          ]) {
            await open(path);
            await page.waitForTimeout(600);
            check((await hintLine()) === null, `no hint line in ${name}`);
            if (name === "editor") await page.screenshot({ path: join(out, `hint-editor-${tag}.png`) });
          }

          // 3. wall edit mode: no hint; a tool's tooltip never lies under the shell's top bar
          await open("/wall");
          check(!!(await hintLine()), "hint line shows on the wall");
          const edit = await deep('af-icon-button[icon="edit"]');
          const editBox = await edit.evaluate((el) => el?.getBoundingClientRect().toJSON() ?? null);
          if (editBox) {
            await page.mouse.click(editBox.x + editBox.width / 2, editBox.y + editBox.height / 2);
            await page.waitForTimeout(900);
            check((await hintLine()) === null, "no hint line in wall edit mode");
            if (!narrow) {
              // every tooltipped tool in the wall view's own bar (the shell's top bar has its own tips)
              const tools = await page.evaluate(`(() => {
                const found = [];
                const walk = (root) => { for (const el of root.querySelectorAll("*")) { if (el.localName === "af-toolbar" || el.closest("af-toolbar")) continue; if (el.localName === "af-tooltip") found.push(el); if (el.shadowRoot) walk(el.shadowRoot); } };
                walk(document.querySelector("artframe-studio-panel").shadowRoot);
                return found.map((t) => t.getBoundingClientRect().toJSON()).filter((r) => r.width > 0 && r.top < 260);
              })()`);
              check(tools.length > 0, "wall edit bar has tooltipped tools");
              let n = 0;
              for (const r of tools.slice(0, 4)) {
                await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
                await page.waitForTimeout(800);
                const m = await page.evaluate(`(() => {
                  const panel = document.querySelector("artframe-studio-panel");
                  const bar = panel.shadowRoot.querySelector("af-toolbar")?.getBoundingClientRect().toJSON() ?? null;
                  const found = [];
                  const walk = (root) => { for (const el of root.querySelectorAll("*")) { if (el.localName === "af-toolbar" || el.closest("af-toolbar")) continue; if (el.localName === "af-tooltip") found.push(el); if (el.shadowRoot) walk(el.shadowRoot); } };
                  walk(panel.shadowRoot);
                  const tip = found.map((t) => t.shadowRoot?.querySelector(".tip.on")).find(Boolean);
                  return { bar, tip: tip ? tip.getBoundingClientRect().toJSON() : null, top: tip ? tip.matches(":popover-open") : false };
                })()`);
                if (!m.tip) continue;
                n += 1;
                check(m.top, "tooltip is in the top layer");
                if (m.bar)
                  check(
                    !meets(boxOf(m.tip), boxOf(m.bar)),
                    `tooltip clear of the top bar (tip ${Math.round(m.tip.top)}-${Math.round(m.tip.bottom)}, bar ${Math.round(m.bar.top)}-${Math.round(m.bar.bottom)})`,
                  );
                if (n === 1) await page.screenshot({ path: join(out, `tooltip-wall-edit-${tag}.png`) });
                await page.mouse.move(2, vp.height - 2);
                await page.waitForTimeout(400);
              }
              check(n > 0, "a tooltip showed on hover");
            }
          }

          // 4. the dock never covers a page (wide and medium). A section page: the page's layer ends above
          //    the dock strip. The frame detail runs under the dock (app-shell ownsDock): its ground reaches
          //    the bottom edge with no seam, and scrolled to the end its last row ends above the dock.
          if (!narrow) {
            for (const path of ["/frames", "/library", "/activity", "/frames/AA0000000003", "/schedules"]) {
              await open(path);
              const m = await page.evaluate(`(async () => {
                const panel = document.querySelector("artframe-studio-panel");
                const main = panel.shadowRoot.querySelector("main");
                const bar = panel.shadowRoot.querySelector("af-dock")?.shadowRoot?.querySelector(".summary");
                const r = bar?.getBoundingClientRect();
                const mr = main.getBoundingClientRect();
                const shown = (${DEEP})("section.layer[data-key]:not([data-state=hidden])");
                const contentBottom = shown ? shown.getBoundingClientRect().bottom : mr.bottom;
                const own = !!shown?.classList.contains("own-dock");
                let detail = null;
                {
                  const view = (${DEEP})("af-frame-detail");
                  const box = view?.shadowRoot?.querySelector(".detail");
                  const layer = (${DEEP})("section.layer[data-key]:not([data-state=hidden])");
                  if (box) {
                    const wide = box.classList.contains("wide");
                    const rows = wide ? box.querySelector(".side") : box;
                    let scroller = box;
                    while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) scroller = scroller.parentElement ?? scroller.getRootNode().host ?? null;
                    if (scroller) { scroller.scrollTop = scroller.scrollHeight; await new Promise((ok) => setTimeout(ok, 300)); }
                    const kids = [...rows.children].filter((k) => k.getBoundingClientRect().height > 0);
                    const last = kids.at(-1)?.getBoundingClientRect();
                    detail = { wide, groundBottom: box.getBoundingClientRect().bottom, lastBottom: last?.bottom ?? null };
                  }
                }
                return { dock: r && r.width > 0 ? r.toJSON() : null, contentBottom, own, mainBottom: mr.bottom, detail };
              })()`);
              check(!!m.dock, `dock shows on ${path}`);
              const runsUnder = path.startsWith("/frames/");
              if (m.dock && !runsUnder) check(m.dock.top >= m.contentBottom - 0.5, `dock below the page on ${path} (dock top ${Math.round(m.dock.top)}, page ends ${Math.round(m.contentBottom)})`);
              check(m.own === runsUnder, `the layer ${runsUnder ? "lets the page run under the dock" : "keeps the dock strip free"} on ${path}`);
              if (runsUnder) {
                check(!!m.detail, `frame detail found on ${path}`);
                if (m.detail) {
                  // the single-column layout sits on the page ground, only the wide grey stage column can leave a seam
                  if (m.detail.wide)
                    check(
                      m.detail.groundBottom >= m.mainBottom - 1,
                      `frame detail ground (the grey stage column) runs to the bottom edge, no seam under the dock, on ${path} (ends ${Math.round(m.detail.groundBottom)}, panel ${Math.round(m.mainBottom)})`,
                    );
                  if (m.dock && m.detail.lastBottom !== null)
                    check(
                      m.detail.lastBottom <= m.dock.top + 0.5,
                      `last row of the frame detail clears the dock at the scroll end on ${path} (row ends ${Math.round(m.detail.lastBottom)}, dock top ${Math.round(m.dock.top)})`,
                    );
                }
              }
              await page.screenshot({ path: join(out, `dock${path.replace(/\//g, "-")}-${tag}.png`) });
            }
          }

          // 5. dismissing is remembered across a reload and across pages
          await open("/frames");
          const close = await deep("af-theme-hint");
          const closeBox = await close.evaluate((el) => el?.shadowRoot?.querySelector(".line af-icon-button")?.getBoundingClientRect().toJSON() ?? null);
          check(!!closeBox, "hint has a dismiss icon");
          if (closeBox) {
            await page.mouse.click(closeBox.x + closeBox.width / 2, closeBox.y + closeBox.height / 2);
            await page.waitForTimeout(400);
            check((await hintLine()) === null, "dismiss hides the line");
            await page.evaluate(() => sessionStorage.setItem("kept", "1"));
            await open("/library");
            check((await hintLine()) === null, "dismissal survives a reload and holds on another page");
            await page.evaluate(() => sessionStorage.removeItem("kept"));
          }

          // 6. keyboard focus: the neutral ring on a nav item, never red
          await open("/frames");
          for (let i = 0; i < 3; i += 1) await page.keyboard.press("Tab");
          await page.waitForTimeout(300);
          const ring = await page.evaluate(() => {
            let el = document.activeElement;
            while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
            const cs = el ? getComputedStyle(el) : null;
            return cs ? { outline: cs.outlineColor, shadow: cs.boxShadow, tag: el.localName } : null;
          });
          const [r = 0, g = 0, b = 0] = (ring?.outline.match(/\d+/g) ?? []).map(Number);
          check(!(r > 140 && g < 100 && b < 100), `focus ring is not red (${ring?.tag}: ${ring?.outline})`);
          await page.screenshot({ path: join(out, `focus-${tag}.png`) });

          check(errors.length === 0, `page errors: ${errors.join(" | ")}`);
          results.cases.push({ tag, fails });
          if (fails.length) results.failures += 1;
          console.log(`${fails.length ? "FAIL" : "ok  "} ${tag}${fails.length ? `: ${fails.join("; ")}` : ""}`);
          await page.close();
        }
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser?.close();
  server.close();
}
writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
console.log(`${results.cases.length} cases, ${results.failures} failing; shots and results.json in ${out}`);
process.exit(results.failures ? 1 : 0);
