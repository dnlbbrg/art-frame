#!/usr/bin/env node
/**
 * Lab: every sheet and dialog of the panel, opened the way a person opens it, inside Home Assistant's
 * frame (harness ?ha=1), at 390, 768, 1024, 1440 and 1920 px, light and dark, German and English,
 * with and without the reconnect banner. For each open sheet it asserts:
 *   - the scrim covers the whole panel box (a modal sheet), never just a page box,
 *   - desktop panels keep the same gap on every side (side sheet, docked sheet, dialog centred),
 *   - every visible corner of the panel is rounded (the top two of a bottom sheet),
 *   - an open banner is never covered by the panel,
 *   - no text inside the sheet is cut (ellipsis, running out of the panel sideways, or a body that
 *     scrolls while the panel still leaves room above it; no body scrolls with more than 25 % of the
 *     viewport empty above the panel, whatever its detent) or flush against a panel side,
 *   - no panel touches the top edge (24 px at least, below the banner too; a bottom sheet keeps 64),
 *   - the banner band is not dimmed by the scrim (the reconnect state stays readable),
 *   - on a phone the footer's actions sit side by side in equal columns, and every list option of
 *     a filter register is a full touch target (44 px),
 *   - a register row that runs out of its box fades at the edge it continues on,
 *   - case checks (`expect`): the upload in an empty picker, the reason under a disabled Senden,
 *     the footer pair (a bordered Abbrechen next to the primary action) at every width,
 *   - on a touch screen (cases marked `touch`) no text field takes the first focus,
 *   - the hover, fields and tooltips gates (lab/gates/) find nothing in the open sheet
 *   - the alignment gate (lab/gates/alignment.mjs) finds nothing: buttons side by side of one height, one text start
 *     per list and menu, headings on the x of their rows,
 *   - Escape closes the topmost sheet and focus comes back to an element that is still there; with
 *     two sheets stacked, it lands inside the sheet that stays open.
 * Writes a PNG per case and results.json (results-only-<names>.json with --only) to --out; exits 1
 * on any failure.
 *
 *   LAB_BUNDLE=<scratch build> node lab/dialogs.mjs --port 5354 --out <dir> [--widths 390,1440] [--only picker]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { shoot, startServer } from "./lab-common.mjs";
import { failures, inPage as alignment } from "./gates/alignment.mjs";
import { hoverFailures } from "./gates/hover.mjs";
import { fieldFailures } from "./gates/fields.mjs";
import { tipFailures } from "./gates/tooltips.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);
const port = Number(args.port ?? 5354);
const out = resolve(args.out ?? ".lab-out/dialogs");
const widths = (args.widths ?? "390,768,1024,1440,1920").split(",").map(Number);
const themes = (args.themes ?? "light,dark").split(",");
const langs = (args.langs ?? "de,en").split(",");
const banners = (args.banners ?? "off,on").split(",");
const GAP = 24;
// every bottom sheet keeps this much room above it (af-sheet --_inset without a notch)
const BOTTOM_INSET = 64;
mkdirSync(out, { recursive: true });

/**
 * In the page: click the element at a path of selectors through the panel's shadow trees, each one
 * found inside the one before ("af-frame-detail >> af-button[variant=primary]"), optionally with text.
 */
