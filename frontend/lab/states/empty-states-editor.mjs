// Lab states of the image studio's empty and error states, S I1 to I9 (`npm run lab -- --state-file empty-states-editor`).
// I4 to I9 show the studio with its picture and live in empty-states-editor-filled.mjs (not run through the empty state gate).
// The studio runs on a library picture; an act drives the page into the state. An act that finds nothing throws.
// I1 opens the studio route of an id the library does not have. I2 opens a real picture and then removes it through the
// store actions (trash, purge), the path a deletion while the studio is open takes. No state of the studio is set by hand.

export const ROUTE = "library/image/img-0001/studio";

/** Runs `fn(studio, panel)` in the page with the open af-studio; throws when it answers false. */
export const inStudio = (name, fn) => async (page) => {
  await page.waitForTimeout(1800);
  const ok = await page.evaluate(
    async ([source]) => {
      const deepFind = (root, test) => {
        for (const el of root.querySelectorAll("*")) {
          if (test(el)) return el;
          const inner = el.shadowRoot && deepFind(el.shadowRoot, test);
          if (inner) return inner;
        }
        return null;
      };
      const panel = document.querySelector("artframe-studio-panel");
      const studio = deepFind(panel.shadowRoot, (el) => el.localName === "af-studio");
      if (!studio) return false;
      return new Function("studio", "panel", "deepFind", `return (${source})(studio, panel, deepFind)`)(studio, panel, deepFind);
    },
    [fn.toString()],
  );
  if (!ok) throw new Error(`empty-states-editor ${name}: the studio or its control was not found`);
  await page.waitForTimeout(700);
};

const sourceGone = inStudio("I2", async (studio) => {
  const store = studio.store.value;
  await store.actions.trashImages([studio.image.id]);
  await store.actions.purgeImages([studio.image.id]);
  await store.loadLibrary({ view: "trash" });
  return true;
});

export default [
  { name: "i1-no-image", fixture: "default", route: "library/image/img-gone/studio", gate: { dead: true } },
  { name: "i2-original-gone", fixture: "default", route: ROUTE, act: sourceGone, gate: { dead: true } },
  { name: "i3-cannot-open", fixture: "editorBroken", route: ROUTE, gate: { dead: true }, expectFailed: ["/not-an-image.jpg"] },
];
