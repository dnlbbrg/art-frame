#!/usr/bin/env node
// Live check of the panel inside the dev Home Assistant. See lab/live-ha.md.
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { chromium, webkit, devices } from "playwright";
import { buildReport, exitCode, findClipped, findOverflow, readLogin, redact } from "./live-ha-core.mjs";

const ALL_VIEWS = ["wall", "frames", "frame-detail", "library", "schedules", "activity", "settings", "editor"];
const WEBKIT_DEVICES = ["iPhone 15", "iPhone SE", "iPad (gen 7)", "iPad (gen 7) landscape"];

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
}

const engine = arg("engine", "chromium");
const views = arg("views", ALL_VIEWS.join(",")).split(",");
const lang = arg("lang", "de");
const out = arg("out");
if (!["chromium", "webkit"].includes(engine) || !out || views.some((v) => !ALL_VIEWS.includes(v))) {
  console.error(`usage: node lab/live-ha.mjs --out <dir> [--engine chromium|webkit] [--views ${ALL_VIEWS.join(",")}] [--lang de|en]`);
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const login = readLogin(`${homedir()}/.config/art-frame-studio/dev_ha_login`);
const base = login.url.replace(/\/$/, "");
const say = (text) => console.log(redact(text, login));

const profiles =
  engine === "webkit"
    ? WEBKIT_DEVICES.map((name) => ({ name: name.replace(/[ ()]/g, ""), options: devices[name] }))
    : [
        { name: "1440", options: { viewport: { width: 1440, height: 900 } } },
        { name: "390", options: { viewport: { width: 390, height: 844 } } },
      ];

/** Runs in the page: layout findings inside the panel, through all shadow trees. */
function collect() {
  const vw = window.innerWidth;
  const overflow = [{ name: "document", left: 0, right: document.documentElement.scrollWidth }];
  const outside = [];
  const clipped = [];
  const name = (el) => `${el.localName}${el.className && typeof el.className === "string" ? `.${el.className.trim().split(/\s+/)[0]}` : ""}`;
  const parentOf = (el) => el.parentElement ?? el.getRootNode()?.host ?? null;
  const clippedByAncestor = (el) => {
    for (let p = parentOf(el); p && p !== document.documentElement; p = parentOf(p)) {
      const s = getComputedStyle(p);
      if (s.overflowX !== "visible" || s.position === "fixed") return true;
    }
    return false;
  };
  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      if (el.shadowRoot) walk(el.shadowRoot);
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0") continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if ((r.right > vw + 1 || r.left < -1) && !clippedByAncestor(el)) outside.push({ name: name(el), left: Math.round(r.left), right: Math.round(r.right) });
      const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const clips = s.overflowX !== "visible" || s.overflowY !== "visible";
      const lineClamp = s.webkitLineClamp && s.webkitLineClamp !== "none";
      if (ownText && clips && s.textOverflow !== "ellipsis" && !lineClamp) {
        clipped.push({
          name: name(el),
          text: el.textContent.trim().slice(0, 40),
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
          clip: s.clip,
          clipPath: s.clipPath,
          width: r.width,
          height: r.height,
        });
      }
    }
  };
  const find = (root) => {
    const hit = root.querySelector("artframe-studio-panel");
    if (hit) return hit;
    for (const el of root.querySelectorAll("*")) {
      if (el.shadowRoot) {
        const found = find(el.shadowRoot);
        if (found) return found;
      }
    }
    return null;
  };
  const host = find(document);
  if (host?.shadowRoot) walk(host.shadowRoot);
  return { overflow, outside, clipped, vw };
}

