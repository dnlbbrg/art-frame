// Lab states of the library, the ones the other lab files do not reach: Sources with
// pictures, sort and format menus, the album picker, rename and delete, purge, and every state as a non-admin.
// Run with `npm run lab -- --state-file qa-library --lang de,en`. An act that finds nothing throws.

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
  if (!ok) throw new Error(`qa-library ${name}: the control was not found`);
  await page.waitForTimeout(700);
};

const selectTwo = inView("select", (view) => {
  Object.assign(view, { selecting: true, selected: new Set(view.images().slice(0, 2).map((i) => i.id)) });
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
          const menu = deep(view.shadowRoot, (el) => el.localName === "af-menu" && (el.items ?? []).some((i) => i.id.startsWith(narrow ? "sort:" : "format:")) && (narrow || el.items[0].id.startsWith("format:")));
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
  view.pickAlbum = view.images().slice(0, 2).map((i) => i.id);
  return true;
});

// the rail renames inline; where no rail shows, the album's menu next to its name opens the rename dialog
const rename = inView("rename", (view) => {
  const rail = view.shadowRoot.querySelector("lib-rail");
  if (rail) {
    rail.startRename("album-natur");
    return true;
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
  const ids = view.images().slice(0, 1).map((i) => i.id);
  if (!ids.length) return false;
  view.confirm = { kind: "purge", ids };
  return true;
});

// the picture title in the viewer turns into a field to rename it (on the phone inside the opened info sheet)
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
    const title = viewer.shadowRoot.querySelector("af-button.title");
    title?.click();
    return !!title;
  });
  if (!ok) throw new Error("qa-library rename picture: the control was not found");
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
  { name: "qa-upload-source", fixture: "default", route: "library/source/upload" },
  { name: "qa-media-source", fixture: "default", route: "library/source/media_source" },
  { name: "qa-format-portrait", fixture: "default", route: "library", act: formatPortrait },
  { name: "qa-sort-title", fixture: "default", route: "library", act: sortTitle },
  { name: "qa-format-menu", fixture: "default", route: "library", act: openMenu("format") },
  { name: "qa-sort-menu", fixture: "default", route: "library", act: openMenu("sort") },
  { name: "qa-album-picker", fixture: "default", route: "library", act: picker },
  { name: "qa-album-rename", fixture: "default", route: "library/album/album-natur", act: rename },
  { name: "qa-album-menu", fixture: "default", route: "library/album/album-natur", act: albumMenu },
  { name: "qa-album-delete", fixture: "default", route: "library/album/album-natur", act: deleteAlbum },
  { name: "qa-purge", fixture: "default", route: "library/trash", act: purge },
  { name: "qa-viewer-rename", fixture: "default", route: "library/image/img-0002", act: renamePicture },
  { name: "qa-framepics-frame", fixture: "framepics", route: "library/imports/AA0000000002" },
  { name: "qa-na-list", fixture: "nonadmin", route: "library" },
  { name: "qa-na-select", fixture: "nonadmin", route: "library", act: selectTwo },
  { name: "qa-na-trash", fixture: "nonadmin", route: "library/trash" },
  { name: "qa-na-trash-select", fixture: "nonadmin", route: "library/trash", act: selectTwo },
  { name: "qa-na-trashed-viewer", fixture: "nonadmin", route: "library/image/img-0020" },
  { name: "qa-na-viewer", fixture: "nonadmin", route: "library/image/img-0001" },
  { name: "qa-na-picker", fixture: "nonadmin", route: "library", act: picker },
  { name: "qa-na-album", fixture: "nonadmin", route: "library/album/album-urlaub" },
  { name: "qa-na-empty", fixture: "nonadmin", route: "library/source/upload", act: inView("search", (view) => (view.onSearch("Qwertz"), true)) },
];

export default states;
