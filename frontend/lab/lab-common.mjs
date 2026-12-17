import { createReadStream, existsSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Shared by the lab scripts: a static server for the built bundle and the in-page layout inspector. */
const here = fileURLToPath(new URL(".", import.meta.url));
const repo = resolve(here, "../..");
// Default: the lab build in frontend/dist/lab (npm run build:lab); the shipped bundle has no mock mode.
// LAB_BUNDLE points the lab at a lab build made elsewhere (LAB_BUILD=1 vite build --outDir <dir>; a scratch build that leaves the committed one alone).
export const bundle = process.env.LAB_BUNDLE ? resolve(process.env.LAB_BUNDLE) : join(repo, "frontend/dist/lab");
const backgrounds = join(repo, "custom_components/artframe_studio/backgrounds");
const materials = join(repo, "custom_components/artframe_studio/materials");
const STATIC = "/artframe_studio_static/";

/**
 * `--state-file <key>`: the lab states of one file, `lab/states/<key>.mjs`, default export a list of
 * { name, fixture, route, lang?, act? } like the `states-<name>.mjs` files. Each state file is self-contained.
 */
export async function stateFileEntries(key) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(key)) throw new Error(`--state-file ${key}: a state file key like "house-data"`);
  const file = join(here, "states", `${key}.mjs`);
  if (!existsSync(file)) throw new Error(`--state-file ${key}: ${file} does not exist`);
  const entries = (await import(pathToFileURL(file).href)).default;
  if (!Array.isArray(entries)) throw new Error(`${file}: the default export must be a list of states`);
  return entries;
}

/** Serve the harness page, the bundle, the backgrounds and the materials on 127.0.0.1:port. Resolves with the server. */
export async function startServer(port) {
  const TYPES = { ".js": "text/javascript", ".html": "text/html", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json", ".txt": "text/plain" };
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    let file = null;
    // "/" runs the harness in query mode; "/lab" and every path below it in history mode (SPA fallback,
    // so a reload on /lab/frames/AA0000000001 works and the panel drives pushState like inside HA)
    if (url.pathname === "/" || url.pathname === "/lab" || url.pathname.startsWith("/lab/")) file = join(here, "harness.html");
    else if (url.pathname.startsWith(`${STATIC}demo/`)) file = join(here, "demo", normalize(url.pathname.slice(STATIC.length + 5)));
    else if (url.pathname.startsWith(`${STATIC}backgrounds/`)) file = join(backgrounds, normalize(url.pathname.slice(STATIC.length + 12)));
    else if (url.pathname.startsWith(`${STATIC}materials/`)) file = join(materials, normalize(url.pathname.slice(STATIC.length + 10)));
    else if (url.pathname.startsWith(STATIC)) file = join(bundle, normalize(url.pathname.slice(STATIC.length)));
    const root = file && (file.startsWith(here) || file.startsWith(bundle) || file.startsWith(backgrounds) || file.startsWith(materials));
    if (!file || !root || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end("not found");
      return;
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    createReadStream(file).pipe(res);
  });
  await new Promise((ok) => server.listen(port, "127.0.0.1", ok));
  return server;
}

/**
 * Runs in the page: what look-gate --shots must know about a shot. `pictures`: the boxes of every
 * img, canvas, picture and video on screen (through all shadow trees, clipped by the ancestors that
 * scroll or clip them), each with `under`, the indexes of the open sheets whose panel lies on top of
 * it (uncover cuts those parts away). `sheets`: the panels of open sheets and dialogs, so the gate
 * does not read a sheet as the bottom bar it covers. CSS pixels.
 */
