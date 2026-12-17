// Coverage of the wall: every view state of places, the stage, its menus and dialogs.
// Run with `LAB_BUNDLE=<scratch bundle> npm run lab -- --state-file wall-coverage --lang de,en`.
// Every act throws when its control is missing, so a state that never opened is never green.

/** Runs `fn(root, deep, all)` in the page against the panel's shadow root; throws when it answers false. */
const inPage =
  (name, fn, wait = 700) =>
  async (page) => {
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
        const all = (root, test, out = []) => {
          for (const el of root.querySelectorAll("*")) {
            if (test(el)) out.push(el);
            if (el.shadowRoot) all(el.shadowRoot, test, out);
          }
          return out;
        };
        return new Function("root", "deep", "all", `return (${source})(root, deep, all)`)(document.querySelector("artframe-studio-panel").shadowRoot, deep, all);
      },
      [fn.toString()],
    );
    if (!ok) throw new Error(`wall-coverage ${name}: the control was not found`);
    await page.waitForTimeout(wait);
  };

/** The centre of the nth frame on the live stage, in page pixels. */
const frameBox = async (page, nth) =>
  page.evaluate((n) => {
    const find = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.localName === "af-wall-stage" && !el.classList.contains("ghost")) return el;
        const hit = el.shadowRoot && find(el.shadowRoot);
        if (hit) return hit;
      }
      return null;
    };
    const stage = find(document.querySelector("artframe-studio-panel").shadowRoot);
    const hit = stage?.shadowRoot.querySelectorAll(".slot .hit")[n];
    if (!hit) return null;
    const r = hit.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, nth);

const rightClickFrame = (nth) => async (page) => {
  await page.waitForTimeout(900);
  const box = await frameBox(page, nth);
  if (!box) throw new Error(`wall-coverage frame ${nth} not found`);
  await page.mouse.click(box.x, box.y, { button: "right" });
  await page.waitForTimeout(600);
};

const clickFrame = (nth) => async (page) => {
  const box = await frameBox(page, nth);
  if (!box) throw new Error(`wall-coverage frame ${nth} not found`);
  await page.mouse.click(box.x, box.y);
  await page.waitForTimeout(700);
};

/** Edit mode: the bar's edit button on wide, the shell toolbar's on narrow. */
const edit = inPage("edit", (root, deep) => {
  const button = deep(root, (el) => el.localName === "af-icon-button" && el.getAttribute("icon") === "edit");
  button?.click();
  return !!button;
});

/** The place menu (wide) or sheet (narrow), then one of its items by id. */
const inPageSource = (name, source, wait) => inPage(name, { toString: () => source }, wait);

const placeAction = (id) =>
  inPageSource(
    `place ${id}`,
    `(root, deep) => {
      const view = deep(root, (el) => el.localName === "af-view-wall");
      if (!view) return false;
      view.onMore(new CustomEvent("af-select", { detail: { id: "${id}" } }));
      return true;
    }`,
  );

const openNewPlace = inPage("new place", (root, deep) => {
  const button = deep(root, (el) => el.classList?.contains("add-place"));
  const target = button?.localName === "af-button" ? button : button?.querySelector("af-icon-button");
  target?.click();
  return !!target;
});

const typeTakenName = inPage("taken name", (root, deep) => {
  const view = deep(root, (el) => el.localName === "af-view-wall");
  const place = view?.places?.[0];
  if (!place) return false;
  view.nameDraft = place.name;
  return true;
});

const openMenu = (icon) =>
  inPageSource(
    `menu ${icon}`,
    `(root, deep) => {
      const trigger = deep(root, (el) => el.getAttribute?.("slot") === "trigger" && el.getAttribute("icon") === "${icon}" && el.closest?.("af-menu") && !el.closest(".slot"));
      trigger?.click();
      return !!trigger;
    }`,
  );

