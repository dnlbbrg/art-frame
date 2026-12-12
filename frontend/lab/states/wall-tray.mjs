// The wall tray's image search: closed, open, open with a frame chosen, and closed again with the same
// button. On a phone the same picker sits in the "Bild wählen" sheet.
// Run with `npm run lab -- --state-file wall-tray --viewports 1440x900,390x844`.
const inPanel = (page, fn) =>
  page.evaluate((source) => {
    const walk = (root, sel) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.matches(sel)) return el;
        const hit = el.shadowRoot && walk(el.shadowRoot, sel);
        if (hit) return hit;
      }
      return null;
    };
    const find = (sel) => {
      const el = walk(document.querySelector("artframe-studio-panel").shadowRoot, sel);
      if (!el) throw new Error(`${sel} not found`);
      return el;
    };
    return new Function("find", source)(find);
  }, fn);

const phone = (vp) => vp.width < 600;

/** The picker on screen: the tray on a wide wall, the sheet's grid on a phone (opened from the frame row). */
const picker = async (page, vp) => {
  if (phone(vp)) {
    await inPanel(page, `find("af-view-wall").shadowRoot.querySelector(".row-head af-button").click();`);
    await page.waitForTimeout(900);
  }
};
const toggle = async (page, vp) => {
  await inPanel(page, `find('${phone(vp) ? 'af-wall-picker[layout="grid"]' : "af-wall-picker.tray"}').shadowRoot.querySelector(".search-toggle").shadowRoot.querySelector("button").click();`);
  await page.waitForTimeout(500);
};
const chooseFrame = async (page, vp) => {
  if (!phone(vp)) await inPanel(page, `find("af-wall-stage").shadowRoot.querySelector(".slot .hit").click();`);
  await page.waitForTimeout(700);
};

const chain =
  (...steps) =>
  async (page, vp) => {
    for (const step of steps) await step(page, vp);
  };

export default [
  { name: "tray-closed", fixture: "default", route: "wall", lang: "de", act: picker },
  { name: "tray-closed", fixture: "default", route: "wall", lang: "en", act: picker },
  { name: "tray-open", fixture: "default", route: "wall", lang: "de", act: chain(picker, toggle) },
  { name: "tray-open-frame", fixture: "default", route: "wall", lang: "de", act: chain(chooseFrame, picker, toggle) },
  { name: "tray-after-close", fixture: "default", route: "wall", lang: "de", act: chain(picker, toggle, toggle) },
];
