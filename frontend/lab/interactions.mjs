#!/usr/bin/env node
/**
 * Lab: interaction matrix. Drives the built bundle (mock transport), mostly at 390 px, and asserts
 * behaviour, not just pixels: sheets open and close, swipe between places, empty and loading and
 * offline states, capability hiding, the send flow, dark and English variants, and that every item of
 * the frame detail's ⋯ menu really takes the click at 1440x900, 1024x768 and in the 390 sheet.
 * Clicks go through the real mouse at the target's centre, so a covered target fails like it does for
 * a person. Every case also leaves a screenshot in --out.
 *
 *   npm run build:lab && npm run lab:interact -- --port 5186 --out <dir> [--only wall-tray]
 */
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { shoot, startServer } from "./lab-common.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] ?? "1"]] : acc), []));
const port = Number(args.port ?? 5186);
const out = resolve(args.out ?? join(here, "../.lab-out/interactions"));
mkdirSync(out, { recursive: true });

const server = await startServer(port);

const browser = await chromium.launch();
const failures = [];
let passed = 0;

/** Pierces every shadow root: all elements matching `selector`, optionally filtered by their text. */
const deep = (page, selector, text) =>
  page.evaluate(
    ([sel, tx]) => {
      const found = [];
      const walk = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.matches(sel) && (!tx || (el.textContent ?? "").includes(tx))) found.push(el);
          if (el.shadowRoot) walk(el.shadowRoot);
        }
      };
      walk(document);
      return found.length;
    },
    [selector, text ?? ""],
  );
/** Real mouse click at the centre of the first match (pierces shadow roots), so hit testing applies. */
const click = async (page, selector, text) => {
  const box = await page.evaluate(
    ([sel, tx]) => {
      const walk = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.matches(sel) && (!tx || (el.textContent ?? "").trim().startsWith(tx))) return el;
          if (el.shadowRoot) {
            const hit = walk(el.shadowRoot);
            if (hit) return hit;
          }
        }
        return null;
      };
      const el = walk(document);
      if (!el) return null;
      el.scrollIntoView({ block: "center", inline: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    [selector, text ?? ""],
  );
  if (!box) throw new Error(`nothing to click: ${selector} ${text ?? ""}`);
  await page.mouse.click(box.x, box.y);
};
/**
 * For every item of the open frame detail menu: is the deep elementFromPoint at its centre and at
 * 25 % of its height inside the item? Returns the items that are covered, with what covers them.
 */
const menuCovered = (page) =>
  page.evaluate(() => {
    const walk = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.localName === "af-frame-detail") return el;
        if (el.shadowRoot) {
          const hit = walk(el.shadowRoot);
          if (hit) return hit;
        }
      }
      return null;
    };
    const menu = walk(document)?.shadowRoot?.querySelector("af-menu");
    const items = [...(menu?.shadowRoot?.querySelectorAll(".pop .item, .sheet-list .item") ?? [])];
    const at = (x, y) => {
      let hit = document.elementFromPoint(x, y);
      while (hit?.shadowRoot) {
        const inner = hit.shadowRoot.elementFromPoint(x, y);
        if (!inner || inner === hit) break;
        hit = inner;
      }
      return hit;
    };
    const within = (el, item) => {
      for (let n = el; n; n = n.parentNode || n.host) if (n === item) return true;
      return false;
    };
    const name = (el) => (el ? `${el.localName}${typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : ""}` : "nothing");
    const covered = [];
    for (const item of items) {
      const r = item.getBoundingClientRect();
      for (const [label, y] of [["centre", r.top + r.height / 2], ["25 %", r.top + r.height / 4]]) {
        const hit = at(r.left + r.width / 2, y);
        if (!within(hit, item)) covered.push(`"${item.textContent.trim()}" at ${label} by ${name(hit)}`);
      }
    }
    return { count: items.length, covered };
  });
const checked = (page) =>
  page.evaluate(() => {
    const walk = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.localName === "button" && el.getAttribute("role") === "radio" && el.getAttribute("aria-checked") === "true") return el.textContent.trim();
        if (el.getAttribute("role") === "tab" && el.getAttribute("aria-selected") === "true") return el.textContent.trim();
        if (el.shadowRoot) {
          const hit = walk(el.shadowRoot);
          if (hit) return hit;
        }
      }
      return "";
    };
    return walk(document);
  });