/** Narrow: the place actions open as a bottom sheet from the shell toolbar's "more". */
const openMoreSheet = inPage("more sheet", (root, deep) => {
  const view = deep(root, (el) => el.localName === "af-view-wall");
  if (!view) return false;
  view.moreOpen = true;
  return true;
});

const openAddFrame = inPage("add frame", (root, deep) => {
  const trigger = deep(root, (el) => el.classList?.contains("add-trigger"));
  trigger?.click();
  return !!trigger;
});

const openScale = inPage("scale", (root, deep) => {
  const button = deep(root, (el) => el.localName === "af-button" && el.closest?.(".scale"));
  button?.click();
  return !!button;
});

const pickContextItem = (id) =>
  inPageSource(
    `context ${id}`,
    `(root, deep) => {
      const stage = deep(root, (el) => el.localName === "af-wall-stage" && !el.classList.contains("ghost"));
      const menu = stage?.shadowRoot.querySelector("af-menu.context");
      if (!menu) return false;
      menu.dispatchEvent(new CustomEvent("af-select", { detail: { id: "${id}" } }));
      return true;
    }`,
  );

/** The narrow long press opens the frame sheet; on wide a right click opens the context menu. */
const removeViaMenu = async (page, vp) => {
  await rightClickFrame(1)(page);
  if (vp.width < 600) {
    await inPage("frame sheet remove", (root, deep) => {
      const view = deep(root, (el) => el.localName === "af-view-wall");
      const id = view?.frameMenuFor;
      if (!id) return false;
      view.frameMenuFor = "";
      view.onAction(new CustomEvent("wall-action", { detail: { action: "remove", id } }));
      return true;
    })(page);
  } else await pickContextItem("remove")(page);
};

/** Saving the wall fails: the next placements request rejects. */
const failSave = inPage("fail save", (root, deep) => {
  const host = deep(root, (el) => el.store?.transport) ?? document.querySelector("artframe-studio-panel");
  const transport = host?.store?.transport;
  if (!transport) return false;
  const call = transport.call.bind(transport);
  transport.call = (type, payload) => (type === "artframe_studio/place/placements" ? Promise.reject(new Error("Zeitüberschreitung")) : call(type, payload));
  return true;
});

/** A nudge with the keyboard on the selected frame (edit mode): one change, saved. */
const nudge = async (page) => {
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(1400);
};

const present = inPage("present", (root, deep) => {
  const view = deep(root, (el) => el.localName === "af-view-wall");
  if (!view) return false;
  void view.present();
  return true;
});

/** Taps the first Home Assistant room in the new wall dialog: it becomes the name and shows pressed. */
const chooseRoom = inPage("choose room", (root, deep) => {
  const button = deep(root, (el) => el.localName === "af-button" && el.closest?.(".areas"));
  button?.click();
  return !!button;
});

/** "Ohne Foto": the shown wall gets the plain wall. */
const choosePlain = inPage("plain wall", (root, deep) => {
  const view = deep(root, (el) => el.localName === "af-view-wall");
  if (!view) return false;
  void view.chooseBackground("plain");
  return true;
});

/** A new empty wall "Flur" on the plain wall, shown: it is 3 m wide from the start. */
const newPlainWall = inPage("new plain wall", (root, deep) => {
  const view = deep(root, (el) => el.localName === "af-view-wall");
  if (!view) return false;
  void view.store.value.actions.createPlace("Flur", "plain").then((place) => view.goToPlace(place.id));
  return true;
});

/** Edit mode: puts the first frame of the house on the shown wall, as the add menu does. */
const addFirstFrame = inPage("add frame", (root, deep) => {
  const view = deep(root, (el) => el.localName === "af-view-wall");
  const id = view?.store.value.state.frames[0]?.info.device_id;
  if (!id) return false;
  view.addFrame(id);
  return true;
});

const seq =
  (...steps) =>
  async (page, vp) => {
    for (const step of steps) await step(page, vp);
  };

