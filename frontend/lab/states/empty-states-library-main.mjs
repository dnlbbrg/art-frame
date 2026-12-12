// Lab states of the library's empty and error states, S C1 to C14 and L2 (`npm run lab -- --state-file empty-states-library-main`).
// Every page tier state carries gate: { dead: true } for lab/empty-gate-run.mjs. An act that finds nothing throws.

/** Runs `fn(view, deep)` in the page with the library view; throws when it answers false. */
const inView = (name, fn) => async (page) => {
  await page.waitForTimeout(900);
  const ok = await page.evaluate(
    ([source]) => {
      const deep = (root, test) => {
        for (const el of root.querySelectorAll("*")) {
          if (test(el)) return el;
          const inner = el.shadowRoot && deep(el.shadowRoot, test);
          if (inner) return inner;
        }
        return null;
      };
      const view = deep(document.querySelector("artframe-studio-panel").shadowRoot, (el) => el.localName === "af-view-library");
      return view ? new Function("view", "deep", `return (${source})(view, deep)`)(view, deep) : false;
    },
    [fn.toString()],
  );
  if (!ok) throw new Error(`empty-states-library-main ${name}: the control was not found`);
  await page.waitForTimeout(600);
};

const searchNothing = inView("search", (view) => {
  view.onSearch("Qwertz");
  return true;
});

const portraitFilter = inView("filter", (view) => {
  view.format = "portrait";
  return true;
});

// the library stops answering, then the page asks again for a query it has not cached
const libraryDown = async (page) => {
  await page.waitForTimeout(900);
  const ok = await page.evaluate(() => {
    const transport = document.querySelector("artframe-studio-panel")?.store?.transport;
    if (!transport) return false;
    const call = transport.call.bind(transport);
    transport.call = (type, payload) => (type === "artframe_studio/library/list" ? Promise.reject(new Error("socket closed")) : call(type, payload));
    return true;
  });
  if (!ok) throw new Error("empty-states-library-main library down: the transport was not found");
  await searchNothing(page);
};

// eight files go in: the server turns three of them down
const sendFiles = inView("upload", (view) => {
  const upload = view.queue.options.upload;
  view.queue.options.upload = async (file, ctx) => {
    if (/^(big|huge)/.test(file.name)) throw Object.assign(new Error("x"), { code: file.name.startsWith("big") ? "too_large" : "too_many_pixels" });
    return upload(file, ctx);
  };
  // real pixels, so the arrived pictures show as pictures
  const shot = async (name, type, hue) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 240, height: 320 });
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = `hsl(${hue} 45% 78%)`;
    ctx.fillRect(0, 0, 240, 320);
    ctx.fillStyle = `hsl(${hue} 50% 38%)`;
    ctx.fillRect(0, 200, 240, 120);
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/png"));
    return new File([blob], name, { type });
  };
  Promise.all([
    shot("a.png", "image/png", 20),
    shot("b.png", "image/png", 80),
    shot("c.png", "image/png", 150),
    shot("d.png", "image/png", 210),
    shot("e.png", "image/png", 300),
    shot("big1.heic", "image/heic", 0),
    shot("huge2.png", "image/png", 0),
    shot("Rechnung.pdf", "application/pdf", 0),
  ]).then((files) => view.addFiles(files));
  return true;
});

// the queue needs a moment for eight files, then the notice stands
const rejectSome = async (page) => {
  await sendFiles(page);
  await page.waitForTimeout(3000);
};

// the list call never answers, so the first load of a query shows the progress line (L2)
const listStalls = async (page) => {
  await page.waitForTimeout(900);
  const ok = await page.evaluate(() => {
    const transport = document.querySelector("artframe-studio-panel")?.store?.transport;
    if (!transport) return false;
    const call = transport.call.bind(transport);
    transport.call = (type, payload) => (type === "artframe_studio/library/list" ? new Promise(() => undefined) : call(type, payload));
    return true;
  });
  if (!ok) throw new Error("empty-states-library-main list stalls: the transport was not found");
  // a first load has no earlier tiles to dim, so the progress line stands alone
  await inView("list stalls", (view) => {
    view.store.value.invalidateLibrary();
    view.lastItems = [];
    view.requestUpdate();
    return true;
  })(page);
};

const dragOver = (types) => async (page) => {
  await page.waitForTimeout(900);
  await page.evaluate((list) => {
    const dt = new DataTransfer();
    for (const type of list) dt.items.add(new File(["x"], type === "application/pdf" ? "Rechnung.pdf" : "bild.jpg", { type }));
    window.dispatchEvent(new DragEvent("dragenter", { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, types);
  await page.waitForTimeout(500);
};

export default [
  { name: "c1-no-images", fixture: "nopictures", route: "library", gate: { dead: true } },
  { name: "c2-album-empty", fixture: "default", route: "library/album/album-urlaub", gate: { dead: true } },
  { name: "c3-no-albums", fixture: "noalbums", route: "library" },
  { name: "c4-albums-all-empty", fixture: "albumsallempty", route: "library" },
  { name: "c5-search-no-hit", fixture: "default", route: "library", act: searchNothing, gate: { dead: true } },
  { name: "c6-no-frame-images", fixture: "nopictures", route: "library/imports", gate: { dead: true } },
  { name: "c7-filters-none", fixture: "filtersnone", route: "library/album/album-urlaub", act: portraitFilter, gate: { dead: true } },
  { name: "c8-trash-empty", fixture: "nopictures", route: "library/trash", gate: { dead: true } },
  { name: "c9-library-failed", fixture: "default", route: "library", act: libraryDown, gate: { dead: true } },
  { name: "c10-image-missing", fixture: "default", route: "library/image/img-gone", gate: { dead: true } },
  { name: "l2-loading", fixture: "default", route: "library", act: listStalls },
  { name: "c12-upload-rejected", fixture: "uploadrejected", route: "library", act: rejectSome },
  { name: "c13-drag", fixture: "default", route: "library", act: dragOver(["image/jpeg"]) },
  { name: "c13-drag-invalid", fixture: "default", route: "library", act: dragOver(["application/pdf"]) },
  { name: "c14-disk-full", fixture: "disklow", route: "library", gate: { dead: true } },
];
