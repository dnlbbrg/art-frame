// Lab states of the crop hint: the tiles of a mixed library (a portrait and a landscape picture
// suit some frame and stay quiet, a square, a panorama and a strip say "Auf allen 4 Rahmen beschnitten"), the
// viewer's "Auf deinen Rahmen" for a portrait, a landscape and a square picture, and the send rows.
// Run: LAB_BUNDLE=<dir> npm run lab -- --state-file fit-badge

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
  if (!ok) throw new Error(`fit-badge ${name}: the control was not found`);
  await page.waitForTimeout(700);
};

/** The viewer's info sheet open on the phone, so the crops show. */
const viewerInfo = (name) =>
  inLibrary(name, async (view, deep) => {
    const viewer = deep(view.shadowRoot, (el) => el.localName === "lib-viewer");
    if (!viewer) return false;
    viewer.infoOpen = true;
    await viewer.updateComplete;
    return true;
  });

/** The send dialog for one picture with every frame chosen. */
const sendAll = (name, id) =>
  inLibrary(
    name,
    async (view, deep, id) => {
      view.openSend([id]);
      await view.updateComplete;
      await new Promise((r) => setTimeout(r, 400));
      const send = deep(view.shadowRoot, (el) => el.localName === "lib-send");
      const picker = send && deep(send.shadowRoot, (el) => el.localName === "af-frame-targets");
      if (!picker) return false;
      picker.dispatchEvent(new CustomEvent("af-change", { detail: picker.frames.map((f) => f.info.device_id) }));
      await send.updateComplete;
      return true;
    },
    id,
  );

export default [
  { name: "grid-mixed", fixture: "libMixed", route: "library" },
  { name: "grid-mixed-en", fixture: "libMixed", route: "library", lang: "en" },
  { name: "viewer-portrait", fixture: "libMixed", route: "library/image/img-0001", act: viewerInfo("viewer-portrait") },
  { name: "viewer-landscape", fixture: "libMixed", route: "library/image/img-0002", act: viewerInfo("viewer-landscape") },
  { name: "viewer-square", fixture: "libMixed", route: "library/image/img-0004", act: viewerInfo("viewer-square") },
  { name: "send-landscape", fixture: "libMixed", route: "library", act: sendAll("send-landscape", "img-0002") },
];
