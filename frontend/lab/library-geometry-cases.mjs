/**
 * The cases of lab/library-geometry.mjs: a lab state to open (`state`: its state file, name and, when it differs, the
 * fixture or route), the viewports and themes, and `run(kit, info)` with the measurements; `info.go(route)` opens
 * another page of the same fixture.
 */

const MAIN = "empty-states-library-main";
const SHEETS = "empty-states-library-sheets";
const COVERAGE = "library-coverage";
const WIDE = [[1280, 800]];
const PHONE = [[390, 844]];
const BOTH = [...WIDE, ...PHONE];
const view = "af-view-library";

/** The frame of the drop overlay: the area's box widened by the overlay's negative margins, and the line's width. */
const dropFrame = (kit) =>
  kit.page
    .locator(`${view} .mains`)
    .first()
    .evaluate((mains) => {
      const cs = getComputedStyle(mains, "::after");
      const box = mains.getBoundingClientRect();
      const bw = parseFloat(cs.borderLeftWidth);
      return { left: box.left + parseFloat(cs.marginLeft), right: box.right - parseFloat(cs.marginRight), width: bw, z: Number(cs.zIndex) };
    });

/** The left of the first tile and the right of the grid, in the page. */
const tiles = (kit) =>
  kit.page
    .locator(`${view} lib-grid`)
    .first()
    .evaluate((grid) => ({ first: grid.shadowRoot.querySelector(".cell").getBoundingClientRect().left, right: grid.getBoundingClientRect().right }));

/** Every part of the open sheet's header that a person can see: the help marks and where the close button is. */
const headerHelp = (kit) =>
  kit.page.locator('af-help[slot="header-actions"]').evaluateAll((all) =>
    all
      .map((help) => {
        const r = help.getBoundingClientRect();
        const close = help.parentElement?.shadowRoot?.querySelector(".close")?.getBoundingClientRect();
        return { w: r.width, right: r.right, mid: (r.top + r.bottom) / 2, closeLeft: close?.left, closeMid: close && (close.top + close.bottom) / 2 };
      })
      .filter((h) => h.w > 0 && h.closeLeft !== undefined),
  );