export const shotRegions = () => {
  const els = [];
  const deep = (root) => {
    for (const el of root.querySelectorAll("*")) {
      els.push(el);
      if (el.shadowRoot) deep(el.shadowRoot);
    }
  };
  deep(document);
  const up = (n) => n.assignedSlot || n.parentNode || n.host || null;
  const box = (el) => {
    const r = el.getBoundingClientRect();
    let b = [r.left, r.top, r.right, r.bottom];
    // a fixed box (a sheet's layer) escapes the scroll areas around it: clipping stops there
    for (let n = el; n; n = up(n)) {
      if (!(n instanceof Element)) continue;
      const cs = getComputedStyle(n);
      if (n !== el && !(cs.overflowX === "visible" && cs.overflowY === "visible")) {
        const c = n.getBoundingClientRect();
        b = [Math.max(b[0], c.left), Math.max(b[1], c.top), Math.min(b[2], c.right), Math.min(b[3], c.bottom)];
      }
      if (cs.position === "fixed") break;
    }
    return b[2] - b[0] >= 1 && b[3] - b[1] >= 1 ? b.map(Math.round) : null;
  };
  const shown = (el) => {
    const cs = getComputedStyle(el);
    return cs.display !== "none" && cs.visibility !== "hidden";
  };
  const open = els
    .filter((el) => (el.localName === "af-sheet" || el.localName === "af-dialog") && el.hasAttribute("open"))
    .map((host) => ({ host, panel: host.shadowRoot?.querySelector(".panel") }))
    .filter(({ panel }) => panel && shown(panel))
    .map((s) => ({ ...s, box: box(s.panel) }))
    .filter((s) => s.box);
  const within = (el, host) => {
    for (let n = el; n; n = up(n)) if (n === host) return true;
    return false;
  };
  // the element on top at a point, through the shadow trees
  const topAt = (x, y) => {
    let e = document.elementFromPoint(x, y);
    for (let d = e?.shadowRoot?.elementFromPoint(x, y); d && d !== e; d = e.shadowRoot?.elementFromPoint(x, y)) e = d;
    return e;
  };
  const overlap = (a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  const pictures = els
    .filter((el) => ["img", "canvas", "picture", "video"].includes(el.localName) && shown(el))
    .map((el) => ({ el, box: box(el) }))
    .filter((p) => p.box)
    .map(({ el, box: b }) => {
      const under = [];
      open.forEach((s, i) => {
        if (within(el, s.host)) return;
        const o = overlap(b, s.box);
        if (o[2] - o[0] < 1 || o[3] - o[1] < 1) return;
        // a picture outside every sheet lies under each one; one inside another sheet only under a sheet stacked above that one
        const own = open.find((t) => within(el, t.host));
        if (!own) return under.push(i);
        const so = overlap(own.box, s.box);
        if (within(topAt((so[0] + so[2]) / 2, (so[1] + so[3]) / 2), s.host)) under.push(i);
      });
      return { box: b, under };
    });
  return { scale: devicePixelRatio, pictures, sheets: open.map((s) => s.box) };
};

/** `a` minus `b` as up to four boxes ([x0, y0, x1, y1]). */
const cut = (a, b) => {
  const [x0, y0, x1, y1] = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];
  if (x1 <= x0 || y1 <= y0) return [a];
  return [
    [a[0], a[1], a[2], y0],
    [a[0], y1, a[2], a[3]],
    [a[0], y0, x0, y1],
    [x1, y0, a[2], y1],
  ].filter((r) => r[2] > r[0] && r[3] > r[1]);
};

/**
 * The sidecar look-gate reads, from shotRegions' result: every picture box minus the panels of the
 * sheets on top of it, so the gate samples a sheet over a picture as the chrome it is.
 */
export function uncover({ scale, pictures, sheets }) {
  return {
    scale,
    pictures: pictures.flatMap(({ box, under }) => under.reduce((parts, i) => parts.flatMap((p) => cut(p, sheets[i])), [box])),
    sheets,
  };
}

/**
 * Screenshot to `path` and write its regions (shotRegions, uncovered) next to it as <name>.regions.json for look-gate --shots.
 * The regions are read before and after the shot; while a sheet or picture still moves (a sheet settling
 * after the lab grew the viewport) they differ, and the shot is taken again, up to five times.
 */
// A machine under load (a high load average, other browsers running in parallel) takes far longer than
// Playwright's default 30 s for one tall shot; the default killed whole runs midway, so a slow shot waits instead.
const SHOT_TIMEOUT_MS = 180_000;

export async function shoot(page, path, options = {}) {
  let regions = await page.evaluate(shotRegions);
  for (let tries = 0; tries < 5; tries += 1) {
    await page.screenshot({ path, timeout: SHOT_TIMEOUT_MS, ...options });
    const after = await page.evaluate(shotRegions);
    const same = JSON.stringify(after) === JSON.stringify(regions);
    regions = after;
    if (same) break;
    await page.waitForTimeout(300);
  }
  writeFileSync(path.replace(/\.png$/, ".regions.json"), JSON.stringify(uncover(regions)));
}