async function scenario(name, { path, fixture = "default", dark = 0, lang = "de", viewport, sidebar = 0 }, run) {
  // --only <text> runs just the scenarios whose name contains it
  if (args.only && !name.includes(args.only)) return;
  // Wide cases run with a mouse and full motion, like a desktop browser; the rest at phone size.
  const device = viewport ? { viewport, hasTouch: false, reducedMotion: "no-preference" } : { viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" };
  const context = await browser.newContext({ ...device, deviceScaleFactor: 1, locale: lang === "en" ? "en-GB" : "de-DE" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`http://127.0.0.1:${port}/?mock=1&fixture=${fixture}&dark=${dark}&lang=${lang}&sidebar=${sidebar}&path=${path}`);
  await page.waitForTimeout(1200);
  const check = (ok, what) => {
    if (!ok) failures.push(`${name}: ${what}`);
  };
  try {
    await run(page, check);
  } catch (e) {
    failures.push(`${name}: threw ${e}`);
  }
  check(errors.length === 0, `console errors ${errors.slice(0, 2).join(" | ")}`);
  await shoot(page, join(out, `${name}.png`));
  passed += 1;
  await context.close();
}

await scenario("wall-sheet-open-close", { path: "/wall/place-wohnzimmer" }, async (page, check) => {
  check((await deep(page, "af-sheet[open]")) === 0, "no sheet before the tap");
  await click(page, "button.card");
  await page.waitForTimeout(600);
  check((await deep(page, "af-sheet[open]")) > 0, "tapping a frame opens the sheet");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);
  check((await deep(page, "af-sheet[open]")) === 0, "Escape closes the sheet");
});

await scenario("wall-swipe-places", { path: "/wall/place-wohnzimmer" }, async (page, check) => {
  const before = await checked(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: 260 }] });
  await touch("touchStart", 330);
  for (const x of [280, 220, 160, 100, 60]) await touch("touchMove", x);
  await touch("touchEnd", 60);
  await page.waitForTimeout(800);
  const after = await checked(page);
  check(before !== after && after !== "", `swiping changes the place (${before} to ${after})`);
});

await scenario("wall-no-places", { path: "/wall", fixture: "empty" }, async (page, check) => {
  check((await deep(page, "af-empty")) > 0, "empty wall shows the empty state");
});

await scenario("library-empty", { path: "/library", fixture: "empty" }, async (page, check) => {
  check((await deep(page, "af-empty")) > 0, "empty library shows the empty state");
});

await scenario("frames-loading", { path: "/frames", fixture: "booting" }, async (page, check) => {
  check((await deep(page, "af-frame-unit")) + (await deep(page, "af-skeleton")) + (await deep(page, ".tile.sk")) > 0, "booting shows frames or skeletons, never a blank page");
});

await scenario("frames-offline", { path: "/frames" }, async (page, check) => {
  check((await deep(page, 'af-page-header[fact*="offline"]')) > 0, "the offline frame is named in the page header");
});

await scenario("frames-offline-dark", { path: "/frames", dark: 1 }, async (page, check) => {
  check((await deep(page, "af-frame-unit")) >= 4, "all frames hang on the wall in dark");
});

await scenario("activity-rows-collapsed", { path: "/activity" }, async (page, check) => {
  const hidden = await page.evaluate(() => {
    const walk = (root, acc = []) => {
      for (const el of root.querySelectorAll(".detail[hidden]")) acc.push(getComputedStyle(el).display);
      for (const el of root.querySelectorAll("*")) if (el.shadowRoot) walk(el.shadowRoot, acc);
      return acc;
    };
    return walk(document);
  });
  check(hidden.length > 0 && hidden.every((v) => v === "none"), "collapsed row details are hidden");
});

await scenario("library-send-flow", { path: "/library" }, async (page, check) => {
  await page.mouse.click(65, 200);
  await page.waitForTimeout(600);
  await click(page, "button, af-button", "Senden");
  await page.waitForTimeout(600);
  check((await deep(page, "lib-send[open]")) > 0, "the viewer opens the send sheet");
});

await scenario("frame-detail-capabilities-unknown", { path: "/frames/AA0000000005", fixture: "unknown" }, async (page, check) => {
  check((await deep(page, "af-icon[name^=battery]")) === 0, "a frame without battery support shows no battery");
});

await scenario("library-nonadmin", { path: "/library", fixture: "nonadmin" }, async (page, check) => {
  check((await deep(page, "af-view-library")) > 0, "the library renders for a reader");
});

await scenario("settings-dark-en", { path: "/settings", dark: 1, lang: "en" }, async (page, check) => {
  check((await deep(page, "h2", "Requests today")) > 0, "English copy in dark");
  check((await deep(page, 'af-icon-button[current]')) > 0, "the settings button marks the current page");
});

await scenario("wall-dark-en", { path: "/wall/place-wohnzimmer", dark: 1, lang: "en" }, async (page, check) => {
  check((await deep(page, "af-wall-tabs")) > 0, "place tabs render in English dark");
});

