// The "Neues Album" dialog: the rail before, the dialog empty, with a taken name, with three selected
// pictures, and the new empty album after creating. On a phone the scope menu opens the dialog.
// Run with `npm run lab -- --state-file album-new`.
const inPanel = (page, fn, arg) =>
  page.evaluate(
    ([source, a]) => {
      const walk = (root, sel) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.matches(sel)) return el;
          const hit = el.shadowRoot && walk(el.shadowRoot, sel);
          if (hit) return hit;
        }
        return null;
      };
      const find = (sel) => {
        const el = walk(document.querySelector("artframe-studio-panel").shadowRoot, sel);
        if (!el) throw new Error(`${sel} not found`);
        return el;
      };
      return new Function("find", "a", source)(find, a);
    },
    [fn, arg],
  );

const select = (n) => (page) =>
  inPanel(page, `const v = find("af-view-library"); Object.assign(v, { selecting: true, selected: new Set(v.images().slice(0, a).map((i) => i.id)) });`, n);

const open = async (page) => {
  await inPanel(
    page,
    `const v = find("af-view-library");
     const rail = v.shadowRoot.querySelector("lib-rail");
     if (rail) rail.shadowRoot.querySelector("af-list-item.add").dispatchEvent(new CustomEvent("af-activate", { bubbles: true, composed: true }));
     else v.shadowRoot.querySelector("af-menu.scope").dispatchEvent(new CustomEvent("af-select", { detail: { id: "new-album" } }));`,
  );
  await page.waitForTimeout(700);
};

const type = (text) => async (page) => {
  await inPanel(page, `const f = find("af-dialog[open] af-field"); f.dispatchEvent(new CustomEvent("af-input", { detail: a })); f.value = a;`, text);
  await page.waitForTimeout(300);
};

const chain =
  (...steps) =>
  async (page, vp) => {
    for (const step of steps) await step(page, vp);
  };

const create = async (page) => {
  await inPanel(page, `find('af-dialog[open] [data-action="create-album"]').click();`);
  await page.waitForTimeout(900);
};

export default [
  { name: "album-rail-before", fixture: "default", route: "library" },
  { name: "album-dialog-empty", fixture: "default", route: "library", act: open },
  { name: "album-dialog-duplicate", fixture: "default", route: "library", act: chain(open, type("Familie")) },
  { name: "album-dialog-selected", fixture: "default", route: "library", act: chain(select(3), open, type("Sommer am See")) },
  { name: "album-created-empty", fixture: "default", route: "library", act: chain(open, type("Sommer am See"), create) },
  { name: "album-picker-entry", fixture: "default", route: "library", act: (page) => inPanel(page, `Object.assign(find("af-view-library"), { pickAlbum: ["img-0001"] });`) },
  { name: "album-dialog-en", fixture: "default", route: "library", lang: "en", act: chain(select(3), open, type("Summer at the lake")) },
];