export default [
  // view mode
  { name: "coverage-wall-view", fixture: "default", route: "wall" },
  { name: "coverage-wall-rooms", fixture: "wallfeatures", route: "wall" },
  { name: "coverage-wall-nonadmin", fixture: "nonadmin", route: "wall" },
  { name: "coverage-wall-selected", fixture: "default", route: "wall", act: seq(async (p) => p.waitForTimeout(900), clickFrame(1)) },
  { name: "coverage-wall-context", fixture: "default", route: "wall", act: rightClickFrame(1) },
  { name: "coverage-wall-context-nonadmin", fixture: "nonadmin", route: "wall", act: rightClickFrame(1) },
  { name: "coverage-wall-removed-toast", fixture: "default", route: "wall", act: removeViaMenu },
  { name: "coverage-wall-more", fixture: "default", route: "wall", act: async (page, vp) => (vp.width < 600 ? openMoreSheet(page) : openMenu("more")(page)) },
  { name: "coverage-wall-present", fixture: "default", route: "wall", act: present },
  // edit mode
  { name: "coverage-wall-edit", fixture: "default", route: "wall", act: edit },
  { name: "coverage-wall-edit-selected", fixture: "default", route: "wall", act: seq(edit, clickFrame(1)) },
  { name: "coverage-wall-edit-add", fixture: "default", route: "wall", act: seq(edit, openAddFrame) },
  { name: "coverage-wall-edit-scale", fixture: "default", route: "wall", act: seq(edit, openScale) },
  { name: "coverage-wall-edit-saved", fixture: "default", route: "wall", act: seq(edit, clickFrame(1), nudge) },
  { name: "coverage-wall-edit-save-error", fixture: "default", route: "wall", act: seq(edit, failSave, clickFrame(1), nudge) },
  { name: "coverage-wall-edit-truescale", fixture: "wallscale", route: "wall", act: edit },
  // places
  // wallfeatures: walls named after the rooms that own them (housetidy names its walls against its rooms, so the
  // room Schlafzimmer owns the walls "Wohnzimmer" and "Küche" and the walls row reads like a stale second strip)
  { name: "coverage-wall-new-place", fixture: "wallfeatures", route: "wall", act: openNewPlace },
  { name: "coverage-wall-new-place-room", fixture: "wallfeatures", route: "wall", act: seq(openNewPlace, chooseRoom) },
  { name: "coverage-wall-new-place-taken", fixture: "default", route: "wall", act: seq(openNewPlace, typeTakenName) },
  { name: "coverage-wall-rename", fixture: "default", route: "wall", act: placeAction("rename") },
  { name: "coverage-wall-reorder", fixture: "default", route: "wall", act: placeAction("order") },
  { name: "coverage-wall-delete", fixture: "default", route: "wall", act: placeAction("delete") },
  { name: "coverage-wall-background", fixture: "default", route: "wall", act: placeAction("background") },
  { name: "coverage-wall-plain", fixture: "default", route: "wall", act: choosePlain },
  { name: "coverage-wall-plain-edit", fixture: "default", route: "wall", act: seq(choosePlain, edit) },
  { name: "coverage-wall-plain-new-edit", fixture: "default", route: "wall", act: seq(newPlainWall, edit) },
  { name: "coverage-wall-plain-new-add", fixture: "default", route: "wall", act: seq(newPlainWall, edit, addFirstFrame) },
  // empty and error states (the empty-states-wall file holds the rest)
  { name: "coverage-wall-first", fixture: "wallNone", route: "wall" },
  { name: "coverage-wall-bare", fixture: "wallBare", route: "wall" },
  { name: "coverage-wall-bare-nonadmin", fixture: "wallNoneNonAdmin", route: "wall" },
  { name: "coverage-wall-no-frames", fixture: "empty", route: "wall" },
  { name: "coverage-wall-photo-missing", fixture: "wallPhotoMissing", route: "wall", expectFailed: ["/verschwunden.jpg"] },
];
