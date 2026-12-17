#!/usr/bin/env node
/**
 * Layout gate for rendered panel states (empty states and pages that own the screen). Fails a state with a reason
 * that starts with the rule letter:
 *   a  an element enclosing the headline with a background other than the page ground, or a dashed or dotted
 *      border, that covers more than 15 % of the viewport (grey band, filled card, dashed box); also a neutral grey
 *      surface of more than 15 % of the viewport in the content area
 *   b  a filled neutral grey rectangle of at least 32 x 32 px that holds no image and no text (placeholder squares),
 *      also an svg of at least 32 x 32 px that draws a single grey shape. Not placeholders: a field wrapper (holds a
 *      control), a bar inside a role="img" graphic, the passe-partout of a frame (a childless box with a sibling that
 *      holds the picture), anything inside a pre-rendered idle page layer (opacity 0, never shown)
 *   c  stripe fills: repeating-*-gradient, small tiled gradients, referenced svg <pattern>
 *   d  balance: the content area below the header (and each section taller than a third of the viewport) split 2 x 2;
 *      one quadrant more than 92 % empty while the diagonal one is more than 45 % filled. Sections narrower than half the
 *      content area (side columns) are not split. Also fails when content spans less than 30 % of the first viewport,
 *      and (opts.dead) when the largest empty rectangle of an open sheet or dialog takes more than DEAD_MAX of it.
 *      A full page state is not checked for dead area, balance and span cover it
 *
 * Rules e and f of the v2 gate (a drawn object, a grey "off" panel in a drawn frame) are dropped: the empty states draw no
 * illustration.
 *
 *   import { gate } from "./empty-gate.mjs";
 *   const reasons = await gate(page, { empty: true, dead: true }); // [] when the state passes
 *
 * Parts of the page: content root = the active layer of the panel's af-router-outlet (else [data-gate-root], <main>,
 * <body>), header = the panel's top bar (af-toolbar, else [data-gate-header], <header>), headline = [data-headline],
 * then the first h1 or h2 in the content root. Shadow roots are walked.
 *
 * CLI: node lab/empty-gate.mjs --selftest   runs ./empty-gate-fixtures: each file names its expected rule in
 *      <meta name="gate-expect" content="a|b|c|d|pass">; exits 1 when any fixture disagrees. The dead area check
 *      runs for a fixture with <meta name="gate-dead" content="1">
 *      (it only applies to a fixture with a role="dialog" box).
 */

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Rule d: the largest empty rectangle may take this share of an open sheet or dialog (never of a full page). */
export const DEAD_MAX = 0.3;

export const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
];