/** Runs `fn` on every element matching `selector` in any shadow root and returns the results. */
const measure = (page, selector, fn) =>
  page.evaluate(
    ([sel, body]) => {
      const f = new Function("el", body);
      const out = [];
      const walk = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.matches(sel)) out.push(f(el));
          if (el.shadowRoot) walk(el.shadowRoot);
        }
      };
      walk(document);
      return out;
    },
    [selector, `return (${fn})(el);`],
  );

// A failed ticket at 390: the explanation takes the full width, the actions sit on their own line.
await scenario("ticket-explain-full-width", { path: "/frames/AA0000000004", fixture: "phases" }, async (page, check) => {
  const rows = await measure(page, "af-ticket", (el) => {
    const foot = el.shadowRoot?.querySelector(".foot");
    const explain = el.shadowRoot?.querySelector(".explain");
    return foot && explain && explain.textContent.trim() ? [explain.getBoundingClientRect().width, foot.getBoundingClientRect().width] : null;
  });
  const shown = rows.filter(Boolean);
  check(shown.length > 0, "a ticket with an explanation is on the page");
  check(shown.every(([w, foot]) => w >= foot - 1), `every explanation spans its ticket (${shown.map(([w, f]) => `${Math.round(w)}/${Math.round(f)}`).join(", ")})`);
});

// Activity at 1440: finished rows end their meta on the right edge, like the live phase bars.
await scenario("activity-meta-right-edge", { path: "/activity", fixture: "phases", viewport: { width: 1440, height: 900 } }, async (page, check) => {
  const gaps = await measure(page, "af-activity-row", (el) => {
    const row = el.shadowRoot?.querySelector(".row");
    const source = el.shadowRoot?.querySelector(".source");
    if (!row || !source || !source.textContent.trim()) return null;
    const range = document.createRange();
    range.selectNodeContents(source);
    return row.getBoundingClientRect().right - range.getBoundingClientRect().right;
  });
  const shown = gaps.filter((g) => g !== null);
  check(shown.length > 0, "rows with a source are listed");
  check(shown.every((g) => g <= 24), `the source text ends at the row's right edge (gaps ${shown.map(Math.round).join(", ")})`);
});

// Wall plates at 390: the next picture's line may take two lines, never more, and the state line is never cut.
await scenario("frame-plate-uncut", { path: "/frames", viewport: { width: 390, height: 844 } }, async (page, check) => {
  const lines = await measure(page, "af-frame-unit", (el) => {
    const span = el.shadowRoot?.querySelector(".next > span");
    return span ? { text: span.textContent.trim(), cut: span.scrollWidth > span.clientWidth + 1 } : null;
  });
  const cut = lines.filter((l) => l?.cut).map((l) => l.text);
  check(lines.length >= 4, "all frames are on the wall");
  check(cut.length === 0, `next lines are not cut sideways: ${cut.join("; ")}`);
});

// Tap to arm: a library picture, then "Hier zeigen" on a frame sends it there.
await scenario("frames-arm-and-send", { path: "/frames" }, async (page, check) => {
  await click(page, "button.tile");
  await page.waitForTimeout(300);
  check((await deep(page, ".armbar")) > 0, "tapping a library picture arms it with a prompt");
  check((await deep(page, ".target", "Hier zeigen")) >= 4, "every frame offers Hier zeigen");
  await click(page, "af-frame-unit");
  await page.waitForTimeout(600);
  check((await deep(page, ".armbar")) === 0, "choosing a frame ends the arm state");
});

// Drag with the mouse: dropping a library picture on a frame sends it.
await scenario("frames-drag-to-frame", { path: "/frames", viewport: { width: 1440, height: 900 } }, async (page, check) => {
  const tile = await page.locator("af-view-frames button.tile").first().boundingBox();
  const unit = await page.locator("af-view-frames af-frame-unit").first().boundingBox();
  check(!!tile && !!unit, "tray and wall are on the page");
  if (!tile || !unit) return;
  await page.mouse.move(tile.x + tile.width / 2, tile.y + tile.height / 2);
  await page.mouse.down();
  await page.mouse.move(tile.x + 40, tile.y - 40, { steps: 4 });
  await page.mouse.move(unit.x + unit.width / 2, unit.y + unit.height / 3, { steps: 8 });
  check((await deep(page, "af-frame-unit[drop]")) === 1, "the frame under the picture is marked as the drop target");
  await page.mouse.up();
  await page.waitForTimeout(400);
  check((await deep(page, "af-frame-unit[drop]")) === 0, "the mark clears after the drop");
});

