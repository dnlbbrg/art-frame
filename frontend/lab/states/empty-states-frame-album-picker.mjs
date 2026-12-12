// Lab states of the frame album (B10, B11, B12, B14, B15, L3) and the picker (B18, B19, B20).
// Run: LAB_BUNDLE=<dir> npm run lab -- --state-file empty-states-frame-album-picker --widths 390,1440 --themes light,dark --lang de,en
// The mock answers every album listing, so an act puts the frame detail into the load state the state is about.
// An act that finds nothing throws.
const ROUTE = "frames/AA0000000003";

/** Runs `fn(deep, root)` in the page; throws when it answers false. */
const inPage = (name, fn, arg) => async (page) => {
  await page.waitForTimeout(900);
  const ok = await page.evaluate(
    async ([source, input]) => {
      const deep = (root, test) => {
        for (const el of root.querySelectorAll("*")) {
          if (test(el)) return el;
          const inner = el.shadowRoot && deep(el.shadowRoot, test);
          if (inner) return inner;
        }
        return null;
      };
      const root = document.querySelector("artframe-studio-panel").shadowRoot;
      return await new Function("deep", "root", `return (${source})(deep, root, ${JSON.stringify(input ?? null)})`)(deep, root);
    },
    [fn.toString(), arg],
  );
  if (!ok) throw new Error(`empty-states-frame-album-picker ${name}: the control was not found`);
  await page.waitForTimeout(700);
};

/** The album section of the detail takes this load state. */
const album = (name, load) =>
  inPage(
    name,
    async (deep, root, state) => {
      const detail = deep(root, (el) => el.localName === "af-frame-detail");
      if (!detail) return false;
      detail.album = state;
      return true;
    },
    load,
  );

/** The detail's own album listing gives the thumbnails; the act keeps them and fills the album to ten. */
const full = inPage("full", async (deep, root) => {
  const detail = deep(root, (el) => el.localName === "af-frame-detail");
  const current = detail?.album;
  if (current?.status !== "ready") return false;
  const entries = Array.from({ length: 10 }, (_, i) => ({ ...current.entries[i % current.entries.length], image_index: i + 1 }));
  detail.album = { ...current, entries, capacity: 10 };
  return true;
});

/** Gen 1 hint under a ready album. */
const gen1 = inPage("gen1", async (deep, root) => {
  const el = deep(root, (e) => e.localName === "af-frame-album");
  if (!el) return false;
  el.gen1 = true;
  return true;
});

const openPicker = inPage("picker", async (deep, root) => {
  const button = deep(root, (el) => el.localName === "af-frame-detail")?.shadowRoot.querySelector("af-button[variant=primary]");
  button?.click();
  await new Promise((ok) => setTimeout(ok, 700));
  return !!button;
});

const searchNothing = inPage("search", async (deep, root) => {
  const button = deep(root, (el) => el.localName === "af-frame-detail")?.shadowRoot.querySelector("af-button[variant=primary]");
  button?.click();
  await new Promise((ok) => setTimeout(ok, 700));
  const picker = deep(root, (el) => el.localName === "af-frame-picker");
  const field = picker?.shadowRoot.querySelector("af-field[variant=search]")?.shadowRoot.querySelector("input");
  if (!field) return false;
  const target = field;
  target.value = "Qwertz";
  target.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  await new Promise((ok) => setTimeout(ok, 700));
  return true;
});

const emptyAlbum = inPage("album", async (deep, root) => {
  const button = deep(root, (el) => el.localName === "af-frame-detail")?.shadowRoot.querySelector("af-button[variant=primary]");
  button?.click();
  await new Promise((ok) => setTimeout(ok, 700));
  const picker = deep(root, (el) => el.localName === "af-frame-picker");
  const reg = picker?.shadowRoot.querySelector("af-filter-register");
  const options = [...(reg?.shadowRoot.querySelectorAll("button") ?? [])];
  const last = options.at(-1);
  last?.click();
  return !!last;
});

const states = [
  { name: "b10-noapp", fixture: "noapp", route: ROUTE, act: album("noapp", { status: "error", code: "app_not_connected" }) },
  { name: "b11-signedout", fixture: "appauth", route: ROUTE },
  { name: "b12-unavailable", fixture: "albumerror", route: ROUTE, act: album("unavailable", { status: "error", code: "unknown" }) },
  { name: "b14-full-noapp", fixture: "fullnoapp", route: ROUTE, act: full },
  { name: "b15-gen1", fixture: "default", route: ROUTE, act: gen1 },
  { name: "l3-album-loading", fixture: "default", route: ROUTE, act: album("loading", { status: "loading" }) },
  { name: "b18-picker-no-library", gate: { dead: true }, fixture: "nopictures", route: ROUTE, act: openPicker },
  { name: "b19-picker-empty-album", gate: { dead: true }, fixture: "default", route: ROUTE, act: emptyAlbum },
  { name: "b20-picker-no-hit", gate: { dead: true }, fixture: "default", route: ROUTE, act: searchNothing },
];

export default [...states, ...states.map((e) => ({ ...e, name: `${e.name}-en`, lang: "en" }))];