/** Runs in the page. Returns a list of reasons, each starting with its rule letter. */
function audit({ dead, measure, DEAD_MAX }) {
  const reasons = [];
  const vw = innerWidth;
  const vh = innerHeight;

  /* every element, shadow roots included */
  const all = [];
  (function walk(node) {
    for (const el of node.children || []) {
      all.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
      walk(el);
    }
  })(document);
  const parentOf = (el) => el.parentElement || (el.parentNode && el.parentNode.host) || null;
  /* contains() that crosses shadow roots */
  const within = (outer, el) => {
    for (let n = el; n; n = parentOf(n)) if (n === outer) return true;
    return false;
  };

  /* the router outlet keeps the neighbouring page pre-rendered at opacity 0 (a "hidden" or "preparing" layer): it is
     laid out but never shown, so none of its elements belongs to the state (its tray skeleton, its picture mounts) */
  const idleLayers = all.filter((el) => el.matches('section.layer[data-state="hidden"], section.layer[data-state="preparing"]'));
  function visible(el) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
    if (idleLayers.some((layer) => within(layer, el))) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  /* colours: let canvas resolve any css colour syntax (oklch, color-mix, color(srgb ...)) */
  const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  function rgba(c) {
    if (!c || c === "transparent") return [0, 0, 0, 0];
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  }
  const over = (c, g) => [0, 1, 2].map((i) => c[i] * c[3] + g[i] * (1 - c[3]));
  const differs = (a, b) => Math.max(...[0, 1, 2].map((i) => Math.abs(a[i] - b[i]))) > 3;
  const hex = (c) =>
    "#" +
    c
      .slice(0, 3)
      .map((v) => Math.round(v).toString(16).padStart(2, "0"))
      .join("");

  const first = (sel, inside = null) => all.find((el) => el.matches(sel) && visible(el) && (!inside || within(inside, el)));
  const root = first('section.layer[data-state="active"]') || first("[data-gate-root]") || first("main") || document.body;
  const header = first("af-toolbar") || first("[data-gate-header]") || first("header");
  const headline = first("[data-headline]", root) || first("h1, h2", root);

  /* page ground: first non transparent background from the content root upwards */
  let ground = [255, 255, 255];
  for (let el = root; el; el = parentOf(el)) {
    const c = rgba(getComputedStyle(el).backgroundColor);
    if (c[3] > 0.98) {
      ground = c.slice(0, 3);
      break;
    }
  }
  const fillOf = (cs) => {
    const c = rgba(cs.backgroundColor);
    return c[3] > 0.02 ? over(c, ground) : null;
  };
  const area = (r) => Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));

  /* a: boxes around the headline */
  if (headline) {
    for (let el = parentOf(headline); el && el !== root && el !== document.body; el = parentOf(el)) {
      const cs = getComputedStyle(el);
      const fill = fillOf(cs);
      const bgImage = cs.backgroundImage !== "none";
      const dashed = ["Top", "Right", "Bottom", "Left"].some((s) => /dashed|dotted/.test(cs[`border${s}Style`]) && parseFloat(cs[`border${s}Width`]) > 0);
      const share = area(el.getBoundingClientRect()) / (vw * vh);
      if ((dashed || bgImage || (fill && differs(fill, ground))) && share > 0.15) {
        const why = dashed ? "a dashed or dotted border" : bgImage ? "a background image" : `background ${hex(fill)} on ground ${hex(ground)}`;
        reasons.push(`a: <${el.tagName.toLowerCase()} class="${el.className}"> around the headline has ${why} and covers ${Math.round(share * 100)} % of the viewport`);
      }
    }
  }

  /* a, second half: a grey surface the state sits on even when the headline is beside it, not inside it
     (a judging stage, a band under the object). A backdrop of 90 % of the viewport is a dialog scrim; a surface
     behind a real picture is a working tool (the editor's judging stage with an image on it), not a state. */
  /* elements that hold a picture or text anywhere below them, shadow roots included (slotted text counts for the slot's ancestors) */
  const holders = { picture: new Set(), media: new Set(), text: new Set() };
  const MEDIA = "img, svg, canvas, video, picture, iframe";
  for (const el of all) {
    const kinds = [];
    if (el.matches("canvas, img, video, picture")) kinds.push("picture");
    if (el.matches(MEDIA)) kinds.push("media");
    const nodes = el.tagName === "SLOT" ? [...el.childNodes, ...el.assignedNodes({ flatten: true })] : [...el.childNodes];
    if (nodes.some((n) => n.nodeType === 3 && n.textContent.trim())) {
      kinds.push("text");
      holders.text.add(el);
    }
    for (const k of kinds) for (let n = el.assignedSlot || parentOf(el); n; n = n.assignedSlot || parentOf(n)) holders[k].add(n);
  }
  const grey = (c) => Math.max(...c) - Math.min(...c) <= 12;
  const closestRole = (el, roles) => {
    for (let n = el; n; n = parentOf(n)) if (n.getAttribute && roles.includes(n.getAttribute("role"))) return true;
    return false;
  };
  const inWorkingSurface = (el) => closestRole(el, ["dialog", "complementary"]);
  const textRows = (el) => all.filter((e) => holders.text.has(e) && within(el, e)).length;
  for (const el of all) {
    if (el === root || !within(root, el) || (header && within(header, el)) || !visible(el)) continue;
    const fill = fillOf(getComputedStyle(el));
    const share = area(el.getBoundingClientRect()) / (vw * vh);
    const holdsPicture = holders.picture.has(el);
    /* working surfaces, not a placeholder under a state: a sheet or dialog, and a content group that lists text rows
       (a settings table, a storage list). shortcut: four text rows is the line, fewer would pass a band with a caption */
    if (inWorkingSurface(el) || textRows(el) >= 4) continue;
    if (fill && grey(fill) && Math.min(...fill) < 248 && Math.max(...fill) > 24 && differs(fill, ground) && share > 0.15 && share < 0.9 && !holdsPicture) {
      reasons.push(
        `a: <${el.tagName.toLowerCase()} class="${el.className}"> is a grey surface (${hex(fill)} on ground ${hex(ground)}) under the state and covers ${Math.round(share * 100)} % of the viewport`,
      );
    }
  }

  /* b: grey placeholder rectangles; c: stripe fills */
  const hasText = (el) => holders.text.has(el);
  for (const el of all) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const name = `<${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? ` class="${el.className}"` : ""}>`;
    const fill = fillOf(cs);
    /* form controls are not placeholders; a box of 90 % of the viewport is a dialog backdrop.
       shortcut: ::before/::after placeholders are not seen, check pseudo boxes too when a prototype draws them */
    if (fill && r.width >= 32 && r.height >= 32 && !el.matches("button, input, select, textarea") && area(r) < 0.9 * vw * vh) {
      const neutral = Math.max(...fill) - Math.min(...fill) <= 12;
      /* a field's wrapper holds a control, a bar inside a labelled graphic (role="img", a chart) is data: neither is a placeholder */
      const holdsControl = all.some((e) => e.matches("input, select, textarea") && within(el, e));
      /* a bare, childless box that sits beside a sibling holding the picture is that picture's mount (the Gen 1 frame's
         passe-partout <i class="board"> next to the screen with the image); a placeholder has no picture next to it */
      const mountsPicture =
        el.childElementCount === 0 && !!el.parentElement && [...el.parentElement.children].some((s) => s !== el && (holders.picture.has(s) || s.matches("img, canvas, video, picture")));
      if (neutral && differs(fill, ground) && cs.backgroundImage === "none" && !holders.media.has(el) && !hasText(el) && !holdsControl && !closestRole(el, ["img"]) && !mountsPicture) {
        reasons.push(`b: ${name} is a grey ${Math.round(r.width)} x ${Math.round(r.height)} placeholder (${hex(fill)}) with no image or text`);
      }
    }
    /* b: an svg that draws one filled shape is a filled box too, it only hides inside "holds an image" above.
       Paper white and bezel black are the frame's own colours, everything between them is grey. */
    if (el.tagName.toLowerCase() === "svg" && r.width >= 32 && r.height >= 32) {
      const shapes = [...el.querySelectorAll("rect, path, circle, ellipse, polygon")];
      const raw = shapes.length === 1 ? getComputedStyle(shapes[0]).fill : "none";
      const fs = raw === "none" || raw.startsWith("url(") ? null : rgba(raw);
      if (fs && fs[3] > 0.02) {
        const f = over(fs, ground);
        if (grey(f) && differs(f, ground) && Math.min(...f) < 248 && Math.max(...f) > 24) {
          reasons.push(`b: ${name} draws one grey ${Math.round(r.width)} x ${Math.round(r.height)} shape (${hex(f)}), a placeholder`);
        }
      }
    }
    for (const pseudo of [null, "::before", "::after"]) {
      const ps = pseudo ? getComputedStyle(el, pseudo) : cs;
      const bi = ps.backgroundImage || "";
      if (pseudo && (ps.content === "none" || ps.content === "normal")) continue;
      const tiled =
        /gradient\(/.test(bi) &&
        !/repeating-/.test(bi) &&
        ps.backgroundRepeat !== "no-repeat" &&
        ps.backgroundSize.split(",").some((s) => {
          const [w, h = w] = s.trim().split(" ").map(parseFloat);
          return (w > 0 && w < 40) || (h > 0 && h < 40);
        });
      if (/repeating-(linear|radial|conic)-gradient/.test(bi) || tiled) reasons.push(`c: ${name}${pseudo || ""} has a stripe fill (${bi.slice(0, 60)})`);
    }
    for (const attr of ["fill", "stroke"]) {
      const m = (el.getAttribute(attr) || cs[attr] || "").match(/url\(["']?#([^"')]+)/);
      if (m) {
        const target = el.getRootNode().getElementById ? el.getRootNode().getElementById(m[1]) : null;
        if (target && target.tagName.toLowerCase() === "pattern") reasons.push(`c: ${name} is filled with the svg pattern #${m[1]}`);
      }
    }
  }

  /* d: balance, on an 8 px raster of everything that carries ink */
  const top = header ? header.getBoundingClientRect().bottom : root.getBoundingClientRect().top;
  const rr = root.getBoundingClientRect();
  const left = Math.max(rr.left, 0);
  const right = Math.min(rr.right, vw);
  const inks = [];
  /* each ink box keeps its element, so a dialog can be measured on its own */
  const ink = (el, r) => inks.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, el });
  const inSvg = (el) => {
    for (let n = parentOf(el); n; n = parentOf(n)) if (n.tagName && n.tagName.toLowerCase() === "svg") return true;
    return false;
  };
  const ROOT_SET = new Set();
  for (let el = root; el; el = parentOf(el)) ROOT_SET.add(el);
  for (const el of all) {
    if (ROOT_SET.has(el) || !visible(el)) continue;
    if (header && within(header, el)) continue;
    const r = el.getBoundingClientRect();
    if (el.matches(MEDIA + ", input, select, textarea, button, [data-object]")) {
      ink(el, r);
      continue;
    }
    if (inSvg(el)) continue;
    const cs = getComputedStyle(el);
    const fill = fillOf(cs);
    if ((fill && differs(fill, ground)) || cs.backgroundImage !== "none") ink(el, r);
    for (const s of ["Top", "Right", "Bottom", "Left"]) {
      const w = parseFloat(cs[`border${s}Width`]);
      if (!w || cs[`border${s}Style`] === "none") continue;
      ink(
        el,
        s === "Top"
          ? { left: r.left, right: r.right, top: r.top, bottom: r.top + w }
          : s === "Bottom"
            ? { left: r.left, right: r.right, top: r.bottom - w, bottom: r.bottom }
            : s === "Left"
              ? { left: r.left, right: r.left + w, top: r.top, bottom: r.bottom }
              : { left: r.right - w, right: r.right, top: r.top, bottom: r.bottom },
      );
    }
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      /* a line reads as one block: grow each glyph box to the full line height */
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
      for (const g of range.getClientRects()) {
        const pad = Math.max(0, (lh - g.height) / 2);
        ink(el, { left: g.left, right: g.right, top: g.top - pad, bottom: g.bottom + pad });
      }
    }
  }
  const below = inks.filter((r) => r.bottom > top && r.right > left && r.left < right);
  const bottom = Math.max(vh, ...below.map((r) => r.bottom));
  const CELL = 8;
  const cols = Math.max(1, Math.ceil((right - left) / CELL));
  const rows = Math.max(1, Math.ceil((bottom - top) / CELL));
  const grid = new Uint8Array(cols * rows);
  for (const r of below) {
    const c0 = Math.max(0, Math.floor((r.left - left) / CELL)),
      c1 = Math.min(cols, Math.ceil((r.right - left) / CELL));
    const r0 = Math.max(0, Math.floor((r.top - top) / CELL)),
      r1 = Math.min(rows, Math.ceil((r.bottom - top) / CELL));
    for (let y = r0; y < r1; y++) grid.fill(1, y * cols + c0, y * cols + c1);
  }
  /* the whole content area, then every section of at least a third of the viewport height: a dead corner
     inside one section (a short plan next to a long column) hides in the page wide quadrants */
  const QN = ["top left", "top right", "bottom left", "bottom right"];
  const areas = [{ name: "content area", r: { left, right, top, bottom } }];
  for (const el of all) {
    if (!el.matches("section, [data-gate-section]") || !visible(el)) continue;
    const r = el.getBoundingClientRect();
    /* a side column (narrower than half the content area) is a ragged list: its right edge is empty by nature (the
       settings "Über" links), a dead corner only reads as one in a section that spans the page */
    if (r.height >= vh / 3 && r.top >= top && r.width >= (right - left) / 2) areas.push({ name: `<${el.tagName.toLowerCase()}${el.id ? ` id="${el.id}"` : ""}>`, r });
  }
  /* an open sheet or dialog is judged on its own (dead area below): the page behind its scrim is not the state */
  const dlg = all.find((el) => el.matches('[role="dialog"]') && visible(el));
  for (const { name, r } of dlg ? [] : areas) {
    const a0 = Math.max(0, Math.floor((r.left - left) / CELL)),
      a1 = Math.min(cols, Math.ceil((r.right - left) / CELL));
    const b0 = Math.max(0, Math.floor((r.top - top) / CELL)),
      b1 = Math.min(rows, Math.ceil((r.bottom - top) / CELL));
    const mc = (a0 + a1) >> 1,
      mr = (b0 + b1) >> 1;
    const q = [
      [a0, mc, b0, mr],
      [mc, a1, b0, mr],
      [a0, mc, mr, b1],
      [mc, a1, mr, b1],
    ].map(([x0, x1, y0, y1]) => {
      let n = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) n += grid[y * cols + x];
      return n / Math.max(1, (x1 - x0) * (y1 - y0));
    });
    for (const [i, j] of [
      [0, 3],
      [1, 2],
      [2, 1],
      [3, 0],
    ]) {
      if (1 - q[i] > 0.92 && q[j] > 0.45) {
        reasons.push(`d: ${name}: ${QN[i]} quadrant is ${Math.round((1 - q[i]) * 100)} % empty while ${QN[j]} is ${Math.round(q[j] * 100)} % filled`);
      }
    }
  }
  const inView = below.filter((r) => r.top < vh);
  if (dlg) {
    /* the dialog is not a page: no span rule */
  } else if (inView.length) {
    const span = (Math.min(vh, Math.max(...inView.map((r) => r.bottom))) - Math.max(top, Math.min(...inView.map((r) => r.top)))) / vh;
    if (span < 0.3) reasons.push(`d: content spans ${(span * 100).toFixed(1)} % of the first viewport height (needs 30 %)`);
  } else reasons.push("d: no content below the header in the first viewport");
  /* d: dead area of an open sheet or dialog: the largest empty rectangle as a share of it (a sheet that is empty under
     three lines). It is measured on its own, the page behind its scrim does not count. */
  /* a full page is judged by balance and span above (a page may end early or hold a lone ruler); only an open sheet or dialog is
     a box of its own that must not hold a void */
  if ((dead && dlg) || measure) {
    const box = dlg ? dlg.getBoundingClientRect() : { left, right, top, bottom: vh }; /* measure on a page: diagnostics only */
    const R = { left: Math.max(0, box.left), right: Math.min(vw, box.right), top: Math.max(dlg ? 0 : top, box.top), bottom: Math.min(vh, box.bottom) };
    /* slotted content (the body of an af-sheet) sits in the dialog through its slot, not through its DOM parent */
    const inDialog = (el) => {
      for (let n = el; n; n = n.assignedSlot || parentOf(n)) if (n === dlg) return true;
      return false;
    };
    const own = inks.filter((r) => (dlg ? dlg !== r.el && inDialog(r.el) : true));
    const W = Math.max(1, Math.ceil((R.right - R.left) / CELL)),
      H = Math.max(1, Math.ceil((R.bottom - R.top) / CELL));
    const g = new Uint8Array(W * H);
    for (const r of own) {
      const c0 = Math.max(0, Math.floor((r.left - R.left) / CELL)),
        c1 = Math.min(W, Math.ceil((r.right - R.left) / CELL));
      const r0 = Math.max(0, Math.floor((r.top - R.top) / CELL)),
        r1 = Math.min(H, Math.ceil((r.bottom - R.top) / CELL));
      for (let y = r0; y < r1; y++) if (c1 > c0) g.fill(1, y * W + c0, y * W + c1);
    }
    /* largest all-empty rectangle: a histogram per row and a stack */
    const h = new Int32Array(W);
    let best = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) h[x] = g[y * W + x] ? 0 : h[x] + 1;
      const st = [];
      for (let x = 0; x <= W; x++) {
        const cur = x < W ? h[x] : 0;
        while (st.length && h[st[st.length - 1]] >= cur) {
          const ht = h[st.pop()];
          const wd = st.length ? x - st[st.length - 1] - 1 : x;
          best = Math.max(best, ht * wd);
        }
        st.push(x);
      }
    }
    const share = best / (W * H);
    if (measure) reasons.push(`z: dead ${share.toFixed(3)}`);
    else if (share > DEAD_MAX)
      reasons.push(`d: ${dlg ? "the open sheet or dialog" : "the first viewport"} has an empty area of ${Math.round(share * 100)} % (allowed ${Math.round(DEAD_MAX * 100)} %)`);
  }

  return reasons;
}

