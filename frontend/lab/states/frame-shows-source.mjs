// What a frame shows (source states): the "Zeigt" section and its editor, every state, German and English.
// `npm run lab -- --state-file frame-shows-source`. Fixtures live in src/data/fixtures/frame-shows-source.ts. An act that finds nothing
// throws, so a state that never showed its part is never a green shot.

/** Runs `fn(root, deep)` in the page with the panel's shadow root; throws when it answers false. */
const inPage =
  (name, fn, settle = 900) =>
  async (page) => {
    await page.waitForTimeout(settle);
    const ok = await page.evaluate(
      async ([source]) => {
        const deep = (root, test) => {
          for (const el of root.querySelectorAll("*")) {
            if (test(el)) return el;
            const inner = el.shadowRoot && deep(el.shadowRoot, test);
            if (inner) return inner;
          }
          return null;
        };
        return new Function("root", "deep", `return (${source})(root, deep)`)(document.querySelector("artframe-studio-panel").shadowRoot, deep);
      },
      [fn.toString()],
    );
    if (!ok) throw new Error(`frame-shows-source ${name}: the part was not found`);
    await page.waitForTimeout(500);
  };

/** Scrolls the "Zeigt" section into the middle of the screen. */
const section = inPage("section", (root, deep) => {
  const el = deep(root, (e) => e.localName === "af-frame-shows");
  el?.scrollIntoView({ block: "center" });
  return !!el?.shadowRoot?.querySelector(".sentence, .skeleton");
});

/** The editor opens through its deep link: it must be open and hold its sentence. */
const editor = inPage(
  "editor",
  (root, deep) => {
    const el = deep(root, (e) => e.localName === "af-shows-editor");
    return !!el && el.open && !!el.shadowRoot?.querySelector(".live");
  },
  1500,
);

/** Opens the editor and scrolls a part of it (a selector in the editor's shadow root) into view. */
const partOf = (selector) => async (page) => {
  await page.waitForTimeout(1500);
  const ok = await page.evaluate((sel) => {
    const deep = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.localName === "af-shows-editor") return el;
        const inner = el.shadowRoot && deep(el.shadowRoot);
        if (inner) return inner;
      }
      return null;
    };
    const el = deep(document.querySelector("artframe-studio-panel").shadowRoot);
    const part = el?.shadowRoot?.querySelector(sel);
    part?.scrollIntoView({ block: "center" });
    return !!el?.open && !!part;
  }, selector);
  if (!ok) throw new Error(`frame-shows-source: editor part ${selector} not found`);
  await page.waitForTimeout(400);
};

/** The frame's detail sheet on the wall, opened through the first frame's hit area. */
const wallPanel = inPage("wall panel", async (root, deep) => {
  const hit = deep(root, (e) => e.localName === "af-wall-stage")?.shadowRoot.querySelector(".slot .hit");
  hit?.click();
  await new Promise((ok) => setTimeout(ok, 900));
  return !!hit && !!deep(root, (e) => e.localName === "af-wall-frame-detail");
});

const detail = "frames/AA0000000003";
const edit = "frames/AA0000000003?shows=edit";

const entries = [
  { name: "shows-own-albums", fixture: "sourceOwnAlbums", route: detail, act: section },
  { name: "shows-editor-albums", fixture: "sourceOwnAlbums", route: edit, act: editor },
  { name: "shows-editor-static", fixture: "sourceStatic", route: edit, act: editor },
  { name: "shows-wall", fixture: "sourceWall", route: detail, act: section },
  { name: "shows-editor-wall", fixture: "sourceWall", route: edit, act: editor },
  { name: "shows-own-over-wall", fixture: "sourceOwnOverWall", route: detail, act: section },
  { name: "shows-several", fixture: "sourceSeveral", route: detail, act: section },
  { name: "shows-frame", fixture: "sourceFrameGen2", route: edit, act: partOf(".group") },
  { name: "shows-frame-gen1", fixture: "sourceFrameGen1", route: "frames/AA0000000001?shows=edit", act: editor },
  { name: "shows-library", fixture: "sourceLibrary", route: detail, act: section },
  { name: "shows-empty", fixture: "sourceEmpty", route: detail, act: section },
  { name: "shows-deleted", fixture: "sourceDeleted", route: edit, act: partOf(".albums .helper") },
  { name: "shows-budget", fixture: "sourceBudget", route: edit, act: partOf("af-budget-meter") },
  { name: "shows-asleep", fixture: "sourceAsleep", route: detail, act: section },
  { name: "shows-paused", fixture: "sourcePaused", route: detail, act: section },
  { name: "shows-never", fixture: "sourceNever", route: detail, act: section },
  { name: "shows-offline", fixture: "sourceOffline", route: detail, act: section },
  { name: "shows-slideshow", fixture: "sourceSlideshow", route: detail, act: section },
  { name: "shows-nonadmin", fixture: "sourceNonAdmin", route: detail, act: section },
  { name: "shows-loading", fixture: "sourceLoading", route: edit, act: partOf("[data-key]") },
  { name: "shows-list", fixture: "sourceOwnAlbums", route: "frames", act: inPage("list", (root, deep) => !!deep(root, (e) => e.localName === "af-frame-unit")) },
  { name: "shows-wall-panel", fixture: "sourceOwnAlbums", route: "wall", act: wallPanel },
];

export default entries.flatMap((entry) => [
  { ...entry, lang: "de" },
  { ...entry, name: `${entry.name}-en`, lang: "en" },
]);
