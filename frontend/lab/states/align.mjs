// Alignment: the library import view and one state per view with its menus open, for the
// alignment gate (`npm run lab -- --state-file align --theme light`). An act that finds nothing throws.

/**
 * Opens the first af-menu of the active page whose label matches `pattern` (a RegExp source) by clicking its trigger.
 * `only` ("wide" or "narrow") names the layout that has this menu; on the other one the state shows the page as it is.
 */
const openMenu = (pattern, only) => async (page, vp) => {
  if ((only === "wide" && vp.width < 600) || (only === "narrow" && vp.width >= 600)) return;
  await page.waitForTimeout(900);
  const ok = await page.evaluate((source) => {
    const re = new RegExp(source);
    const menus = [];
    const walk = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.localName === "af-menu") menus.push(el);
        if (el.shadowRoot) walk(el.shadowRoot);
      }
    };
    walk(document.querySelector("artframe-studio-panel").shadowRoot);
    const menu = menus.find((m) => re.test(m.label ?? "") && m.querySelector('[slot="trigger"]')?.getBoundingClientRect().width > 0);
    const trigger = menu?.querySelector('[slot="trigger"]');
    if (!trigger) return false;
    (trigger.shadowRoot?.querySelector("button, a") ?? trigger).click();
    return true;
  }, pattern);
  if (!ok) throw new Error(`align: no menu labelled ${pattern}`);
  await page.waitForTimeout(600);
};

export default [
  { name: "library-frame-import", fixture: "framepics", route: "library/imports/AA0000000001" },
  { name: "library-all", fixture: "default", route: "library" },
  { name: "library-album", fixture: "default", route: "library/album/album-urlaub" },
  { name: "library-album-menu", fixture: "default", route: "library", act: openMenu("^Urlaub", "wide") },
  { name: "library-sort-menu", fixture: "default", route: "library", act: openMenu("^Sortieren$") },
  { name: "library-format-menu", fixture: "default", route: "library", act: openMenu("^Format$", "wide") },
  { name: "library-scope-menu", fixture: "default", route: "library", act: openMenu("^Alben$", "narrow") },
  { name: "wall", fixture: "default", route: "wall" },
  { name: "wall-more-menu", fixture: "default", route: "wall", act: openMenu("^Mehr zu dieser Wand$", "wide") },
  { name: "frames", fixture: "default", route: "frames" },
  { name: "frame-detail", fixture: "default", route: "frames/AA0000000001" },
  { name: "frame-detail-menu", fixture: "default", route: "frames/AA0000000001", act: openMenu("^Mehr$") },
  { name: "schedules", fixture: "default", route: "schedules" },
  { name: "activity", fixture: "default", route: "activity" },
  { name: "settings", fixture: "default", route: "settings" },
  { name: "settings-zip-menu", fixture: "default", route: "settings", act: openMenu("^Album als ZIP") },
];
