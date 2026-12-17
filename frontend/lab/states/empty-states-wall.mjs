// Lab states of the wall's empty and error states, S E1 to E9, E11, E12 (`npm run lab -- --state-file empty-states-wall`).
// Every page tier state carries gate: { dead: true } for lab/empty-gate-run.mjs. An act that finds nothing throws.

/** Runs `fn(root, deep, openPicker)` in the page with the panel's shadow root; throws when it answers false. */
const inPage = (name, fn) => async (page) => {
  await page.waitForTimeout(900);
  const ok = await page.evaluate(
    ([source]) => {
      const deepFind = (root, test) => {
        for (const el of root.querySelectorAll("*")) {
          if (test(el)) return el;
          const inner = el.shadowRoot && deepFind(el.shadowRoot, test);
          if (inner) return inner;
        }
        return null;
      };
      // the narrow picker lives in a sheet: its row button opens it first
      const openPicker = async () => {
        const panel = document.querySelector("artframe-studio-panel").shadowRoot;
        if (!deepFind(panel, (el) => el.localName === "af-wall-picker")) {
          deepFind(panel, (el) => el.localName === "af-button" && el.closest?.(".row-head"))?.click();
          await new Promise((ok) => setTimeout(ok, 600));
        }
        return deepFind(panel, (el) => el.localName === "af-wall-picker");
      };
      return new Function("root", "deep", "openPicker", `return (${source})(root, deep, openPicker)`)(document.querySelector("artframe-studio-panel").shadowRoot, deepFind, openPicker);
    },
    [fn.toString()],
  );
  if (!ok) throw new Error(`empty-states-wall ${name}: the control was not found`);
  await page.waitForTimeout(500);
};

const searchNothing = inPage("search", async (root, deep, openPicker) => {
  const picker = await openPicker();
  if (!picker) return false;
  picker.query = "Qwertz";
  return true;
});

// the library stops answering, then the picker asks for a query it has not cached
const libraryDown = inPage("library", async (root, deep, openPicker) => {
  const shell = deep(root, (el) => "store" in el && "mockTransport" in el) ?? document.querySelector("artframe-studio-panel");
  const picker = await openPicker();
  const transport = shell?.store?.transport;
  if (!picker || !transport) return false;
  const call = transport.call.bind(transport);
  transport.call = (type, payload) => (type === "artframe_studio/library/list" ? Promise.reject(new Error("socket closed")) : call(type, payload));
  picker.query = "Qwertz";
  return true;
});

const picker = inPage("picker", async (root, deep, openPicker) => !!(await openPicker()));

const present = inPage("present", (root, deep) => {
  const button = deep(root, (el) => el.localName === "af-icon-button" && el.getAttribute("icon") === "fullscreen");
  button?.click();
  return !!button;
});

// the second frame of the wall opens its detail sheet through the frame's own button
const offlineFrame = inPage("offline frame", (root, deep) => {
  const hit = [...(deep(root, (el) => el.localName === "af-wall-stage")?.shadowRoot.querySelectorAll(".slot .hit") ?? [])][1];
  hit?.click();
  return !!hit;
});

export default [
  { name: "e1-no-wall", fixture: "wallNone", route: "wall", gate: { dead: true } },
  { name: "e1-no-wall-unshown", fixture: "wallNoneOneShown", route: "wall", gate: { dead: true } },
  { name: "e2-no-wall-nonadmin", fixture: "wallNoneNonAdmin", route: "wall", gate: { dead: true } },
  { name: "e3-no-frames", fixture: "empty", route: "wall", gate: { dead: true } },
  { name: "e3-no-frames-nonadmin", fixture: "wallNoFramesNonAdmin", route: "wall", gate: { dead: true } },
  { name: "e4-wall-without-frames", fixture: "wallBare", route: "wall" },
  { name: "e5-photo-missing", fixture: "wallPhotoMissing", route: "wall", expectFailed: ["/verschwunden.jpg"] },
  { name: "e6-picker-no-images", fixture: "nopictures", route: "wall", act: picker },
  { name: "e7-picker-no-match", fixture: "default", route: "wall", act: searchNothing },
  { name: "e8-picker-load-failed", fixture: "default", route: "wall", act: libraryDown },
  { name: "e9-present-no-image", fixture: "wallNoNewImage", route: "wall", act: present },
  { name: "e11-send-lost", fixture: "lost", route: "wall", act: picker },
  { name: "e12-frame-offline", fixture: "wallFrameOffline", route: "wall", act: offlineFrame },
];
