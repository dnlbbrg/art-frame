// Lab states of boxes that must stay clear of each other: the frame detail's control bar with its settings docked, the
// wall's phone edit bar with a failed save and the toast that rises over it, the wall's frame row heading beside its
// button and the bottom navigation labels. `lab/clearance.mjs` asserts their boxes (`widths` per state);
// `npm run lab -- --state-file clearance` shoots them. Every act throws when its control is missing, so a state that
// never opened is never green.

/** The wall view, or null: runs in the page. */
const WALL = `(() => {
  const deep = (root) => {
    for (const el of root.querySelectorAll("*")) {
      if (el.localName === "af-view-wall") return el;
      const inner = el.shadowRoot && deep(el.shadowRoot);
      if (inner) return inner;
    }
    return null;
  };
  return deep(document.querySelector("artframe-studio-panel").shadowRoot);
})()`;

const onWall = async (page, body) => {
  const ok = await page.evaluate(`(() => { const view = ${WALL}; if (!view) return false; ${body}; return true; })()`);
  if (!ok) throw new Error("clearance: the wall view was not found");
};

/** Edit mode through the toolbar button, then a save that the transport rejects. */
const failedSave = async (page) => {
  await page.waitForTimeout(900);
  await onWall(
    page,
    `
    const edit = [...(function all(r, out = []) { for (const el of r.querySelectorAll("*")) { out.push(el); if (el.shadowRoot) all(el.shadowRoot, out); } return out; })(document)]
      .find((el) => el.localName === "af-icon-button" && el.getAttribute("icon") === "edit");
    if (!edit) throw new Error("no edit button");
    edit.click();
  `,
  );
  await page.waitForTimeout(700);
  await onWall(
    page,
    `
    const transport = view.store.value.transport;
    const call = transport.call.bind(transport);
    transport.call = (type, payload) => (type === "artframe_studio/place/placements" ? Promise.reject(new Error("Zeitüberschreitung")) : call(type, payload));
    view.scheduleSave();
  `,
  );
  await page.waitForTimeout(1500);
};

/** The toast the wall raises when a place switch is refused because the edits did not save. */
const failedSaveToast = async (page) => {
  await failedSave(page);
  await onWall(page, "view.reportSaveFailure()");
  await page.waitForTimeout(700);
};

/** The ⋯ menu, then "Rahmeneinstellungen": the settings dock beside the page and the detail narrows to one column. */
const settingsDocked = async (page) => {
  const click = async (locator) => {
    const box = await locator.first().boundingBox({ timeout: 5000 });
    if (!box) throw new Error(`${locator} has no box`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  await click(page.locator("af-frame-detail af-menu af-icon-button"));
  await page.waitForTimeout(400);
  await click(page.locator("af-frame-detail af-menu .item").filter({ hasText: /Rahmeneinstellungen|Frame settings/ }));
  await page.waitForTimeout(900);
  await page.mouse.move(2, 2);
  await page.waitForTimeout(300);
};

/** Edit mode through the toolbar button. */
const plainEdit = async (page) => {
  await onWall(
    page,
    `
    const edit = [...(function all(r, out = []) { for (const el of r.querySelectorAll("*")) { out.push(el); if (el.shadowRoot) all(el.shadowRoot, out); } return out; })(document)]
      .find((el) => el.localName === "af-icon-button" && el.getAttribute("icon") === "edit");
    if (!edit) throw new Error("no edit button");
    edit.click();
  `,
  );
  await page.waitForTimeout(900);
};

/** A wall on the plain background has no known width, so edit mode shows the width field beside the tabs and the tools. */
const plainWallEdit = async (page) => {
  await page.waitForTimeout(900);
  await onWall(page, `void view.chooseBackground("plain")`);
  await page.waitForTimeout(900);
  await plainEdit(page);
};

/** A new empty wall on the plain background gets a frame: five tabs, the width field, the add button and a save in the bar. */
const newPlainWallWithFrame = async (page) => {
  await page.waitForTimeout(900);
  await onWall(page, `void view.store.value.actions.createPlace("Flur", "plain").then((place) => view.goToPlace(place.id))`);
  await page.waitForTimeout(900);
  await plainEdit(page);
  await onWall(page, `view.addFrame(view.store.value.state.frames[0].info.device_id)`);
  await page.waitForTimeout(1500);
};

const none = async () => {};
const PHONES = [320, 360, 390];

export default [
  { name: "frame-detail-settings-docked", fixture: "default", route: "frames/AA0000000003", lang: "de", widths: [1280], act: settingsDocked },
  { name: "frame-detail-settings-docked-en", fixture: "default", route: "frames/AA0000000003", lang: "en", widths: [1280], act: settingsDocked },
  { name: "wall-edit-saved", fixture: "default", route: "wall", lang: "de", widths: PHONES, act: plainEdit },
  { name: "wall-edit-save-failed", fixture: "default", route: "wall", lang: "de", widths: PHONES, act: failedSave },
  { name: "wall-edit-save-failed-toast", fixture: "default", route: "wall", lang: "de", widths: PHONES, act: failedSaveToast },
  { name: "wall-edit-save-failed-toast-en", fixture: "default", route: "wall", lang: "en", widths: PHONES, act: failedSaveToast },
  { name: "wall-edit-width", fixture: "default", route: "wall", lang: "de", widths: [768, 1024, 1280], act: plainWallEdit },
  { name: "wall-edit-width-en", fixture: "default", route: "wall", lang: "en", widths: [768, 1024, 1280], act: plainWallEdit },
  { name: "wall-edit-width-many", fixture: "default", route: "wall", lang: "de", widths: [1280], act: newPlainWallWithFrame },
  { name: "frame-battery-chart", fixture: "battery", route: "frames/AA0000000001", lang: "de", widths: [320, 390, 1280], act: none },
  { name: "frame-battery-chart-en", fixture: "battery", route: "frames/AA0000000001", lang: "en", widths: [320, 390, 1280], act: none },
  { name: "wall-frame-row", fixture: "default", route: "wall", lang: "de", widths: PHONES, act: none },
  { name: "wall-frame-row-en", fixture: "default", route: "wall", lang: "en", widths: PHONES, act: none },
];
