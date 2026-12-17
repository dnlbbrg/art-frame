// Lab states of the library, the ones the other lab files do not reach: Sources with
// pictures, sort and format menus, the album picker, rename and delete, purge, and every state as a non-admin.
// Run with `npm run lab -- --state-file library-coverage --lang de,en`. An act that finds nothing throws.

/** Runs `fn(view)` in the page with the library view; throws when it answers false. */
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
  if (!ok) throw new Error(`library-coverage ${name}: the control was not found`);
  await page.waitForTimeout(700);
};

const selectTwo = inView("select", (view) => {
  Object.assign(view, {
    selecting: true,
    selected: new Set(
      view
        .images()
        .slice(0, 2)
        .map((i) => i.id),
    ),
  });
  return true;
});

// The format menu lists "format:*" first; the sort menu holds "sort:*" (on the phone both parts in one menu).
// The act runs in the page from its source, so each kind is its own function without a closure.
const openMenu = (kind) =>
  inView(
    `menu ${kind}`,
    kind === "format"
      ? (view, deep) => {
          const narrow = view.size === "narrow";
          const menu = deep(
            view.shadowRoot,
            (el) => el.localName === "af-menu" && (el.items ?? []).some((i) => i.id.startsWith(narrow ? "sort:" : "format:")) && (narrow || el.items[0].id.startsWith("format:")),
          );
          const trigger = menu?.querySelector("[slot=trigger]");
          trigger?.click();
          return !!trigger;
        }
      : (view, deep) => {
          const menu = deep(view.shadowRoot, (el) => el.localName === "af-menu" && (el.items ?? []).some((i) => i.id.startsWith("sort:")));
          const trigger = menu?.querySelector("[slot=trigger]");
          trigger?.click();
          return !!trigger;
        },
  );

const picker = inView("picker", (view) => {
  view.pickAlbum = view
    .images()
    .slice(0, 2)
    .map((i) => i.id);
  return true;
});

// the album's menu opens the rename dialog: the row's menu in the rail, else the menu next to the album's name
const rename = inView("rename", (view) => {
  const rail = view.shadowRoot.querySelector("lib-rail");
  if (rail) {
    const row = rail.shadowRoot.querySelector('.row[data-album="album-natur"], .row[data-album="album:album-natur"]');
    row?.querySelector("af-menu")?.dispatchEvent(new CustomEvent("af-select", { detail: { id: "rename" } }));
    return !!row;
  }
  const menu = view.shadowRoot.querySelector("af-menu.album-actions");
  menu?.dispatchEvent(new CustomEvent("af-select", { detail: { id: "rename" } }));
  return !!menu;
});

// the album's actions: in the toolbar where no rail shows, else the current rail row's menu
const albumMenu = inView("album menu", (view) => {
  const rail = view.shadowRoot.querySelector("lib-rail");
  const trigger = rail ? rail.shadowRoot.querySelector(".row.current af-menu.more [slot=trigger]") : view.shadowRoot.querySelector("af-menu.album-actions [slot=trigger]");
  trigger?.click();
  return !!trigger;
});

const deleteAlbum = inView("delete album", (view) => {
  view.confirm = { kind: "album", id: "album-natur", name: "Natur" };
  return true;
});

const purge = inView("purge", (view) => {
  const ids = view
    .images()
    .slice(0, 1)
    .map((i) => i.id);
  if (!ids.length) return false;
  view.confirm = { kind: "purge", ids };
  return true;
});

// the picture title in the viewer is an in-place field: focused, it is the rename state (on the phone inside the opened info sheet)
const renamePicture = async (page) => {
  await page.waitForTimeout(900);
  const ok = await page.evaluate(async () => {
    const deep = (root, test) => {
      for (const el of root.querySelectorAll("*")) {
        if (test(el)) return el;
        const inner = el.shadowRoot && deep(el.shadowRoot, test);
        if (inner) return inner;
      }
      return null;
    };
    const viewer = deep(document.querySelector("artframe-studio-panel").shadowRoot, (el) => el.localName === "lib-viewer");
    if (!viewer) return false;
    // on the phone the title sits in the info sheet, so the sheet opens first
    viewer.infoOpen = true;
    await viewer.updateComplete;
    const title = viewer.shadowRoot.querySelector("af-field.title");
    title?.focus();
    return !!title;
  });
  if (!ok) throw new Error("library-coverage rename picture: the control was not found");
  await page.waitForTimeout(700);
};

const formatPortrait = inView("format", (view) => {
  view.format = "portrait";
  return true;
});

const sortTitle = inView("sort", (view) => {
  view.sort = "title";
  return true;
});

const states = [
  { name: "coverage-upload-source", fixture: "default", route: "library/source/upload" },
  { name: "coverage-media-source", fixture: "default", route: "library/source/media_source" },
  { name: "coverage-format-portrait", fixture: "default", route: "library", act: formatPortrait },
  { name: "coverage-sort-title", fixture: "default", route: "library", act: sortTitle },
  { name: "coverage-format-menu", fixture: "default", route: "library", act: openMenu("format") },
  { name: "coverage-sort-menu", fixture: "default", route: "library", act: openMenu("sort") },
  { name: "coverage-album-picker", fixture: "default", route: "library", act: picker },
  { name: "coverage-album-rename", fixture: "default", route: "library/album/album-natur", act: rename },
  { name: "coverage-album-menu", fixture: "default", route: "library/album/album-natur", act: albumMenu },
  { name: "coverage-album-delete", fixture: "default", route: "library/album/album-natur", act: deleteAlbum },
  { name: "coverage-purge", fixture: "default", route: "library/trash", act: purge },
  { name: "coverage-viewer-rename", fixture: "default", route: "library/image/img-0002", act: renamePicture },
  { name: "coverage-framepics-frame", fixture: "framepics", route: "library/imports/AA0000000002" },
  { name: "coverage-na-list", fixture: "nonadmin", route: "library" },
  { name: "coverage-na-select", fixture: "nonadmin", route: "library", act: selectTwo },
  { name: "coverage-na-trash", fixture: "nonadmin", route: "library/trash" },
  { name: "coverage-na-trash-select", fixture: "nonadmin", route: "library/trash", act: selectTwo },
  { name: "coverage-na-trashed-viewer", fixture: "nonadmin", route: "library/image/img-0020" },
  { name: "coverage-na-viewer", fixture: "nonadmin", route: "library/image/img-0001" },
  { name: "coverage-na-picker", fixture: "nonadmin", route: "library", act: picker },
  { name: "coverage-na-album", fixture: "nonadmin", route: "library/album/album-urlaub" },
  { name: "coverage-na-empty", fixture: "nonadmin", route: "library/source/upload", act: inView("search", (view) => (view.onSearch("Qwertz"), true)) },
];

export default states;
