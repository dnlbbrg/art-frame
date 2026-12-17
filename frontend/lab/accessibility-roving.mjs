/**
 * The roving and announcing patterns of lab/accessibility.mjs, driven with real key presses. One line per problem:
 *
 *   tabs      the place tabs of the wall are one tab stop; arrows wrap, Home and End jump, the chosen tab follows the focus.
 *   grid      the library grid: arrows move the focus between pictures, Space chooses, Shift+Space chooses the whole reach.
 *   month     the month of a rule card: arrows move by day, PageDown changes the month, Space toggles the day.
 *   live      a toast (Delete on the wall's edit mode) reaches the polite status region that was there before it.
 *   skip      the skip link is the first stop and Enter puts the focus inside main.
 *   frames    the frames page has few enough tab stops to pass in one go (the library tray is a single stop).
 */
import { HELPERS } from "./accessibility-page.mjs";
import { load } from "./accessibility-keys.mjs";
import { contrastFindings } from "./accessibility-contrast.mjs";

/** The frames page of the default fixture: every control that takes a Tab, the tray pictures among them as one picture and its enlarge button. */
const FRAMES_STOPS = 38;
const TRAY_PICTURE_STOPS = 2;

/** Every element of the panel, shadow roots included, by tag or role. */
const DEEP = `const all = (r, acc = []) => { for (const e of r.querySelectorAll("*")) { acc.push(e); if (e.shadowRoot) all(e.shadowRoot, acc); } return acc; };
  const panel = () => all(document.querySelector("artframe-studio-panel").shadowRoot);`;
const inPage = (body) => new Function("arg", `${DEEP}\n${body}`);

const press = async (page, keys) => {
  for (const k of keys) {
    await page.keyboard.press(k);
    await page.waitForTimeout(250);
  }
};

async function tabs(page, label, found) {
  const state = () =>
    page.evaluate(
      inPage(`const list = panel().find((e) => e.getAttribute("role") === "tablist"); const tabs = list ? [...list.querySelectorAll('[role=tab]')] : [];
      const a = window.__a11y.deepActive();
      return { n: tabs.length, stops: tabs.filter((t) => t.tabIndex === 0).length, on: tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"), at: tabs.indexOf(a) };`),
    );
  const s = await state();
  if (s.n < 2) return found.push(`${label}: no tab list found`);
  if (s.stops !== 1) found.push(`${label}: ${s.stops} tab stops in the tab list, want 1`);
  await page.evaluate(inPage(`const list = panel().find((e) => e.getAttribute("role") === "tablist"); list.querySelector('[role=tab][tabindex="0"]').focus();`));
  await press(page, ["End"]);
  const end = await state();
  if (end.at !== end.n - 1) found.push(`${label}: End does not reach the last tab`);
  await press(page, ["ArrowRight"]);
  if ((await state()).at !== 0) found.push(`${label}: ArrowRight on the last tab does not wrap to the first`);
  await press(page, ["Home"]);
  const home = await state();
  if (home.at !== 0 || home.on !== 0) found.push(`${label}: Home does not choose the first tab`);
}

async function grid(page, label, found) {
  const cells = () =>
    page.evaluate(
      inPage(`const g = panel().find((e) => e.localName === "lib-grid"); const c = [...g.shadowRoot.querySelectorAll(".cell[data-key]")];
      const a = window.__a11y.deepActive();
      return { at: c.findIndex((x) => x.contains(a) || x.shadowRoot?.contains(a)), on: c.filter((x) => x.getAttribute("aria-selected") === "true").length };`),
    );
  await page.evaluate(inPage(`panel().find((e) => e.localName === "lib-grid").shadowRoot.querySelector(".tile").focus();`));
  const start = await cells();
  await press(page, ["ArrowRight"]);
  if ((await cells()).at !== start.at + 1) found.push(`${label}: ArrowRight does not move to the next picture`);
  await press(page, ["Space"]);
  if ((await cells()).on !== 1) found.push(`${label}: Space does not choose the picture`);
  await press(page, ["ArrowRight", "ArrowRight", "Shift+Space"]);
  const reach = (await cells()).on;
  if (reach !== 3) found.push(`${label}: Shift+Space chose ${reach} pictures from the anchor, want 3`);
}

async function month(page, label, found) {
  const read = () =>
    page.evaluate(
      inPage(`const m = panel().find((e) => e.localName === "af-month"); const a = window.__a11y.deepActive();
      return { date: a?.dataset?.date ?? "", label: a?.getAttribute?.("aria-label") ?? "", title: m.shadowRoot.querySelector("#title").textContent, stops: m.shadowRoot.querySelectorAll('[data-date][tabindex="0"]').length };`),
    );
  await page.evaluate(inPage(`panel().find((e) => e.localName === "af-month").shadowRoot.querySelector('[data-date][tabindex="0"]').focus();`));
  const start = await read();
  if (start.stops !== 1) found.push(`${label}: ${start.stops} tab stops in the month, want 1`);
  await press(page, ["ArrowRight"]);
  const next = await read();
  if (next.date <= start.date) found.push(`${label}: ArrowRight does not move to the next day`);
  await press(page, ["PageDown"]);
  if ((await read()).title === start.title) found.push(`${label}: PageDown does not change the month`);
  const before = await read();
  await press(page, ["Space"]);
  if ((await read()).label === before.label) found.push(`${label}: Space does not toggle the day`);
}

