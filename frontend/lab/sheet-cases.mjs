/**
 * Every sheet and dialog of the panel and how a person opens it: the cases of lab/dialogs.mjs, shared with the edges
 * gate (lab/gates/edges.mjs), which checks the content edges inside each one.
 */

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
  // every element that matches a step is a place to look for the next one (a closed copy of a component may come
  // first); the target is the first one a person can see, so of a control's variants only the one shown counts
  let scope = [document.querySelector("artframe-studio-panel").shadowRoot];
  const parts = path.split(" >> ");
  let found = [];
  for (const [i, sel] of parts.entries()) {
    const last = i === parts.length - 1;
    found = [...new Set(scope.flatMap((root) => all(root)))].filter(
      (el) => el.matches(sel) && (!last || !text || (el.textContent ?? "").includes(text)) && (!last || el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })),
    );
    if (!found.length) return false;
    scope = found.flatMap((el) => (el.shadowRoot ? [el.shadowRoot, el] : [el]));
  }
  const hit = found[0];
  hit.scrollIntoView({ block: "nearest" });
  const r = hit.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
/**
 * A real pointer click at the element's centre, so focus moves the way it does for a person. The
 * opener may still be on its way (a lazy chunk, a banner sliding in on a busy machine): look again
 * for a few seconds before calling it missing.
 */
const click =
  (selector, text, { retry = true } = {}) =>
  async (page) => {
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
export const SHEETS = [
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
      return click("lib-grid >> :is(af-button, af-icon-button)[icon=send]")(page);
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
  {
    name: "theme-hint",
    route: "frames",
    noFrame: true,
    focusMayLeave: true,
    query: { ha: "default" },
    open: async (page, lang) => click("af-theme-hint >> button.take", lang === "en" ? "Use the theme" : "Thema übernehmen", { retry: false })(page),
  },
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
    return click("af-view-library >> af-list-item", lang === "en" ? "From media" : "Aus Medien")(page);
  }
  return click("af-view-library >> af-page-header af-button[icon=media]")(page);
}