/**
 * Gates the state currently loaded in `page` at the page's current viewport.
 * @param {import("playwright").Page} page
 * @param {{ empty?: boolean, dead?: boolean, measure?: boolean }} [opts] empty: accepted and ignored (rule e is gone); dead: check the dead area of rule d, applied only while a sheet or dialog is open; measure: report the dead area share as "z: dead 0.123"
 *   instead of judging it
 * @returns {Promise<string[]>} reasons; empty when the state passes
 */
export async function gate(page, { dead = false, measure = false } = {}) {
  await page.evaluate(() => document.fonts && document.fonts.ready);
  const reasons = await page.evaluate(audit, { dead, measure, DEAD_MAX });
  const count = new Map();
  for (const r of reasons) count.set(r, (count.get(r) || 0) + 1);
  return [...count].map(([r, n]) => (n > 1 ? `${r} (${n} times)` : r));
}

/** Loads `url` at both gate viewports and gates it. Reasons are prefixed with the width. */
export async function gateUrl(browser, url, opts = {}) {
  const out = [];
  for (const vp of VIEWPORTS) {
    const page = await browser.newPage({ viewport: vp });
    try {
      await page.goto(url);
      for (const r of await gate(page, opts)) out.push(`${vp.width}: ${r}`);
    } finally {
      await page.close();
    }
  }
  return out;
}

