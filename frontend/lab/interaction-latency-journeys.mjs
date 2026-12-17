/**
 * The journeys of lab/interaction-latency.mjs: what a person does on each route, one `measure()` per input. Every journey
 * starts on its route with the page's content already on screen (the lab waited for it).
 */

const TILE = "af-view-library lib-grid af-thumb.tile";

/** Library: choose pictures one by one, a Shift range, all of them, and let go again. A phone has no "all" button. */
async function choosePictures(j, label) {
  const { page } = j;
  const narrow = j.viewport.width < 600;
  const tile = (n) => page.locator(TILE).nth(n);
  const start = narrow ? page.getByRole("button", { name: "Auswählen", exact: true }) : page.locator('af-view-library af-button:text-is("Auswählen")');
  await j.measure(`${label}: start choosing`, () => start.click());
  await j.measure(`${label}: choose a picture`, () => tile(2).click());
  await j.measure(`${label}: choose a second picture`, () => tile(3).click());
  await j.measure(`${label}: Shift range of ten pictures`, () => tile(13).click({ modifiers: ["Shift"] }));
  const chosen = () =>
    page
      .locator("af-view-library")
      .first()
      .evaluate((v) => v.selected.size);
  await j.expect(`${label}: the Shift range chose twelve pictures`, 12, chosen);
  await j.shot(`${label.replace(/\W+/g, "-")}-range`);
  if (!narrow) {
    await j.measure(`${label}: choose all`, () => page.locator('af-view-library af-button[data-action="select-all"]').click());
    await j.expect(
      `${label}: all chose every loaded picture`,
      await page
        .locator("lib-grid")
        .first()
        .evaluate((g) => g.items.length),
      chosen,
    );
  }
  await j.measure(`${label}: let go of one picture`, () => tile(5).click());
  const clear = narrow ? page.getByRole("button", { name: "Fertig", exact: true }) : page.locator('af-view-library .selbar af-button:text-is("Auswahl aufheben")');
  await j.measure(`${label}: clear the choice`, () => clear.click());
  await j.expect(`${label}: nothing is chosen at the end`, 0, chosen);
}

/** Library: scroll until every page of the 640 pictures is in the grid. */
async function loadEveryPage(j) {
  const { page } = j;
  await page.mouse.move(j.viewport.width / 2, j.viewport.height / 2);
  for (let i = 0; i < 40; i += 1) {
    const n = await page
      .locator("lib-grid")
      .first()
      .evaluate((g) => g.items.length);
    if (n >= 640) break;
    await page.mouse.wheel(0, 20_000);
    await page.waitForTimeout(250);
  }
  await page
    .locator("lib-grid")
    .first()
    .evaluate((g) => g.scroller?.scrollTo({ top: 0 }));
  await page.waitForTimeout(500);
}

// "Bis" names the day and the time together, so the fields are told apart by their order: start, then end
const field = (page, label) => page.locator('af-rule-card af-field:has(input[type="time"])').nth(label === "Von" ? 0 : 1);

/** Types digits one key at a time, a person's pace, into the time input of a field. */
async function typeTime(j, label, digits) {
  const input = field(j.page, label).locator("input").first();
  await input.focus();
  await j.measure(`slideshow: type into ${label}`, () => j.page.keyboard.type(digits, { delay: 160 }), { settle: 700 });
}

export const JOURNEYS = {
  libraryFirstPage: {
    route: "library",
    run: (j) => choosePictures(j, "library, first page"),
  },
  libraryEveryPage: {
    route: "library",
    async run(j) {
      await loadEveryPage(j);
      await choosePictures(j, "library, 640 pictures");
    },
  },
  frameDetail: {
    route: "frames",
    async run(j) {
      const { page } = j;
      await j.measure("frames: open a frame's page", () => page.locator("af-frame-unit").nth(2).click());
      await page.locator("af-frame-detail").first().waitFor({ state: "attached" });
      // a phone's way back is the toolbar's chevron, a desktop's the link above the page
      const back = j.viewport.width < 600 ? page.getByRole("button", { name: "Zu den Rahmen", exact: true }).first() : page.locator("af-frame-detail a.back").first();
      await j.shot("frame-page");
      await j.measure("frames: close the frame's page", () => back.click());
    },
  },
  slideshowEditor: {
    route: "schedules",
    async run(j) {
      const { page } = j;
      await j.measure("slideshow: open the editor", () => page.locator('af-view-schedules .row[data-id="rot-werktags"] af-list-item.main').click());
      await page.locator("af-schedule-editor").first().waitFor({ state: "attached" });
      await page.waitForTimeout(800);
      await j.measure("slideshow: open the rule card", () => page.locator("af-rule-card af-list-item.head").first().click());
      // the lab browser reads times in 12 hours (A and P pick the half of the day)
      await typeTime(j, "Von", "0845A");
      await typeTime(j, "Bis", "0530P");
      await j.expect("slideshow: Von reads 08:45", "08:45", () => field(page, "Von").locator("input").first().inputValue());
      await j.expect("slideshow: Bis reads 17:30", "17:30", () => field(page, "Bis").locator("input").first().inputValue());
      await j.shot("slideshow-typed");
    },
  },
  wallDrag: {
    route: "wall",
    // a phone drags from its picture sheet: not the same journey
    wideOnly: true,
    async run(j) {
      const { page } = j;
      const at = (selector, nth, host) =>
        page.evaluate(
          ([sel, n, h]) => {
            const hosts = window.__deep(h).filter((e) => e.getBoundingClientRect().width > 0);
            const els = hosts.flatMap((e) => [...(e.shadowRoot?.querySelectorAll(sel) ?? [])]);
            const r = els.filter((el) => el.getBoundingClientRect().width > 4)[n].getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height * 0.4 };
          },
          [selector, nth, host],
        );
      const tile = await at("af-thumb.tile", 4, "af-wall-picker.tray");
      const slot = await at(".slot", 0, "af-wall-stage:not(.ghost)");
      await j.measure(
        "wall: drag a picture onto a frame",
        async () => {
          await page.mouse.move(tile.x, tile.y);
          await page.mouse.down();
          for (let i = 1; i <= 24; i += 1) await page.mouse.move(tile.x + ((slot.x - tile.x) * i) / 24, tile.y + ((slot.y - tile.y) * i) / 24);
          await page.waitForTimeout(300);
          await page.mouse.up();
        },
        { watch: true },
      );
      await j.shot("wall-after-drag");
    },
  },
  tabs: {
    route: "wall",
    async run(j) {
      const { page } = j;
      for (const [name, label] of [
        ["frames", "Rahmen"],
        ["library", "Bibliothek"],
        ["schedules", "Diashows"],
        ["activity", "Aktivität"],
        ["wall", "Wand"],
      ]) {
        await j.measure(`tabs: switch to ${name}`, () => page.getByRole("link", { name: label, exact: true }).first().click(), { settle: 1500 });
        await j.expect(`tabs: the address is /${name}`, `/${name}`, () => page.evaluate(() => location.pathname.replace(/^\/lab/, "")));
      }
      await j.shot("tabs-back-on-wall");
    },
  },
};