// Wall tray (WALL-1, WALL-2): at every medium and wide width the strip shows at least three whole tiles,
// the send reason is never clamped, an overflowing strip fades its edge, and the dock floats above the tray.
for (const [width, height, dark, lang] of [
  [768, 1024, 0, "de"],
  [1024, 768, 1, "de"],
  [1440, 900, 0, "en"],
  [1920, 1080, 1, "en"],
]) {
  await scenario(`wall-tray-${width}${dark ? "-dark" : ""}-${lang}`, { path: "/wall/place-wohnzimmer", viewport: { width, height }, dark, lang }, async (page, check) => {
    const [tray] = await measure(page, "af-wall-picker.tray", (el) => {
      const root = el.shadowRoot;
      const strip = root?.querySelector(".strip");
      const why = root?.querySelector(".why");
      if (!strip) return null;
      const s = strip.getBoundingClientRect();
      const whole = [...strip.querySelectorAll(".tile")].filter((t) => {
        const r = t.getBoundingClientRect();
        return r.width > 0 && r.left >= s.left - 1 && r.right <= s.right + 1;
      }).length;
      const overflows = strip.scrollWidth > strip.clientWidth + 2;
      const mask = getComputedStyle(strip).maskImage || getComputedStyle(strip).webkitMaskImage || "none";
      return {
        whole,
        overflows,
        faded: mask !== "none",
        clamped: why ? why.scrollHeight > why.clientHeight + 1 || why.scrollWidth > why.clientWidth + 1 || getComputedStyle(why).webkitLineClamp !== "none" : false,
        why: why?.textContent.trim() ?? "",
        top: el.getBoundingClientRect().top,
      };
    });
    const [dock] = await measure(page, "af-dock", (el) => {
      const bar = el.shadowRoot?.querySelector(".summary");
      const r = bar?.getBoundingClientRect();
      return r && r.width > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
    });
    // the photo of the place on stage (not the one fading out)
    const photos = await measure(page, "af-wall-stage", (el) => {
      if (el.classList.contains("ghost")) return null;
      const r = el.shadowRoot?.querySelector(".photo")?.getBoundingClientRect();
      return r && r.width > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
    });
    const photo = photos.find(Boolean);
    check(!!tray, "the tray is on the page");
    if (!tray) return;
    check(tray.whole >= 3, `the strip shows at least three whole tiles (${tray.whole})`);
    check(!tray.clamped, `the send reason is shown in full ("${tray.why}")`);
    check(!tray.overflows || tray.faded, "an overflowing strip fades its edge instead of cutting a tile");
    check(!!dock, "the fixture has deliveries in flight, so the dock shows");
    if (dock) check(dock.bottom <= tray.top - 8, `the dock floats above the tray (dock bottom ${Math.round(dock.bottom)}, tray top ${Math.round(tray.top)})`);
    check(!!photo, "the stage shows the place's photo");
    if (dock && photo) {
      const w = Math.max(0, Math.min(dock.right, photo.right) - Math.max(dock.left, photo.left));
      const h = Math.max(0, Math.min(dock.bottom, photo.bottom) - Math.max(dock.top, photo.top));
      check(w * h === 0, `the dock never covers the stage photo (overlap ${Math.round(w)} x ${Math.round(h)} px, photo bottom ${Math.round(photo.bottom)}, dock top ${Math.round(dock.top)})`);
    }
  });
}

// With and without HA's sidebar: inside HA a 1440 window leaves the panel 1184 px, where the menu overlaps the page.
// At 390 the menu opens as the "Mehr" bottom sheet, which must sit above every block of the page.
for (const [viewport, sidebar] of [
  ...[{ width: 1440, height: 900 }, { width: 1024, height: 768 }].flatMap((v) => [[v, 0], [v, 1]]),
  [{ width: 390, height: 844 }, 0],
]) {
  await scenario(`frame-menu-hit-${viewport.width}${sidebar ? "-sidebar" : ""}`, { path: "/frames/AA0000000003", viewport, sidebar }, async (page, check) => {
    await click(page, "af-menu af-icon-button[slot=trigger]");
    await page.waitForTimeout(400);
    const { count, covered } = await menuCovered(page);
    check(count >= 3, `the ⋯ menu opens with its items (${count})`);
    check(covered.length === 0, `every menu item takes the click: ${covered.join("; ")}`);
    await click(page, ".item", "Rahmeneinstellungen");
    await page.waitForTimeout(600);
    check((await deep(page, "af-frame-settings[open]")) > 0, "clicking Rahmeneinstellungen opens the settings sheet");
  });
}

await browser.close();
server.close();
console.log(`${passed} scenarios, screenshots in ${out}`);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