export const CASES = [
  {
    id: "drop-library",
    state: { file: MAIN, state: "c13-drag" },
    viewports: BOTH,
    themes: ["light", "dark"],
    async run(kit, { width }) {
      const wide = width > 600;
      const f = await dropFrame(kit);
      const inner = f.left + f.width;
      const { first, right } = await tiles(kit);
      const search = await kit.box(`${view} .bar af-field.search`);
      if (wide) {
        await kit.check("the frame stands a space clear of the first tile", async () => first - inner >= 8, true);
        await kit.check("the frame stands a space clear of the grid's right edge", async () => f.right - f.width - right >= 8, true);
        await kit.check("the frame stands a space clear of the search field", async () => search.left - inner >= 8, true);
        await kit.check("the line that says what happens stands on the search field's edge", async () => Math.abs((await kit.inkLeft(`${view} .drop-line`)) - search.left) <= kit.TOL, true);
      }
      // the sticky bar sits on the area's edge: the frame is unbroken beside it, left and right
      const bar = await kit.box(`${view} ${wide ? ".bar" : ".top"}`);
      for (const y of [bar.top + 6, (bar.top + bar.bottom) / 2, bar.bottom - 6]) {
        await kit.check(`the frame's left line is unbroken at the toolbar (y ${Math.round(y)})`, () => kit.inkAt(f.left + 1, y), true);
        await kit.check(`the frame's right line is unbroken at the toolbar (y ${Math.round(y)})`, () => kit.inkAt(f.right - 2, y), true);
      }
    },
  },
  {
    id: "drop-album",
    state: { file: MAIN, state: "c13-drag", route: "library/album/album-natur" },
    viewports: WIDE,
    async run(kit) {
      const f = await dropFrame(kit);
      const { first } = await tiles(kit);
      const search = await kit.box(`${view} .bar af-field.search`);
      await kit.check("the frame stands a space clear of the first tile", async () => first - (f.left + f.width) >= 8, true);
      await kit.check("the line that says what happens stands on the search field's edge", async () => Math.abs((await kit.inkLeft(`${view} .drop-line`)) - search.left) <= kit.TOL, true);
    },
  },
  {
    id: "picker",
    state: { file: "album-new", state: "album-picker-entry" },
    viewports: BOTH,
    async run(kit) {
      const title = await kit.inkLeft(`${view} af-dialog[open] h2`);
      const icon = await kit.box(`${view} .picker af-list-item af-icon`);
      const row = await kit.box(`${view} .picker af-list-item`);
      const panel = await kit.box(`${view} af-dialog[open] .panel`);
      const count = await kit.box(`${view} .picker af-list-item .c`);
      await kit.check("the row's icon stands on the title's edge", async () => Math.abs(icon.left - title) <= kit.TOL, true);
      await kit.check("the row's fill reaches the panel's edges", async () => row.left - panel.left <= kit.TOL && panel.right - row.right <= kit.TOL, true);
      await kit.check("the count ends on the inset the title starts on", async () => Math.abs(panel.right - count.right - (title - panel.left)) <= kit.TOL, true);
    },
  },
  {
    id: "count",
    state: { file: MAIN, state: "l2-loading" },
    viewports: PHONE,
    async run(kit) {
      await kit.check("the toolbar says no count while the first page loads", async () => (await kit.page.locator(`${view} .top .count`).first().textContent()).trim(), "");
    },
  },
  {
    id: "count-failed",
    state: { file: MAIN, state: "c9-library-failed" },
    viewports: BOTH,
    async run(kit, { width }) {
      if (width < 600) await kit.check("the toolbar says no count when the load failed", async () => (await kit.page.locator(`${view} .top .count`).first().textContent()).trim(), "");
      else
        await kit.check(
          "the header says no count when the load failed",
          () => kit.page.locator(`${view} af-page-header`).first().getAttribute("fact"),
          (v) => !v,
        );
    },
  },
  {
    id: "selection-bar",
    state: { file: COVERAGE, state: "coverage-na-select" },
    viewports: PHONE,
    async run(kit, { width }) {
      const bar = await kit.box(`${view} .selbar`);
      const nav = await kit.box(`${view} .selbar af-bottom-nav nav`);
      await kit.check("the bar stands on both screen edges", async () => bar.left === 0 && Math.abs(bar.right - width) <= kit.TOL, true);
      await kit.check("its actions share the whole row", async () => nav.width >= width - kit.TOL, true);
    },
  },
  {
    id: "selection-bar-trash",
    state: { file: COVERAGE, state: "coverage-na-trash-select" },
    viewports: PHONE,
    async run(kit, { width }) {
      const bar = await kit.box(`${view} .selbar`);
      await kit.check("the bar of two actions stands on both screen edges", async () => bar.left === 0 && Math.abs(bar.right - width) <= kit.TOL, true);
    },
  },
  {
    id: "chips-trash",
    state: { file: "library-copies", state: "copies-after-trash" },
    viewports: BOTH,
    themes: ["light", "dark"],
    async run(kit) {
      const feet = () =>
        kit.page
          .locator(`${view} lib-grid`)
          .first()
          .evaluate((grid) =>
            [...grid.shadowRoot.querySelectorAll(".foot")].map((foot) => {
              const chip = foot.querySelector(".chip.frame");
              const name = foot.querySelector(".chip.frame .name");
              const lock = foot.querySelector(".chip.lock");
              const a = chip.getBoundingClientRect();
              const b = lock?.getBoundingClientRect();
              return {
                cut: name.scrollWidth > name.clientWidth + 1,
                text: name.textContent,
                overlap: !!b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1,
              };
            }),
          );
      await kit.check("no day count is cut short", async () => (await feet()).filter((f) => f.cut).map((f) => f.text), []);
      await kit.check("the lock never lies on the chip", async () => (await feet()).filter((f) => f.overlap).length, 0);
    },
  },
  {
    id: "notes",
    state: { file: COVERAGE, state: "coverage-framepics-frame" },
    viewports: PHONE,
    async run(kit) {
      const note = await kit.box(`${view} .top .note`);
      const text = await kit.box(`${view} .top .note > span`);
      const action = await kit.box(`${view} .top .note af-button`);
      await kit.check("the sentence takes the full row", async () => text.width >= note.width - 2 * 16 - kit.TOL, true);
      await kit.check("the action stands under the sentence, on its edge", async () => action.top >= text.bottom - kit.TOL && Math.abs(action.left - text.left) <= kit.TOL, true);
    },
  },
  {
    id: "notes-trash",
    state: { file: "library-copies", state: "copies-after-trash" },
    viewports: PHONE,
    async run(kit) {
      const text = await kit.box(`${view} .top .note > span`);
      const action = await kit.box(`${view} .top .note af-button`);
      await kit.check("the action stands under the trash note, on its edge", async () => action.top >= text.bottom - kit.TOL && Math.abs(action.left - text.left) <= kit.TOL, true);
    },
  },
  {
    id: "empty-after-line",
    state: { file: "lib-empty", state: "lib-all" },
    viewports: WIDE,
    themes: ["light", "dark"],
    async run(kit) {
      const both = () =>
        kit.page
          .locator(`${view} af-empty`)
          .first()
          .evaluate((empty) => {
            const after = getComputedStyle(empty.querySelector('span[slot="after"]'));
            const text = getComputedStyle(empty.shadowRoot.querySelector("p.text"));
            return { sameInk: after.color === text.color, smaller: parseFloat(after.fontSize) < parseFloat(text.fontSize) };
          });
      await kit.check("the line after the actions is no heavier than the text above it", both, { sameInk: true, smaller: true });
    },
  },
  {
    id: "import-other-source",
    state: { file: SHEETS, state: "d3-import-no-bytes" },
    viewports: BOTH,
    async run(kit) {
      const sentence = await kit.inkLeft("lib-import af-inline-error .message");
      const action = await kit.box("lib-import af-button.other");
      await kit.check("the action starts where the sentence starts", async () => Math.abs(action.left - sentence) <= kit.TOL, true);
    },
  },
  ...[
    ["send", SHEETS, "c15-send-all-offline"],
    ["import", SHEETS, "d1-import-no-source"],
  ].map(([id, file, state]) => ({
    id: `dialog-help-${id}`,
    state: { file, state },
    viewports: BOTH,
    themes: ["light", "dark"],
    async run(kit) {
      await kit.check(
        "the guide mark stands left of the close button, on its line",
        async () => (await headerHelp(kit)).some((h) => h.right <= h.closeLeft + kit.TOL && Math.abs(h.mid - h.closeMid) <= 12),
        true,
      );
    },
  })),
  ...[
    ["wide", WIDE],
    ["phone", PHONE],
  ].map(([id, viewports]) => ({
    id: `notice-edge-${id}`,
    state: { file: MAIN, state: "c3-no-albums", fixture: "tidyFresh", route: "library" },
    viewports,
    async run(kit, { width }) {
      const swatch = await kit.box(`${view} lib-tidy-notices af-notice .swatch`);
      if (width < 600) return kit.check("the notice insets itself on a phone", async () => Math.abs(swatch.left - 16) <= kit.TOL, true);
      const search = await kit.box(`${view} .bar af-field.search`);
      const action = await kit.box(`${view} lib-tidy-notices af-notice af-button`);
      const { right } = await tiles(kit);
      await kit.check("the notice's square stands on the search field's edge", async () => Math.abs(swatch.left - search.left) <= kit.TOL, true);
      await kit.check("its action ends on the grid's edge", async () => Math.abs(action.right - right) <= kit.TOL, true);
    },
  })),
  {
    id: "tidy-done-rhythm",
    state: { file: MAIN, state: "c3-no-albums", fixture: "tidyFresh", route: "library" },
    viewports: BOTH,
    async run(kit) {
      const gap = () =>
        kit.page
          .locator("lib-tidy-layer af-sheet[open] section.section")
          .first()
          .evaluate((section) => section.querySelector("p").getBoundingClientRect().top - section.querySelector("h3").getBoundingClientRect().bottom);
      await kit.page.locator('lib-tidy-notices af-button[data-action="preview"]').first().click();
      await kit.page.locator('lib-tidy-layer af-button[data-action="apply"]').first().waitFor({ timeout: 60_000 });
      const preview = await gap();
      await kit.page.locator('lib-tidy-layer af-button[data-action="apply"]').first().click();
      await kit.page.locator('lib-tidy-layer af-button[data-action="done"]').first().waitFor({ timeout: 60_000 });
      await kit.check("the done sheet's heading and first line are as far apart as the preview's", async () => Math.abs((await gap()) - preview) <= kit.TOL, true);
    },
  },
  {
    id: "no-jump-between-pages",
    state: { file: MAIN, state: "c3-no-albums", fixture: "default", route: "library" },
    viewports: WIDE,
    themes: ["light", "dark"],
    async run(kit, { go }) {
      const tops = () =>
        kit.page
          .locator(view)
          .first()
          .evaluate((v) => {
            const top = (el) => Math.round(el.getBoundingClientRect().top * 10) / 10;
            return [top(v.shadowRoot.querySelector("af-page-header").shadowRoot.querySelector("h1")), top(v.shadowRoot.querySelector("lib-rail")), top(v.shadowRoot.querySelector(".bar"))];
          });
      const all = await tops();
      await go("library/album/album-natur");
      const album = await tops();
      await go("library/source/media_source");
      const source = await tops();
      await kit.check("title, rail and toolbar stand on the same lines in an album as in all pictures", async () => album, all);
      await kit.check("title, rail and toolbar stand on the same lines in a source as in all pictures", async () => source, all);
    },
  },
];
