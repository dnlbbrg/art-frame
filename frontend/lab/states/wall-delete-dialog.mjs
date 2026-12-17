// The delete dialog of a wall: what goes with it is named (`npm run lab -- --state-file wall-delete-dialog --lang de,en`).
// An act that finds nothing throws, so a state that never opened the dialog is never a green shot.

/** Opens the delete confirm of the shown wall the way its menu does. */
const openDelete = async (page) => {
  await page.waitForTimeout(900);
  const ok = await page.evaluate(async () => {
    const deep = (root, acc = []) => {
      for (const el of root.querySelectorAll("*")) {
        acc.push(el);
        if (el.shadowRoot) deep(el.shadowRoot, acc);
      }
      return acc;
    };
    const view = deep(document.querySelector("artframe-studio-panel").shadowRoot).find((el) => el.localName === "af-view-wall");
    if (!view) return false;
    view.onMore(new CustomEvent("af-select", { detail: { id: "delete" } }));
    await view.updateComplete;
    return true;
  });
  if (!ok) throw new Error("wall-delete-dialog: the wall view was not found");
  await page.waitForTimeout(700);
};

export default [
  { name: "wall-delete-show-de", fixture: "default", route: "wall", lang: "de", act: openDelete },
  { name: "wall-delete-show-and-sleep-de", fixture: "sleepnie", route: "wall", lang: "de", act: openDelete },
  { name: "wall-delete-show-and-sleep-en", fixture: "sleepnie", route: "wall", lang: "en", act: openDelete },
];
