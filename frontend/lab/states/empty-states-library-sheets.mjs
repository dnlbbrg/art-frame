// Lab states of the library sheets' empty and error states: C11 (trashed image viewer), C15 (send sheet, every
// frame offline), D1 to D4 (import sheet). Run: LAB_BUNDLE=<dir> npm run lab -- --state-file empty-states-library-sheets
// Every state carries gate: { dead: true } for lab/empty-gate-run.mjs. An act that finds nothing throws.

/** Runs `fn(view, deep, arg)` in the page with the library view; throws when it answers false. */
const inLibrary = (name, fn, arg) => async (page) => {
  await page.waitForTimeout(900);
  const ok = await page.evaluate(
    async ([source, arg]) => {
      const deep = (root, test) => {
        for (const el of root.querySelectorAll("*")) {
          if (test(el)) return el;
          const inner = el.shadowRoot && deep(el.shadowRoot, test);
          if (inner) return inner;
        }
        return null;
      };
      const view = deep(document.querySelector("artframe-studio-panel").shadowRoot, (el) => el.localName === "af-view-library");
      if (!view) return false;
      return new Function("view", "deep", "arg", `return (${source})(view, deep, arg)`)(view, deep, arg);
    },
    [fn.toString(), arg],
  );
  if (!ok) throw new Error(`empty-states-library-sheets ${name}: the control was not found`);
  await page.waitForTimeout(700);
};

/** Opens the import sheet with its own media browser, then enters one folder when `enterId` is set. */
const importWith = (name, browse, enter) =>
  inLibrary(
    name,
    async (view, deep, arg) => {
      view.importOpen = true;
      await view.updateComplete;
      await new Promise((r) => setTimeout(r, 500));
      const sheet = deep(view.shadowRoot, (el) => el.localName === "lib-import");
      if (!sheet) return false;
      // the browser is built in the page from its source text
      sheet.browse = new Function("return (" + arg.browse + ")")();
      await sheet.load(undefined);
      if (arg.enter) {
        sheet.enter(arg.enter);
        await new Promise((r) => setTimeout(r, 400));
      }
      return true;
    },
    { browse, enter },
  );

const browses = {
  none: `async () => ({ title: "Medien", media_content_id: "media-source://", media_class: "directory", can_expand: true, can_play: false, children: [] })`,
  emptyFolder: `async (id) => ({ title: "Urlaub 2024", media_content_id: id ?? "media-source://", media_class: "directory", can_expand: true, can_play: false, children: [] })`,
  noBytes: `async (id) => ({ title: "Kamera Eingang", media_content_id: id ?? "media-source://", media_class: "directory", can_expand: true, can_play: false, children: [{ title: "Eingang", media_content_id: "media-source://camera/entrance", media_class: "directory", can_expand: true, can_play: false, thumbnail: null }, { title: "Garage", media_content_id: "media-source://camera/garage", media_class: "directory", can_expand: true, can_play: false, thumbnail: null }] })`,
  failing: `async (id) => { if (id) throw new Error("socket closed"); return { title: "Medien", media_content_id: "media-source://", media_class: "directory", can_expand: true, can_play: false, children: [] }; }`,
};

const states = [
  { name: "c11-trashed-viewer", fixture: "default", route: "library/image/img-0020", gate: { dead: true } },
  {
    name: "c15-send-all-offline",
    fixture: "libAllOffline",
    route: "library",
    gate: { dead: true },
    act: inLibrary("send", (view) => {
      view.openSend(["img-0001"]);
      return true;
    }),
  },
  { name: "d1-import-no-source", fixture: "default", route: "library", gate: { dead: true }, act: importWith("d1", browses.none) },
  {
    name: "d2-import-empty-folder",
    fixture: "default",
    route: "library",
    gate: { dead: true },
    act: importWith("d2", browses.emptyFolder, { title: "Urlaub 2024", media_content_id: "media-source://media_source/local/urlaub" }),
  },
  {
    name: "d3-import-no-bytes",
    fixture: "default",
    route: "library",
    gate: { dead: true },
    act: importWith("d3", browses.noBytes, { title: "Kamera Eingang", media_content_id: "media-source://camera/entrance" }),
  },
  {
    name: "d4-import-folder-fails",
    fixture: "default",
    route: "library",
    gate: { dead: true },
    act: importWith("d4", browses.failing, { title: "Urlaub 2024", media_content_id: "media-source://media_source/local/urlaub" }),
  },
];

export default [...states, ...states.map((e) => ({ ...e, name: `${e.name}-en`, lang: "en" }))];
