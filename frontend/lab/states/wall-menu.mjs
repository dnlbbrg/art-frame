// The wall's frame context menu (right click in view mode) and the side panel of a selected frame with its
// remove action: `npm run lab -- --state-file wall-menu`.
const frameBox = async (page, nth) =>
  page.evaluate((n) => {
    const find = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.localName === "af-wall-stage") return el;
        const hit = el.shadowRoot && find(el.shadowRoot);
        if (hit) return hit;
      }
      return null;
    };
    const stage = find(document.querySelector("artframe-studio-panel").shadowRoot);
    const r = stage.shadowRoot.querySelectorAll(".slot .hit")[n].getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, nth);

export default [
  {
    name: "wall-context-menu",
    fixture: "default",
    route: "wall",
    lang: "de",
    act: async (page) => {
      await page.waitForTimeout(900);
      const box = await frameBox(page, 1);
      await page.mouse.click(box.x, box.y, { button: "right" });
      await page.waitForTimeout(500);
    },
  },
  {
    name: "wall-frame-panel",
    fixture: "default",
    route: "wall",
    lang: "de",
    act: async (page) => {
      await page.waitForTimeout(900);
      const box = await frameBox(page, 1);
      await page.mouse.click(box.x, box.y);
      await page.waitForTimeout(900);
      // the panel scrolls: bring its last action into view
      await page.evaluate(() => {
        const find = (root) => {
          for (const el of root.querySelectorAll("*")) {
            if (el.localName === "af-wall-frame-detail") return el;
            const hit = el.shadowRoot && find(el.shadowRoot);
            if (hit) return hit;
          }
          return null;
        };
        find(document.querySelector("artframe-studio-panel").shadowRoot)?.shadowRoot.querySelector(".remove")?.scrollIntoView({ block: "end" });
      });
      await page.waitForTimeout(300);
    },
  },
];
