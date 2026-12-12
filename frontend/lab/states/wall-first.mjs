// The first wall (no place yet, frames exist): picker left, live preview right.
// Run with `LAB_BUNDLE=<scratch bundle> npm run lab -- --state-file wall-first`.
// `photo-N` picks the Nth wall photo (click on its tile) to see the frames on every shipped photo.
const pick = (n) => async (page) => {
  await page.evaluate((i) => {
    const walk = (root, sel) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.matches(sel)) return el;
        const hit = el.shadowRoot && walk(el.shadowRoot, sel);
        if (hit) return hit;
      }
      return null;
    };
    const group = walk(document.querySelector("artframe-studio-panel").shadowRoot, "af-wall-backgrounds");
    group.shadowRoot.querySelectorAll("af-thumb")[i].click();
  }, n);
  await page.waitForTimeout(900);
};
export default [
  { name: "wall-first", fixture: "wallNone", route: "wall", lang: "de" },
  { name: "wall-first-one-shown", fixture: "wallNoneOneShown", route: "wall", lang: "de" },
  ...[1, 2, 3].map((i) => ({ name: `wall-first-photo-${i + 1}`, fixture: "wallNone", route: "wall", lang: "de", act: pick(i) })),
];
