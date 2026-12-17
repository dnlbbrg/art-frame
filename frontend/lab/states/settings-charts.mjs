// Lab states of the Settings chart readouts (numbers on hover, animated graphs),
// run with `npm run lab -- --state-file settings-charts --lang de,en`. Each state reads one chart out: the mouse rests
// on a mark, or the keyboard focuses the chart and steps along it, so the shot shows the readout line, the dimmed
// neighbours, the hairline and the figure. Every state checks that the readout says something and stays inside the
// viewport; a failed check is logged as a console error ("lab check: ..."), which fails the run.

const settle = (page, ms = 400) => page.waitForTimeout(ms);

/** The readout next to `host` (a chart element or the page) must be filled and inside the viewport. */
async function check(page, selector, what) {
  const box = await page.locator(selector).first().boundingBox();
  const vw = page.viewportSize().width;
  const text = (await page.locator(selector).first().textContent())?.trim() ?? "";
  const fail = (m) => page.evaluate((x) => console.error(`lab check: ${x}`), `${what}: ${m}`);
  if (!text) await fail("the readout is empty");
  if (!box) return fail("no readout box");
  if (box.x < 0 || box.x + box.width > vw + 0.5) await fail(`the readout leaves the viewport (${Math.round(box.x)}..${Math.round(box.x + box.width)} of ${vw})`);
}

/**
 * The runner grows the viewport to the page height after `act` and before the shot, which scrolls back to the top:
 * a mouse resting on a mark below the fold would then rest on something else. So the page is grown first and
 * nothing scrolls.
 */
async function tall(page, vp) {
  await page.setViewportSize({ width: vp.width, height: vp.width < 600 ? 3200 : 1700 });
  await settle(page, 300);
}

/** Rest the mouse on slot `i` of `count` across `selector`. */
async function hoverSlot(page, vp, selector, i, count, vertical = false) {
  await tall(page, vp);
  const target = page.locator(selector).first();
  const b = await target.boundingBox();
  if (!b) throw new Error(`no ${selector}`);
  const x = vertical ? b.x + b.width / 2 : b.x + ((i + 0.5) / count) * b.width;
  const y = vertical ? b.y + ((i + 0.5) / count) * b.height : b.y + b.height / 2;
  await page.mouse.move(x, y);
  await settle(page);
}

/** Focus `selector` by keyboard (Tab lands elsewhere first, so focus() plus a key keeps :focus-visible). */
async function focusAndStep(page, selector, keys) {
  const target = page.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  await target.focus();
  for (const k of keys) await page.keyboard.press(k);
  await settle(page);
}

const entry = (name, act) => ({ name, fixture: "default", route: "settings", act });

export default [
  entry("rest", async (page) => {
    await settle(page, 600);
    await check(page, "af-day-curve .readout", "day curve at rest");
    await check(page, "af-week-strip .readout", "week at rest");
  }),
  entry("curve-hover", async (page, vp) => {
    await hoverSlot(page, vp, "af-day-curve .plot", 9, 24);
    await check(page, "af-day-curve .readout", "day curve hover");
  }),
  entry("curve-hover-edge", async (page, vp) => {
    await hoverSlot(page, vp, "af-day-curve .plot", 0, 24);
    await check(page, "af-day-curve .readout", "day curve hover at midnight");
  }),
  entry("curve-focus", async (page) => {
    await focusAndStep(page, "af-day-curve .plot", ["ArrowLeft", "ArrowLeft", "ArrowLeft"]);
    await check(page, "af-day-curve .readout", "day curve focus");
  }),
  entry("week-hover", async (page, vp) => {
    const n = await page.locator("af-week-strip .d").count();
    await hoverSlot(page, vp, "af-week-strip .days", Math.max(0, n - 3), Math.max(1, n));
    await check(page, "af-week-strip .readout", "week hover");
  }),
  entry("week-focus", async (page) => {
    await focusAndStep(page, "af-week-strip .days", ["ArrowLeft", "ArrowLeft"]);
    await check(page, "af-week-strip .readout", "week focus");
  }),
  entry("meter-hover", async (page, vp) => {
    await tall(page, vp);
    const seg = page.locator("af-budget-meter .seg").first();
    await seg.hover();
    await settle(page, 600);
    await check(page, "af-view-settings .meter-read.on", "meter hover");
  }),
  entry("meter-reserve-hover", async (page, vp) => {
    await tall(page, vp);
    await page
      .locator("af-budget-meter .reserve .part")
      .first()
      .hover({ position: { x: 4, y: 4 } });
    await settle(page, 600);
    await check(page, "af-view-settings .meter-read.on", "meter reserve hover");
  }),
  entry("register-hover", async (page, vp) => {
    await tall(page, vp);
    const row = page.locator("af-view-settings .register li").nth(1);
    await row.hover();
    await settle(page);
    await check(page, "af-view-settings .meter-read.on", "register hover");
  }),
  entry("frames-hover", async (page, vp) => {
    const n = await page.locator("af-view-settings .pfs .pf").count();
    await hoverSlot(page, vp, "af-view-settings .pfs", Math.min(1, n - 1), n, true);
    await check(page, "af-view-settings .block .readout", "per frame hover");
  }),
  entry("frames-focus", async (page) => {
    await focusAndStep(page, "af-view-settings .pfs", ["ArrowDown", "ArrowDown"]);
    await check(page, "af-view-settings .block .readout", "per frame focus");
  }),
  entry("storage-hover", async (page, vp) => {
    await hoverSlot(page, vp, "af-view-settings .store-legend", 0, 4, true);
    await check(page, "af-view-settings .store .readout", "storage hover");
  }),
  entry("storage-focus", async (page) => {
    await focusAndStep(page, "af-view-settings .store-scrub", ["End"]);
    await check(page, "af-view-settings .store .readout", "storage focus");
  }),
  entry("exhausted-curve-focus", async (page) => {
    await focusAndStep(page, "af-day-curve .plot", ["ArrowLeft"]);
    await check(page, "af-day-curve .readout", "spent day curve focus");
  }),
].map((e) => (e.name === "exhausted-curve-focus" ? { ...e, fixture: "budget100" } : e));
