// The wall view for `npm run lab -- --states wall`: the default wall in German and English, a second
// place, and edit mode (tray folded, dock back at the bottom).
const clickDeep =
  (selector, pick = 0) =>
  async (page) => {
    // a real mouse click at the target's centre, as a person would tap it
    const box = await page.evaluate(
      ([sel, n]) => {
        const found = [];
        const walk = (root) => {
          for (const el of root.querySelectorAll("*")) {
            if (el.matches(sel.split(" ")[0])) found.push(el);
            if (el.shadowRoot) walk(el.shadowRoot);
          }
        };
        walk(document.querySelector("artframe-studio-panel").shadowRoot);
        // "host inner" reaches into the host's shadow root (a descendant selector stops at the boundary)
        const inner = sel.split(" ")[1];
        const hit = inner ? found.flatMap((h) => [...(h.shadowRoot ?? h).querySelectorAll(inner)])[n] : found[n];
        const r = hit?.getBoundingClientRect();
        return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
      },
      [selector, pick],
    );
    if (!box) throw new Error(`${selector} #${pick} not found`);
    await page.mouse.click(box.x, box.y);
    await page.waitForTimeout(700);
  };

export default [
  { name: "wall-de", fixture: "default", route: "wall", lang: "de" },
  { name: "wall-en", fixture: "default", route: "wall", lang: "en" },
  { name: "wall-place2-de", fixture: "default", route: "wall", lang: "de", act: clickDeep("af-wall-tabs button.tab", 1) },
  { name: "wall-edit-de", fixture: "default", route: "wall", lang: "de", act: clickDeep('af-icon-button[icon="edit"]') },
];
