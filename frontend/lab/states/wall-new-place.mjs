// The "Neue Wand" dialog with Home Assistant rooms on offer, and the tab row with "+ Wand" focused (focus ring not clipped).
// Run with `npm run lab -- --state-file wall-new-place --fixture housetidy`.
const press = (selector) => async (page) => {
  await page.evaluate((sel) => {
    const walk = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.matches(sel)) return el;
        const hit = el.shadowRoot && walk(el.shadowRoot);
        if (hit) return hit;
      }
      return null;
    };
    const el = walk(document.querySelector("artframe-studio-panel").shadowRoot);
    if (!el) throw new Error(`${sel} not found`);
    el.click();
  }, selector);
  await page.waitForTimeout(700);
};
const focusAdd = async (page) => {
  await page.keyboard.press("Tab");
  await page.evaluate(() => {
    const walk = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.classList?.contains("add-place")) return el;
        const hit = el.shadowRoot && walk(el.shadowRoot);
        if (hit) return hit;
      }
      return null;
    };
    const el = walk(document.querySelector("artframe-studio-panel").shadowRoot);
    (
      el.shadowRoot?.querySelector("button") ??
      el.querySelector("button") ??
      el
    ).focus();
  });
  await page.waitForTimeout(500);
};

export default [
  {
    name: "wall-new-place-de",
    fixture: "housetidy",
    route: "wall",
    lang: "de",
    act: press("af-button.add-place, .add-place af-icon-button"),
  },
  {
    name: "wall-add-focus-de",
    fixture: "housetidy",
    route: "wall",
    lang: "de",
    act: focusAdd,
  },
];