const records = [];
const browserType = engine === "webkit" ? webkit : chromium;
const browser = await browserType.launch();
try {
  for (const profile of profiles) {
    for (const dark of [false, true]) {
      const tag = `${profile.name}-${dark ? "dark" : "light"}`;
      const ctx = await browser.newContext({ ...profile.options, colorScheme: dark ? "dark" : "light", locale: lang === "de" ? "de-DE" : "en-US" });
      await ctx.addInitScript(
        ([l, d]) => {
          localStorage.setItem("selectedLanguage", JSON.stringify(l));
          localStorage.setItem("selectedTheme", JSON.stringify({ theme: "default", dark: d }));
        },
        [lang, dark],
      );
      const page = await ctx.newPage();
      let view = "login";
      const ours = (text) => text.includes("artframe_studio");
      page.on("pageerror", (e) => records.push({ kind: "console", view: `${tag} ${view}`, text: String(e), ours: ours(String(e.stack ?? e)) }));
      page.on("console", (m) => m.type() === "error" && records.push({ kind: "console", view: `${tag} ${view}`, text: m.text(), ours: ours(m.location().url ?? "") || ours(m.text()) }));
      page.on("response", (r) => r.status() >= 400 && records.push({ kind: "request", view: `${tag} ${view}`, url: r.url(), status: r.status() }));
      page.on("requestfailed", (r) => !/abort|cancel/i.test(r.failure()?.errorText ?? "") && records.push({ kind: "request", view: `${tag} ${view}`, url: r.url(), status: r.failure()?.errorText }));

      await page.goto(`${base}/artframe-studio/wall`, { waitUntil: "domcontentloaded" });
      await page.locator('input[name="username"]').fill(login.user, { timeout: 20000 });
      await page.locator('input[name="password"]').fill(login.password);
      await page.keyboard.press("Enter");
      await page.waitForURL(/artframe-studio/, { timeout: 30000 });
      await page.waitForTimeout(5000);

      for (view of views) {
        if (view === "frame-detail") {
          await page.goto(`${base}/artframe-studio/frames`, { waitUntil: "domcontentloaded" });
          await page.waitForTimeout(3500);
          const card = page.locator("af-view-frames af-frame-unit a.hang").first();
          if (await card.count()) await card.click();
          else records.push({ kind: "check", view: `${tag} ${view}`, name: "frame card", detail: "no frame card" });
        } else if (view === "editor") {
          const id = await page.evaluate(async () => {
            const hass = document.querySelector("home-assistant")?.hass;
            const r = await hass?.callWS({ type: "artframe_studio/library/list", limit: 1 });
            return r?.items?.[0]?.id ?? r?.images?.[0]?.id ?? null;
          });
          if (!id) records.push({ kind: "check", view: `${tag} ${view}`, name: "library image", detail: "no image in the library" });
          await page.goto(`${base}/artframe-studio/library/image/${encodeURIComponent(id ?? "")}/studio`, { waitUntil: "domcontentloaded" });
          await page.waitForTimeout(3000);
        } else {
          await page.goto(`${base}/artframe-studio/${view}`, { waitUntil: "domcontentloaded" });
        }
        await page.waitForTimeout(4000);
        await page.screenshot({ path: `${out}/${view}-${tag}-${lang}.png` });
        const found = await page.evaluate(collect);
        const at = `${tag} ${view}`;
        for (const r of findOverflow(found.overflow, { width: found.vw })) records.push({ kind: "overflow", view: at, ...r });
        for (const r of findOverflow(found.outside, { width: found.vw })) records.push({ kind: "outside", view: at, ...r });
        for (const r of findClipped(found.clipped)) records.push({ kind: "clipped", view: at, ...r });
      }

      // The library by navigation, then after a reload: the grid must keep its size.
      view = "library-nav";
      await page.goto(`${base}/artframe-studio/wall`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(5000);
      const label = lang === "de" ? "Bibliothek" : "Library";
      const navTarget = page.getByText(label, { exact: true }).first();
      if (await navTarget.count()) await navTarget.click();
      else records.push({ kind: "check", view: `${tag} ${view}`, name: "library nav", detail: `no "${label}" entry` });
      await page.waitForTimeout(3000);
      await page.reload();
      await page.waitForTimeout(7000);
      await page.screenshot({ path: `${out}/library-reload-${tag}-${lang}.png` });
      const grid = await page.evaluate(() => {
        const deep = (r) => {
          const f = r.querySelector("lib-grid");
          if (f) return f;
          for (const e of r.querySelectorAll("*"))
            if (e.shadowRoot) {
              const x = deep(e.shadowRoot);
              if (x) return x;
            }
          return null;
        };
        const g = deep(document);
        const r = g?.getBoundingClientRect();
        return { path: location.pathname, size: g ? [Math.round(r.width), Math.round(r.height)] : null };
      });
      if (!grid.size || !grid.size[0] || !grid.size[1])
        records.push({ kind: "check", view: `${tag} ${view}`, name: "lib-grid after reload", detail: `${grid.path} grid ${JSON.stringify(grid.size)}` });
      await ctx.close();
      say(`${tag}: done`);
    }
  }
} catch (error) {
  console.error(redact(error?.stack ?? error, login));
  process.exitCode = 1;
} finally {
  await browser.close();
}

const report = buildReport(records, login);
writeFileSync(`${out}/report.json`, `${JSON.stringify(report, null, 2)}\n`);
const code = Math.max(exitCode(report), process.exitCode ?? 0);
say(
  `console ${report.console.length}, requests ${report.requests.length}, overflow ${report.overflow.length}, outside ${report.outside.length}, clipped ${report.clipped.length}, checks ${report.checks.length}: exit ${code}`,
);
process.exit(code);
