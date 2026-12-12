// Lab states of the Rahmen page as the house overview, run with `npm run lab -- --state-file frames-rooms`.
// The three situations of the rooms view: tidy (floors and rooms), none (flat list and the admin note), mixed.
// a missing control throws (an act error), so a state that never opened is never a green shot
const press = (locator) => locator.first().evaluate((el) => el.click(), null, { timeout: 5000 });
const mouse = async (page, locator) => {
  const box = await locator.first().boundingBox({ timeout: 5000 });
  if (!box) throw new Error(`${locator} has no box`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
const settings = async (page) => {
  await mouse(page, page.locator("af-frame-detail af-menu af-icon-button"));
  await page.waitForTimeout(400);
  await mouse(page, page.locator("af-frame-detail af-menu .item").filter({ hasText: /Rahmeneinstellungen|Frame settings/ }));
};
const detail = (extra = {}) => ({ fixture: "housetidy", route: "frames/AA0000000003", ...extra });

export default [
  { name: "house-tidy", fixture: "housetidy", route: "frames" },
  { name: "house-tidy-en", fixture: "housetidy", route: "frames", lang: "en" },
  { name: "house-none", fixture: "housenone", route: "frames" },
  { name: "house-mixed", fixture: "housemixed", route: "frames" },
  { name: "detail", ...detail() },
  { name: "picker-send", ...detail({ act: (page) => press(page.locator("af-frame-detail af-button[variant=primary]")) }) },
  { name: "settings-rooms", ...detail({ act: settings }) },
];