async function live(page, label, found) {
  const region = () =>
    page.evaluate(
      inPage(
        `const h = panel().find((e) => e.localName === "af-toast-host"); const r = h?.shadowRoot?.querySelector('[role="status"]'); if (r) r.dataset.mark = "1"; return r ? { text: r.textContent.trim(), live: r.getAttribute("aria-live") } : null;`,
      ),
    );
  const before = await region();
  if (!before || before.live !== "polite") return found.push(`${label}: no polite status region for toasts`);
  await press(page, ["e"]);
  for (let i = 0; i < 30; i += 1) {
    if (await page.evaluate(() => window.__a11y.deepActive()?.classList?.contains("hit"))) break;
    await press(page, ["Tab"]);
  }
  await press(page, ["Enter", "Delete"]);
  await page.waitForTimeout(400);
  const after = await page.evaluate(
    inPage(
      `const r = panel().find((e) => e.localName === "af-toast-host")?.shadowRoot?.querySelector('[role="status"]'); return { same: r?.dataset.mark === "1", text: [...(r?.querySelectorAll("af-toast") ?? [])].map((t) => t.shadowRoot.textContent.trim()).join(" ") };`,
    ),
  );
  if (!after.same) found.push(`${label}: the toast region was replaced, a screen reader would not announce it`);
  if (!after.text) found.push(`${label}: Delete on the wall's edit mode raised no toast text in the status region`);
}

async function skip(page, label, found) {
  await page.evaluate(() => (document.activeElement?.blur?.(), window.__a11y.deepActive()?.blur()));
  await page.keyboard.press("Tab");
  const first = await page.evaluate(() => window.__a11y.deepActive()?.className ?? "");
  if (!String(first).includes("skip")) return found.push(`${label}: the first Tab stop is not the skip link`);
  // the link only shows while it has the focus, so its text is measured here
  const shown = await contrastFindings(page, label);
  for (const f of shown.found.filter((x) => x.path.includes("a.skip"))) found.push(`${label}: skip link text ${f.ratio.toFixed(1)}:1, needs ${f.need}:1 (${f.fg} on ${f.bg})`);
  if (!shown.lines) found.push(`${label}: no text measured, the skip link is not shown while it has the focus`);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(300);
  const inMain = await page.evaluate(() => {
    for (let n = window.__a11y.deepActive(); n; n = n.parentNode ?? n.host) if (n.localName === "main") return true;
    return false;
  });
  if (!inMain) found.push(`${label}: Enter on the skip link does not put the focus inside main`);
}

/** The Tab stops of the frames page, and how many of them sit on the pictures of the library tray (the chosen picture and its enlarge button). */
async function frames(page, label, found) {
  await page.evaluate(() => window.__a11y.deepActive()?.blur());
  const stops = [];
  for (let n = 1; n <= 120; n += 1) {
    await page.keyboard.press("Tab");
    // stop() marks every element it meets, so a control seen twice (the walk came round) is told by identity, not by its path
    const at = await page.evaluate((visit) => {
      const s = window.__a11y.stop(visit);
      if (s.body || s.again) return null;
      let onPicture = false;
      for (let e = window.__a11y.deepActive(); e; e = e.parentNode ?? e.host) if (e.classList?.contains("cell")) onPicture = true;
      return { path: s.path, onPicture };
    }, n);
    if (!at) break;
    stops.push(at);
  }
  const inGrid = stops.filter((s) => s.onPicture).length;
  if (stops.length !== FRAMES_STOPS) found.push(`${label}: ${stops.length} Tab stops, want ${FRAMES_STOPS}: ${stops.map((s) => s.path.split(" > ").pop()).join(" | ")}`);
  if (inGrid !== TRAY_PICTURE_STOPS) found.push(`${label}: ${inGrid} Tab stops on the tray pictures, want ${TRAY_PICTURE_STOPS} (the chosen picture and its enlarge button)`);
}

/** The roving and announcing checks, one string per problem. */
export async function rovingFindings(browser, { port }) {
  const found = [];
  const open = async (width, entry, theme = "light") => {
    const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 800 }, colorScheme: theme, reducedMotion: "reduce", locale: "de-DE", hasTouch: width < 600 });
    const page = await load(context, port, entry, theme);
    await page.evaluate(HELPERS);
    return { context, page };
  };
  const cases = [
    [390, { route: "wall" }, tabs, "tabs wall 390"],
    [1280, { route: "wall" }, tabs, "tabs wall 1280"],
    [1280, { route: "library" }, grid, "grid library 1280"],
    [1280, { route: "schedules/rot-1" }, month, "month rule card 1280"],
    [1280, { route: "wall" }, live, "live toast wall 1280"],
    [1280, { route: "wall" }, skip, "skip link wall 1280"],
    [1280, { route: "wall" }, skip, "skip link wall 1280 dark", "dark"],
    [390, { route: "wall" }, skip, "skip link wall 390"],
    [390, { route: "wall" }, skip, "skip link wall 390 dark", "dark"],
    [1280, { route: "frames" }, frames, "frames list 1280"],
  ];
  for (const [width, entry, check, label, theme] of cases) {
    const { context, page } = await open(width, entry, theme);
    try {
      await check(page, label, found);
    } catch (err) {
      found.push(`${label}: ${String(err).split("\n")[0]}`);
    } finally {
      await page.close();
      await context.close();
    }
  }
  return found;
}