const CLICK = ([path, text]) => {
  const all = (root, acc = []) => {
    for (const el of root.querySelectorAll("*")) {
      acc.push(el);
      if (el.shadowRoot) all(el.shadowRoot, acc);
    }
    return acc;
  };
  let scope = [document.querySelector("artframe-studio-panel").shadowRoot];
  const parts = path.split(" >> ");
  let hit = null;
  for (const [i, sel] of parts.entries()) {
    const found = scope.flatMap((root) => all(root)).filter((el) => el.matches(sel) && (i < parts.length - 1 || !text || (el.textContent ?? "").includes(text)));
    if (!found.length) return false;
    hit = found[0];
    scope = [hit.shadowRoot ?? hit, hit];
  }
  hit.scrollIntoView({ block: "nearest" });
  const r = hit.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
/**
 * A real pointer click at the element's centre, so focus moves the way it does for a person. The
 * opener may still be on its way (a lazy chunk, a banner sliding in on a busy machine): look again
 * for a few seconds before calling it missing.
 */
const click = (selector, text, { retry = true } = {}) => async (page) => {
  let at = false;
  for (let tries = 0; tries < (retry ? 20 : 1) && !at; tries += 1) {
    at = await page.evaluate(CLICK, [selector, text ?? ""]);
    if (!at) await page.waitForTimeout(250);
  }
  if (!at) return false;
  await page.mouse.click(at.x, at.y);
  return true;
};
const hover = (selector) => async (page) => {
  const at = await page.evaluate(CLICK, [selector, ""]);
  if (at) await page.mouse.move(at.x, at.y);
  return !!at;
};
const menuItem = (de, en) => async (page, lang) => {
  await click("af-frame-detail >> af-menu >> af-icon-button")(page);
  await page.waitForTimeout(500);
  return click("af-menu >> .item", lang === "en" ? en : de)(page);
};

/** Every sheet and dialog: where it lives and how a person opens it. `query` adds harness params. */
const SHEETS = [
  { name: "picker", route: "frames/AA0000000003", expect: ["footer-pair"], open: click("af-frame-detail >> af-button[variant=primary]") },
  { name: "picker-landscape", route: "frames/AA0000000002", open: click("af-frame-detail >> af-button[variant=primary]") },
  {
    name: "picker-search-empty",
    route: "frames/AA0000000003",
    expect: ["upload", "reason"],
    open: async (page) => {
      await openPicker(page);
      await page.evaluate(() => {
        const all = (root, acc = []) => {
          for (const el of root.querySelectorAll("*")) {
            acc.push(el);
            if (el.shadowRoot) all(el.shadowRoot, acc);
          }
          return acc;
        };
        const field = all(document.querySelector("artframe-studio-panel").shadowRoot).find((el) => el.matches("af-field[variant=search]") && el.getRootNode().host?.localName === "af-frame-picker");
        const input = field?.shadowRoot?.querySelector("input");
        if (input) {
          input.value = "zzzzqq";
          input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
        }
      });
      await page.waitForTimeout(700);
      return true;
    },
  },
  // a picture chosen: the preview shows it, and on a phone the options open above the buttons
  {
    name: "picker-chosen",
    route: "frames/AA0000000003",
    expect: ["footer-pair"],
    open: async (page) => (await openPicker(page)) && click("af-frame-picker >> af-thumb.tile")(page),
  },
  // the library has no picture yet: the picker takes uploads in place
  { name: "picker-empty-library", route: "frames/AA0000000003", fixture: "nopictures", expect: ["upload", "reason"], open: openPicker },
  // an album nobody filled yet ("Urlaub 2026" in the default fixture): uploads go into it
  {
    name: "picker-empty-album",
    route: "frames/AA0000000003",
    expect: ["upload", "reason"],
    open: async (page) => {
      await openPicker(page);
      // the album is the last option of the register: scrolled into view, so its row shows the left fade
      return click("af-frame-picker >> af-filter-register >> button", "Urlaub 2026")(page);
    },
  },
  // the picker's album register at its narrowest, scrolled to its end: both edges must say where it continues
  {
    name: "picker-albums-scrolled",
    route: "frames/AA0000000003",
    narrow: true,
    expect: ["register-fades"],
    open: async (page) => {
      await openPicker(page);
      await page.evaluate(() => {
        const all = (root, acc = []) => {
          for (const el of root.querySelectorAll("*")) {
            acc.push(el);
            if (el.shadowRoot) all(el.shadowRoot, acc);
          }
          return acc;
        };
        const reg = all(document.querySelector("artframe-studio-panel").shadowRoot).find((el) => el.localName === "af-filter-register" && el.getRootNode().host?.localName === "af-frame-picker");
        const row = reg?.shadowRoot?.querySelector(".inline");
        if (row) row.scrollLeft = (row.scrollWidth - row.clientWidth) / 2;
      });
      await page.waitForTimeout(300);
      return true;
    },
  },
  { name: "settings", route: "frames/AA0000000003", open: menuItem("Rahmeneinstellungen", "Frame settings") },
  // the same sheet on a tablet: it starts on its title, never on the Name field (no keyboard over it)
  { name: "settings-touch", route: "frames/AA0000000003", touch: true, open: menuItem("Rahmeneinstellungen", "Frame settings") },
  { name: "schedule-editor-touch", route: "schedules/new", touch: true, focusMayLeave: true, open: async () => true },
  { name: "confirm", route: "frames/AA0000000003", open: menuItem("Ältestes Bild vom Rahmen löschen", "Delete oldest") },
  {
    name: "lib-send",
    route: "library",
    open: async (page) => {
      if ((page.viewportSize()?.width ?? 0) < 600) {
        await click("lib-grid >> af-thumb.tile")(page);
        await page.waitForTimeout(900);
        return click("lib-viewer >> af-button[icon=send]")(page);
      }
      await hover("lib-grid >> af-thumb.tile")(page);
      await page.waitForTimeout(400);
      return click("lib-grid >> af-icon-button[icon=send]")(page);
    },
  },
  // opened by a key with nothing focused: focus has nowhere to go back to. Below 600 px the panel
  // ignores keys, so the lab opens it through the shell's state to see it as a bottom sheet there too.
  {
    name: "shortcuts",
    route: "frames",
    focusMayLeave: true,
    open: async (page) => {
      if ((page.viewportSize()?.width ?? 0) >= 600) return (await page.keyboard.press("Shift+Slash"), true);
      return page.evaluate(() => {
        const panel = document.querySelector("artframe-studio-panel");
        if (!("shortcutsOpen" in panel)) return false;
        panel.shortcutsOpen = true;
        return true;
      });
    },
  },
  { name: "activity-filter", route: "activity", narrow: true, open: click("af-view-activity >> .tools af-icon-button[icon=sliders]") },
  // the import (a sized dialog, a full bottom sheet on a phone), opened from the page header or, on a phone, the add sheet
  { name: "import", route: "library", open: openImport },
  // the library's add sheet on a phone (photos, camera, from media)
  { name: "add", route: "library", narrow: true, open: openAdd },
  // a sheet opened from a sheet: the import's album menu is a bottom sheet on a phone. Escape closes
  // the menu only, and focus lands inside the import, never behind it.
  {
    name: "import-menu-stacked",
    route: "library",
    narrow: true,
    stacked: true,
    open: async (page, lang) => {
      if (!(await openImport(page, lang))) return false;
      await page.waitForTimeout(700);
      return click("lib-import >> af-menu >> af-button")(page);
    },
  },
  // the hint answers itself when its dialog closes: the opener goes away with it
  // the frame's more menu: a bottom sheet as tall as its items on a phone
  { name: "frame-menu", route: "frames/AA0000000003", narrow: true, open: click("af-frame-detail >> af-menu >> af-icon-button") },
  // the delivery dock opens its tickets in a sheet on a phone
  { name: "dock", route: "frames", narrow: true, open: click("af-dock >> button.bar") },
  // the schedule editor (a full sheet on a phone) opens from its address: nothing on the page had focus
  { name: "schedule-editor", route: "schedules/new", focusMayLeave: true, expect: ["footer-pair"], open: async () => true },
  // one look, no retry: the English case once failed and was hidden behind a retry;
  // without it all 20 cases (5 widths, light and dark, de and en) found the hint at once
  { name: "theme-hint", route: "frames", noFrame: true, focusMayLeave: true, query: { ha: "default" }, open: async (page, lang) => click("af-theme-hint >> button.take", lang === "en" ? "Use the theme" : "Thema übernehmen", { retry: false })(page) },
];

async function openPicker(page) {
  const ok = await click("af-frame-detail >> af-button[variant=primary]")(page);
  await page.waitForTimeout(600);
  return ok;
}

async function openAdd(page) {
  return click("af-icon-button[icon=upload]")(page);
}

async function openImport(page, lang) {
  if ((page.viewportSize()?.width ?? 0) < 600) {
    if (!(await openAdd(page))) return false;
    await page.waitForTimeout(700);
    return click("af-view-library >> .sheet-rows button", lang === "en" ? "From media" : "Aus Medien")(page);
  }
  return click("af-view-library >> af-page-header af-button[icon=media]")(page);
}
const only = args.only ? args.only.split(",") : null;

/** In the page: measure the topmost open sheet. */
const MEASURE = () => {
  // the smallest inset of text from a panel side (the tightest sheet body pads 16 px)
  const EDGE_INSET = 12;
  const panel = document.querySelector("artframe-studio-panel");
  const all = (root, acc = []) => {
    for (const el of root.querySelectorAll("*")) {
      acc.push(el);
      if (el.shadowRoot) all(el.shadowRoot, acc);
    }
    return acc;
  };
  const els = all(panel.shadowRoot);
  const sheets = els.filter((el) => (el.localName === "af-sheet" || el.localName === "af-dialog") && el.open && el.shadowRoot?.querySelector(".panel"));
  const sheet = sheets.at(-1);
  if (!sheet) return { open: false };
  const layer = sheet.shadowRoot.querySelector(".layer");
  const box = sheet.shadowRoot.querySelector(".panel");
  const scrim = sheet.shadowRoot.querySelector(".scrim");
  const host = panel.getBoundingClientRect();
  const view = { top: Math.max(0, host.top), left: Math.max(0, host.left), right: Math.min(innerWidth, host.right), bottom: Math.min(innerHeight, host.bottom) };
  const r = box.getBoundingClientRect();
  const s = scrim?.getBoundingClientRect();
  const cs = getComputedStyle(box);
  const mode = [...layer.classList].find((c) => c.startsWith("mode-"))?.slice(5);
  const banners = els.filter((el) => el.localName === "af-banner" && el.open).map((b) => b.getBoundingClientRect()).filter((b) => b.height > 2);
  const bannerBottom = Math.max(0, ...banners.map((b) => b.bottom));
  // cut text: an ellipsis in use, or text running out of the panel sideways
  const cut = [];
  for (const el of all(sheet.shadowRoot).concat(all(sheet))) {
    if (!(el instanceof HTMLElement) || !el.getClientRects().length) continue;
    // a button label lives in a slot: its own text check would never see it cut
    if (el.localName === "af-button") {
      const label = el.shadowRoot?.querySelector(".label");
      if (label && label.scrollWidth > label.clientWidth + 1) cut.push(`button label: "${el.textContent.trim().slice(0, 40)}"`);
    }
    const ecs = getComputedStyle(el);
    if (ecs.visibility === "hidden" || ecs.display === "none") continue;
    // a tooltip open in the top layer (af-tooltip's popover) is never clipped by the panel
    if (el.closest(":popover-open")) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    if (ecs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) cut.push(`ellipsis: ${el.localName}.${el.className} "${el.textContent.trim().slice(0, 40)}"`);
    const er = el.getBoundingClientRect();
    // a register scrolls sideways on purpose: what runs out of it can be scrolled to
    if (er.width > 0 && (er.right > r.right + 1 || er.left < r.left - 1) && el.getRootNode().host?.localName !== "af-filter-register") cut.push(`outside: ${el.localName}.${el.className} "${el.textContent.trim().slice(0, 40)}"`);
    // flush: the glyphs themselves (not a padded row box) sit closer to the panel's side than EDGE_INSET
    else if (el.getRootNode().host?.localName !== "af-filter-register") {
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        const tr = range.getBoundingClientRect();
        // what a scroll box (a code block) hides is scrolled to, so only the shown part counts
        let { left, right } = tr;
        for (let a = el; a && a !== box; a = a.parentElement ?? a.getRootNode().host) {
          if (getComputedStyle(a).overflowX === "visible") continue;
          const ar = a.getBoundingClientRect();
          left = Math.max(left, ar.left);
          right = Math.min(right, ar.right);
        }
        if (tr.width > 0 && (left - r.left < EDGE_INSET || r.right - right < EDGE_INSET)) {
          cut.push(`flush: ${el.localName}.${el.className} "${n.textContent.trim().slice(0, 40)}" ${Math.round(left - r.left)}px left, ${Math.round(r.right - right)}px right`);
          break;
        }
      }
    }
  }
  // cut from below: the body scrolls while the panel still leaves room above it (half the screen
  // empty and the card being confirmed hidden under the footer). Exempt: a bottom sheet at peek
  // stops at half height on purpose and is dragged up to full; a sized dialog
  // stops at its own height and scrolls its well between fades. A plain dialog is never exempt.
  const body = sheet.shadowRoot.querySelector(".body");
  const peek = mode === "bottom" && sheet.detent === "peek";
  const sized = mode === "dialog" && layer.classList.contains("framed");
  // a docked panel starts below the app toolbar (the layer's top padding minus its gap): that
  // toolbar is page, not room the panel could grow into
  const ceiling = mode === "docked" ? layer.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(layer).paddingTop) - 24 : Math.max(view.top, bannerBottom);
  // a bottom sheet keeps its 64 px top inset (BOTTOM_INSET), any other panel its 24 px gap
  const roomAbove = r.top - ceiling - (mode === "bottom" ? 64 : 24);
  const scrolls = body && body.scrollHeight > body.clientHeight + 1;
  if (scrolls && !peek && !sized && roomAbove > 8)
    cut.push(`below: body shows ${body.clientHeight} of ${body.scrollHeight}px with ${Math.round(roomAbove)}px free above the panel`);
  // whatever the detent: a body never scrolls while more than a quarter of the screen above it is empty
  const empty = r.top - Math.max(view.top, bannerBottom);
  if (scrolls && empty > 0.25 * (view.bottom - view.top))
    cut.push(`peek: body scrolls with ${Math.round(empty)}px (${Math.round((100 * empty) / (view.bottom - view.top))} %) empty above the panel`);
  // the banner band: the scrim's dimming leaves it out (--_bt to --_top on the layer)
  let bannerDimmed = false;
  if (banners.length && scrim) {
    const lt = layer.getBoundingClientRect().top;
    const bt = Number.parseFloat(layer.style.getPropertyValue("--_bt")) || 0;
    const bb = Number.parseFloat(layer.style.getPropertyValue("--_top")) || 0;
    const clip = getComputedStyle(scrim, "::before").clipPath;
    // only a banner a person can see counts (a full-screen view such as the library viewer may lie over it);
    // the sheets' scrims leave the hit test for that look, as in the panel itself
    const layers = els.filter((el) => (el.localName === "af-sheet" || el.localName === "af-dialog") && el.open).map((el) => el.shadowRoot.querySelector(".layer")).filter(Boolean);
    for (const l of layers) l.style.setProperty("--_hit", "none");
    const seen = (b, x, y) => {
      let hit = document.elementFromPoint(x, y);
      while (hit?.shadowRoot) {
        const inner = hit.shadowRoot.elementFromPoint(x, y);
        if (!inner || inner === hit) break;
        hit = inner;
      }
      for (let n = hit; n; n = n.assignedSlot ?? n.parentNode ?? n.host ?? null) if (n === b) return true;
      return false;
    };
    const open = els.filter((el) => el.localName === "af-banner" && el.open);
    const sight = open.filter((b) => {
      const br = b.getBoundingClientRect();
      return br.height > 2 && seen(b, br.left + br.width / 2, br.top + br.height / 2);
    });
    for (const l of layers) l.style.removeProperty("--_hit");
    for (const b of sight.map((x) => x.getBoundingClientRect())) if (b.top < lt + bt - 1 || b.bottom > lt + bb + 1 || !clip.includes("evenodd")) bannerDimmed = true;
  }
  // the footer on a phone: actions on one row share it in equal columns
  const footer = [];
  if (mode === "bottom") {
    const slot = sheet.shadowRoot.querySelector("footer slot");
    const buttons = (slot?.assignedElements() ?? []).flatMap((el) => (el.localName === "af-button" || el.localName === "af-send-button" ? [el] : [...el.querySelectorAll("af-button, af-send-button")])).filter((b) => b.getClientRects().length && !b.closest("af-menu, af-segmented"));
    const rows = new Map();
    for (const b of buttons) {
      const br = b.getBoundingClientRect();
      const key = Math.round(br.top);
      rows.set(key, [...(rows.get(key) ?? []), br]);
    }
    for (const row of rows.values()) {
      if (row.length < 2) continue;
      const w = row.map((x) => Math.round(x.width));
      if (Math.max(...w) - Math.min(...w) > 1) footer.push(`footer buttons not equal: ${w.join(" / ")}`);
    }
  }
  // list options of a filter register in a bottom sheet are touch targets
  const targets = [];
  if (mode === "bottom") {
    for (const reg of all(sheet).concat(all(sheet.shadowRoot)).filter((el) => el.localName === "af-filter-register" && el.getAttribute("variant") === "list")) {
      for (const btn of reg.shadowRoot.querySelectorAll(".list button")) {
        const h = btn.getBoundingClientRect().height;
        if (h < 44 - 0.5) targets.push(`register option "${btn.textContent.trim().slice(0, 20)}" ${h}px`);
      }
    }
  }
  // an inline register that runs out of its box fades at each edge it continues on
  const fades = [];
  for (const reg of all(sheet).concat(all(sheet.shadowRoot)).filter((el) => el.localName === "af-filter-register" && el.getAttribute("variant") !== "list")) {
    const row = reg.shadowRoot.querySelector(".inline");
    if (!row || row.scrollWidth <= row.clientWidth + 1) continue;
    const mask = getComputedStyle(row).maskImage || getComputedStyle(row).webkitMaskImage;
    const more = { left: row.scrollLeft > 1, right: row.scrollLeft + row.clientWidth < row.scrollWidth - 1 };
    const stops = mask === "none" ? [] : mask.match(/rgba?\([^)]*\)|transparent/g) ?? [];
    const leftFade = mask !== "none" && /transparent|rgba\(0, 0, 0, 0\)/.test(stops[0] ?? "");
    const rightFade = mask !== "none" && /transparent|rgba\(0, 0, 0, 0\)/.test(stops.at(-1) ?? "");
    if (more.left !== leftFade || more.right !== rightFade) fades.push(`register fades left ${leftFade} right ${rightFade}, more left ${more.left} right ${more.right}`);
  }
  // the footer pair at any width: the variants of the footer's buttons, in order
  const pair = [...(sheet.shadowRoot.querySelector("footer slot")?.assignedElements() ?? [])]
    .flatMap((el) => (el.localName === "af-button" || el.localName === "af-send-button" ? [el] : [...el.querySelectorAll("af-button, af-send-button")]))
    .filter((b) => b.getClientRects().length && !b.closest("af-menu, af-segmented, .fix"))
    .map((b) => ({ text: b.textContent.trim(), variant: b.localName === "af-send-button" ? "send" : b.getAttribute("variant") || "secondary" }));
  // case expectations: the upload in place, and the reason a disabled Senden gives
  const uploads = all(sheet).filter((el) => el.localName === "af-picker-upload" && el.getClientRects().length).length;
  const reasonText = all(sheet).filter((el) => el.matches?.("p.summary") && el.getClientRects().length).map((el) => el.textContent.trim()).join(" ");
  return {
    open: true,
    heading: sheet.heading,
    mode,
    count: sheets.length,
    panel: { top: r.top, left: r.left, right: r.right, bottom: r.bottom },
    view,
    scrim: s ? { top: s.top, left: s.left, right: s.right, bottom: s.bottom } : null,
    radius: [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map((v) => Number.parseFloat(v)),
    bannerBottom,
    bannerDimmed,
    footer,
    pair,
    targets,
    fades,
    uploads,
    reasonText,
    cut,
  };
};