/** Runs in the page: walks the panel's shadow trees and reports layout problems. */
export const inspect = () => {
  const panel = document.querySelector("artframe-studio-panel");
  const deep = (root, acc = []) => {
    for (const el of root.querySelectorAll("*")) {
      acc.push(el);
      if (el.shadowRoot) deep(el.shadowRoot, acc);
    }
    return acc;
  };
  // pages the outlet keeps at rest (hidden, or pre-rendered at opacity 0 for a warm first visit) are not on screen
  const resting = [...(panel?.shadowRoot?.querySelector("af-router-outlet")?.shadowRoot?.querySelectorAll('section.layer:not([data-state="active"])') ?? [])];
  const atRest = (el) => {
    for (let n = el; n; n = n.getRootNode()?.host ?? null) if (resting.some((l) => l.contains(n))) return true;
    return false;
  };
  const onScreen = (panel?.shadowRoot ? deep(panel.shadowRoot) : []).filter((el) => !atRest(el));
  // the presentation fills the screen: the page under it is not seen, so nothing there can overlap
  const present = onScreen.find((el) => el.localName === "af-wall-present");
  const all = present?.shadowRoot ? deep(present.shadowRoot) : onScreen;
  const vw = document.documentElement.clientWidth;
  const problems = { overflow: [], overlap: [], images: [] };
  const name = (el) => `${el.localName}${el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : ""}`;
  // Opacity multiplies down the tree, across shadow hosts and slots: text under a faded-out host
  // (a wall label at rest, opacity 0 on af-wall-label itself) is not painted, whatever its own opacity says.
  const painted = (el) => {
    let alpha = 1;
    for (let n = el; n; n = n.assignedSlot || n.parentNode || n.host || null) {
      const o = n instanceof Element ? parseFloat(getComputedStyle(n).opacity) : NaN;
      if (!Number.isNaN(o)) alpha *= o;
      if (alpha <= 0.05) return false;
    }
    return true;
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && painted(el);
  };
  // every page scrolls in its own layer of the router outlet; bootstrap states scroll in .boot
  const outlet = panel?.shadowRoot?.querySelector("af-router-outlet");
  const main = outlet?.shadowRoot?.querySelector('section.layer[data-state="active"]') ?? panel?.shadowRoot?.querySelector("main .boot") ?? panel?.shadowRoot?.querySelector("main");
  if (document.documentElement.scrollWidth > vw + 1) problems.overflow.push(`document ${document.documentElement.scrollWidth} > ${vw}`);
  if (main && main.scrollWidth > main.clientWidth + 1) problems.overflow.push(`main ${main.scrollWidth} > ${main.clientWidth}`);
  const up = (n) => n.assignedSlot || n.parentNode || n.host || null;
  const inside = (el, root) => {
    for (let n = el; n; n = up(n)) if (n === root) return true;
    return false;
  };
  /** The part of a rect that no scrolling or clipping ancestor hides. */
  const clipped = (el, r) => {
    let box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (let n = up(el); n; n = up(n)) {
      if (!(n instanceof Element)) continue;
      const cs = getComputedStyle(n);
      if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
      const c = n.getBoundingClientRect();
      box = { left: Math.max(box.left, c.left), top: Math.max(box.top, c.top), right: Math.min(box.right, c.right), bottom: Math.min(box.bottom, c.bottom) };
    }
    return box.right > box.left && box.bottom > box.top ? { left: box.left, top: box.top, right: box.right, bottom: box.bottom } : null;
  };
  for (const el of all) {
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    // The studio ruler labels run off the canvas edge on purpose and are clipped by it.
    // Only the part a scroll container leaves visible counts (wall tray, tab strips scroll sideways).
    const seen = clipped(el, r);
    if (seen && seen.right > vw + 1 && !el.closest?.("[inert], .stage") && getComputedStyle(el).position !== "fixed") {
      const own = el.localName === "img" || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (own) problems.overflow.push(`${name(el)} right edge ${Math.round(r.right)} > ${vw}`);
    }
    if (el.localName === "img" && (!el.complete || el.naturalWidth === 0) && el.getAttribute("src")) problems.images.push(el.getAttribute("src").slice(0, 80));
  }
  // Nothing a card holds may run past its edge: a card here is any box with a border on every side
  // (frame cards, tickets, fields). Text counts with the part its own box and the boxes between it and
  // the card leave visible, so an ellipsis or a sideways scroller inside the card is fine; a card that
  // clips its overflow does not hide the problem, since the cut text is the problem.
  const bordered = (el) => {
    const cs = getComputedStyle(el);
    return ["Top", "Right", "Bottom", "Left"].every((side) => parseFloat(cs[`border${side}Width`]) >= 1 && cs[`border${side}Style`] !== "none");
  };
  const hiddenAway = (el) => {
    const cs = getComputedStyle(el);
    return (cs.clip && cs.clip !== "auto") || (cs.clipPath && cs.clipPath !== "none") || el.getBoundingClientRect().width <= 1;
  };
  // The dock, sheets, dialogs, menus, toasts and the library's selection bar float over the page by design: their text is compared only within the same layer.
  // the skip link shows over the bar while the keyboard is on it;
  // the image studio floats its own toasts, popovers and menus (classes toast, popover and menu) over its canvas like af-toast and af-menu do
  const LAYERS = new Set(["af-dock", "af-sheet", "af-dialog", "af-confirm", "af-menu", "af-toast", "af-tooltip"]);
  const layerOf = (el) => {
    for (let n = el; n; n = up(n)) if (n instanceof Element && (LAYERS.has(n.localName) || ["selbar", "toast", "popover", "menu", "skip"].some((c) => n.classList.contains(c)))) return n;
    return null;
  };
  const cards = all.filter((el) => visible(el) && bordered(el) && !el.closest?.("[inert], .stage") && el.getBoundingClientRect().width > 40);
  for (const card of cards) {
    const c = card.getBoundingClientRect();
    for (const el of all) {
      if (el === card || !visible(el) || hiddenAway(el) || !inside(el, card)) continue;
      // an open menu or tooltip inside the card floats over the page by design: it may hang past the card
      const layer = layerOf(el);
      if (layer && layer !== card && inside(layer, card)) continue;
      const own = el.localName === "img" || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own) continue;
      let r;
      if (el.localName === "img") r = el.getBoundingClientRect();
      else {
        const range = document.createRange();
        range.selectNodeContents(el);
        r = range.getBoundingClientRect();
      }
      let box = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      for (let n = el; n && n !== card; n = up(n)) {
        if (!(n instanceof Element)) continue;
        const cs = getComputedStyle(n);
        if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
        const b = n.getBoundingClientRect();
        box = { left: Math.max(box.left, b.left), top: Math.max(box.top, b.top), right: Math.min(box.right, b.right), bottom: Math.min(box.bottom, b.bottom) };
      }
      if (box.right <= box.left || box.bottom <= box.top) continue;
      const past = Math.max(box.right - c.right, c.left - box.left, box.bottom - c.bottom, c.top - box.top);
      if (past > 1) problems.overflow.push(`${name(el)} "${el.textContent.trim().slice(0, 24)}" runs ${Math.round(past)} px past its card ${name(card)}`);
    }
  }
  // A wall label plate must not cut its picture title while free space sits beside it in its row.
  for (const unit of all.filter((el) => el.localName === "af-frame-unit")) {
    const art = unit.shadowRoot?.querySelector(".plate .art");
    if (!art || art.scrollWidth <= art.clientWidth + 1) continue;
    const row = unit.parentElement?.getBoundingClientRect();
    const u = unit.getBoundingClientRect();
    const line = [...(unit.parentElement?.children ?? [])].map((s) => s.getBoundingClientRect()).filter((s) => Math.abs(s.top - u.top) < 2);
    const free = row ? row.right - Math.max(...line.map((s) => s.right)) : 0;
    if (free > 40) problems.overflow.push(`af-frame-unit title "${art.textContent.trim().slice(0, 24)}" cut with ${Math.round(free)} px free beside it`);
  }
  // Text boxes (elements with their own text) must not intersect each other.
  // Only the top layer counts: an open dialog, sheet or full-screen studio hides what lies below it.
  const layers = all.filter(
    (el) => ((el.localName === "af-dialog" || el.localName === "af-sheet") && el.hasAttribute("open")) || el.localName === "af-studio" || el.localName === "lib-viewer" || el.matches?.(".drop"),
  );
  const top = layers.at(-1);
  // A mirror (the segmented thumb's label copy, data-mirror) repeats text exactly over its original by design.
  const mirrored = (el) => {
    for (let n = el; n; n = up(n)) if (n instanceof Element && n.hasAttribute("data-mirror")) return true;
    return false;
  };
  const texts = all.filter(
    (el) =>
      visible(el) &&
      !mirrored(el) &&
      (!top || inside(el, top)) &&
      el.getBoundingClientRect().width > 2 &&
      el.getBoundingClientRect().height > 2 &&
      [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) &&
      !["style", "script", "title"].includes(el.localName),
  );
  const rects = texts
    .map((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = range.getBoundingClientRect();
      // Ellipsised or clipped text only occupies its own box, not the full unclipped run.
      const own =
        getComputedStyle(el).overflowX === "visible"
          ? text
          : (() => {
              const box = el.getBoundingClientRect();
              return { left: Math.max(text.left, box.left), right: Math.min(text.right, box.right), top: Math.max(text.top, box.top), bottom: Math.min(text.bottom, box.bottom) };
            })();
      const r = clipped(el, own);
      // the lines of the text: a headline that wraps and a link after its last word share the union box, not a line
      const lines = [...range.getClientRects()]
        .map((q) => ({ left: Math.max(q.left, r?.left ?? 0), right: Math.min(q.right, r?.right ?? 0), top: Math.max(q.top, r?.top ?? 0), bottom: Math.min(q.bottom, r?.bottom ?? 0) }))
        .filter((q) => q.right - q.left > 0 && q.bottom - q.top > 0);
      return r && { el, r, lines };
    })
    .filter(Boolean);
  // The resting dock (its summary bar, the bar of a phone) must not cover page text. Its popover of tickets opens on
  // the user's tap and floats over the page like a menu, so it is not measured here.
  const dockEl = all.find((el) => el.localName === "af-dock");
  const covers = dockEl?.shadowRoot ? [...dockEl.shadowRoot.querySelectorAll(".summary, .bar")].filter(visible).map((el) => el.getBoundingClientRect()) : [];
  for (const { el, r } of rects) {
    if (layerOf(el)) continue;
    for (const c of covers) {
      if (Math.min(r.right, c.right) - Math.max(r.left, c.left) > 2 && Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top) > 2) {
        problems.overlap.push(`${name(el)} "${el.textContent.trim().slice(0, 24)}" covered by the dock`);
        break;
      }
    }
  }
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i],
        b = rects[j];
      // a text and what stands inside it, across shadow roots too (an inline link in a paragraph is part of its text)
      if (inside(a.el, b.el) || inside(b.el, a.el)) continue;
      if (layerOf(a.el) !== layerOf(b.el)) continue;
      const meet = (p, q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 2;
      if (a.lines.some((p) => b.lines.some((q) => meet(p, q))))
        problems.overlap.push(`${name(a.el)} "${a.el.textContent.trim().slice(0, 24)}" x ${name(b.el)} "${b.el.textContent.trim().slice(0, 24)}"`);
    }
  }
  // Interactive content must stay clear of the floating delivery dock (wide and medium).
  const dockCards = dockEl && !dockEl.hasAttribute("narrow") ? [...(dockEl.shadowRoot?.querySelectorAll(".summary") ?? [])].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0) : [];
  if (dockCards.length) {
    const interactive = all.filter(
      (el) =>
        el.localName !== "main" &&
        !el.matches("section.layer") &&
        visible(el) &&
        (["button", "a", "input", "select", "textarea"].includes(el.localName) || el.getAttribute("role") === "switch" || el.hasAttribute("tabindex")) &&
        !layerOf(el) &&
        (!top || inside(el, top)),
    );
    for (const el of interactive) {
      // Only the part a scroll container leaves visible counts: tray tiles scrolled out of view are not covered.
      const r = clipped(el, el.getBoundingClientRect());
      if (r && dockCards.some((d) => Math.min(r.right, d.right) - Math.max(r.left, d.left) > 2 && Math.min(r.bottom, d.bottom) - Math.max(r.top, d.top) > 2))
        problems.overlap.push(`${name(el)} under the delivery dock`);
    }
  }
  // chrome below the scroll area (narrow dock bar, bottom navigation) counts too, or the last lines are cut off
  const root = panel?.shadowRoot?.querySelector(".root");
  const below = root && main ? Math.max(0, root.getBoundingClientRect().bottom - main.getBoundingClientRect().bottom) : 0;
  const height = main ? main.scrollHeight + (main.getBoundingClientRect().top || 0) + below : document.body.scrollHeight;
  return { problems, height: Math.ceil(height) };
};