const here = dirname(fileURLToPath(import.meta.url));
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { chromium } = await import("playwright");
  const selftest = process.argv.includes("--selftest");
  const dir = selftest ? join(here, "empty-gate-fixtures") : process.argv[2];
  if (!dir) {
    console.error("usage: node lab/empty-gate.mjs <folder> | --selftest");
    process.exit(2);
  }
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".html"))
    .sort();
  const browser = await chromium.launch();
  let bad = 0;
  try {
    for (const f of files) {
      const html = readFileSync(join(dir, f), "utf8");
      const meta = (n) => (html.match(new RegExp(`<meta name="${n}" content="([^"]*)"`)) || [])[1];
      const reasons = await gateUrl(browser, pathToFileURL(join(dir, f)).href, { dead: meta("gate-dead") === "1" });
      if (selftest) {
        const want = meta("gate-expect");
        const rules = [...new Set(reasons.map((r) => r.split(": ")[1]))];
        const ok = want === "pass" ? reasons.length === 0 : rules.length === 1 && rules[0] === want;
        if (!ok) bad++;
        console.log(`${ok ? "ok  " : "FAIL"} ${f} expects ${want}${reasons.length ? "\n       " + reasons.join("\n       ") : ""}`);
      } else {
        if (reasons.length) bad++;
        console.log(`${reasons.length ? "FAIL" : "ok  "} ${f}${reasons.length ? "\n       " + reasons.join("\n       ") : ""}`);
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`${files.length - bad} of ${files.length} ${selftest ? "fixtures as expected" : "states pass"}`);
  process.exit(bad ? 1 : 0);
}