const DEEP_ACTIVE = () => {
  let a = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  if (!a) return null;
  // inside an open sheet's panel, across shadow roots and slots
  let inSheet = false;
  for (let n = a; n; n = n.assignedSlot ?? n.parentNode ?? n.host ?? null) {
    if ((n.localName === "af-sheet" || n.localName === "af-dialog") && n.open) inSheet = true;
  }
  return { tag: a.localName, connected: a.isConnected, body: a === document.body, inSheet };
};

const near = (a, b, tol = 1.5) => Math.abs(a - b) <= tol;

function check(m, vp, sheet) {
  const fails = [];
  if (!m.open) return ["did not open"];
  const { panel: p, view: v } = m;
  if (m.mode !== "docked") {
    if (!m.scrim) fails.push("no scrim");
    else if (!near(m.scrim.top, v.top) || !near(m.scrim.left, v.left) || !near(m.scrim.right, v.right) || !near(m.scrim.bottom, v.bottom))
      fails.push(`scrim ${JSON.stringify(m.scrim)} != panel box ${JSON.stringify(v)}`);
  }
  const top = Math.max(v.top, m.bannerBottom);
  if (m.bannerBottom && p.top < m.bannerBottom - 1) fails.push(`panel top ${p.top} covers the banner (bottom ${m.bannerBottom})`);
  if (m.mode === "bottom") {
    if (!(m.radius[0] > 0 && m.radius[1] > 0)) fails.push(`bottom sheet top corners ${m.radius}`);
    if (!near(p.left, v.left) || !near(p.right, v.right) || !near(p.bottom, v.bottom)) fails.push(`bottom sheet not on the bottom edge ${JSON.stringify(p)}`);
  } else {
    if (!m.radius.every((x) => x > 0)) fails.push(`corners ${m.radius}`);
    const right = v.right - p.right;
    const bottom = v.bottom - p.bottom;
    const left = p.left - v.left;
    const topGap = p.top - top;
    if (m.mode === "side" || m.mode === "docked") {
      if (!near(right, GAP) || !near(bottom, GAP)) fails.push(`${m.mode} gaps right ${right} bottom ${bottom}`);
      if (m.mode === "side" && !near(topGap, GAP)) fails.push(`side gap top ${topGap}`);
    }
    if (m.mode === "dialog") {
      if (!near(left, right, 2)) fails.push(`dialog not centred: left ${left} right ${right}`);
      if (left < GAP - 1 || topGap < GAP - 1 || bottom < GAP - 1) fails.push(`dialog gaps left ${left} top ${topGap} bottom ${bottom}`);
    }
  }
  for (const c of m.cut) fails.push(`cut text ${c}`);
  // no panel touches the top edge: the same 24 px a bottom sheet keeps at full height
  if (p.top - top < GAP - 1) fails.push(`panel touches the top edge: ${Math.round(p.top - top)}px below ${m.bannerBottom ? "the banner" : "the top"}`);
  else if (m.mode === "bottom" && p.top - top < BOTTOM_INSET - 1) fails.push(`bottom sheet only ${Math.round(p.top - top)}px below ${m.bannerBottom ? "the banner" : "the top"} (at least ${BOTTOM_INSET})`);
  if (m.bannerDimmed) fails.push("the banner is dimmed by the scrim");
  fails.push(...m.footer, ...m.targets, ...m.fades);
  for (const e of sheet.expect ?? []) {
    if (e === "upload" && !m.uploads) fails.push("no upload in place");
    if (e === "reason" && !m.reasonText) fails.push("disabled Senden without a visible reason");
    if (e === "register-fades" && m.fades.length) fails.push("register fades wrong");
    if (e === "footer-pair") {
      const main = m.pair.filter((b) => b.variant === "primary" || b.variant === "send");
      const rest = m.pair.filter((b) => !main.includes(b));
      if (main.length !== 1 || !rest.length || rest.some((b) => b.variant !== "secondary")) fails.push(`footer pair: ${m.pair.map((b) => `${b.text} (${b.variant})`).join(", ")}`);
    }
  }
  void vp;
  return fails;
}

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
      // a finger as the main pointer (pointer: coarse), for the cases marked `touch`
      const touchContext = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: theme, reducedMotion: "reduce", locale: "de-DE", hasTouch: true });
      try {
        for (const lang of langs) {
          for (const banner of banners) {
            for (const sheet of SHEETS) {
              if (only && !only.includes(sheet.name)) continue;
              if ((sheet.wide && narrow) || (sheet.narrow && !narrow)) continue;
              if (sheet.name === "theme-hint" && banner === "on") continue;
              const page = await (sheet.touch ? touchContext : context).newPage();
              // one context per theme: start every case with no stored answers (the theme hint hides once answered)
              await page.addInitScript(() => localStorage.clear());
              const errors = [];
              page.on("pageerror", (e) => errors.push(String(e)));
              page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
              // without HA's frame (the theme hint needs ?ha=default) the panel still sits beside HA's sidebar on wide screens
              const q = new URLSearchParams({ mock: "1", fixture: sheet.fixture ?? "default", dark: theme === "dark" ? "1" : "0", path: `/${sheet.route}`, lang, ...(sheet.noFrame ? (width >= 870 ? { sidebar: "1" } : {}) : { ha: "1" }), ...(sheet.query ?? {}) });
              const file = `${sheet.name}-w${width}-${theme}-${lang}${banner === "on" ? "-banner" : ""}.png`;
              let fails = [];
              let measured = null;
              try {
                await page.goto(`http://127.0.0.1:${port}/?${q}`, { waitUntil: "networkidle" });
                await page.evaluate(() => document.fonts.ready);
                await page.waitForFunction(() => {
                  const o = document.querySelector("artframe-studio-panel")?.shadowRoot?.querySelector("af-router-outlet");
                  return !!o?.shadowRoot?.querySelector('section.layer[data-state="active"] .column > :not(af-skeleton-gate)');
                }, null, { timeout: 8000 }).catch(() => {});
                await page.waitForTimeout(900);
                if (banner === "on") {
                  await page.evaluate(() => document.querySelector("artframe-studio-panel").store.setConnected(false));
                  await page.waitForTimeout(400);
                }
                const opened = await sheet.open(page, lang);
                await page.waitForTimeout(900);
                measured = await page.evaluate(MEASURE);
                fails = opened === false ? ["opener not found"] : check(measured, vp, sheet);
                fails.push(...failures(await page.evaluate(`(${alignment})()`)).map((f) => `alignment: ${f}`));
                // on a touch screen no text field takes the first focus: the keyboard would cover the sheet
                if (sheet.touch) {
                  const first = await page.evaluate(DEEP_ACTIVE);
                  if (first && ["input", "textarea"].includes(first.tag)) fails.push(`touch: a text field has the first focus (${first.tag})`);
                }
                await shoot(page, join(out, file));
                // the interaction gates move the mouse and the focus: they run after the shot and give the focus back,
                // so the Escape and focus checks below see the sheet as the person left it
                if (measured.open) {
                  const held = await page.evaluateHandle(() => {
                    let a = document.activeElement;
                    while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
                    return a;
                  });
                  fails.push(...(await hoverFailures(page)).map((f) => `hover: ${f}`));
                  fails.push(...(await fieldFailures(page)).map((f) => `fields: ${f}`));
                  fails.push(...(await tipFailures(page)).map((f) => `tooltips: ${f}`));
                  await held.evaluate((a) => a?.focus?.({ preventScroll: true }));
                }
                if (measured.open) {
                  const before = measured.count;
                  if (sheet.stacked && before < 2) fails.push(`stacked: only ${before} sheet open`);
                  await page.keyboard.press("Escape");
                  await page.waitForTimeout(700);
                  const after = await page.evaluate(MEASURE);
                  const count = after.open ? after.count : 0;
                  if (count !== before - 1) fails.push(`Escape left ${count} of ${before} sheets open`);
                  const focus = await page.evaluate(DEEP_ACTIVE);
                  if (!sheet.focusMayLeave && (!focus || !focus.connected || focus.body)) fails.push(`focus after close: ${JSON.stringify(focus)}`);
                  // a sheet that stays open keeps the focus: never behind it on the page
                  if (count > 0 && focus && !focus.inSheet) fails.push(`focus left the open sheet: ${JSON.stringify(focus)}`);
                  if (sheet.stacked && count > 0) {
                    await page.keyboard.press("Escape");
                    await page.waitForTimeout(700);
                    const last = await page.evaluate(MEASURE);
                    if (last.open) fails.push(`second Escape left ${last.count} sheets open`);
                    const back = await page.evaluate(DEEP_ACTIVE);
                    if (!back || !back.connected || back.body) fails.push(`focus after the last close: ${JSON.stringify(back)}`);
                  }
                }
              } catch (err) {
                fails.push(String(err));
              }
              fails.push(...errors.map((e) => `console: ${e}`));
              results.cases.push({ file, sheet: sheet.name, width, theme, lang, banner, mode: measured?.mode, fails });
              results.failures += fails.length ? 1 : 0;
              if (fails.length) console.log(`FAIL ${file}: ${fails.join("; ")}`);
              await page.close();
            }
          }
        }
      } finally {
        await context.close();
        await touchContext.close();
      }
    }
  }
} finally {
  await browser?.close();
  server.close();
}
// a partial rerun (--only) writes its own file and never hides the full run's results
const resultsFile = only ? `results-only-${only.join("+")}.json` : "results.json";
writeFileSync(join(out, resultsFile), JSON.stringify(results, null, 2));
console.log(`${results.cases.length} cases, ${results.failures} failing; shots and results.json in ${out}`);
process.exit(results.failures ? 1 : 0);
