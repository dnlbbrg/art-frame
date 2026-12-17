// Lab states of the Rahmen list and detail over every pair of generation, size, frame colour
// and mounting (fixture framescoverage, twelve frames), the edge states (framescoveragestates) and a non-admin (framescoveragenonadmin).
// Run with `npm run lab -- --state-file frames-coverage`. A missing control throws (an act error fails the run).
// device ids of the twelve framescoverage frames, in COVERAGE_COMBOS order
const COVERAGE_DETAILS = Array.from({ length: 12 }, (_, i) => `QA${String(i + 1).padStart(10, "0")}`);

const mouse = async (page, locator) => {
  const box = await locator.first().boundingBox({ timeout: 5000 });
  if (!box) throw new Error(`${locator} has no box`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
const settings = async (page) => {
  await mouse(page, page.locator("af-frame-detail af-menu af-icon-button"));
  await page.waitForTimeout(400);
  await mouse(page, page.locator("af-frame-detail af-menu .item").filter({ hasText: /Rahmeneinstellungen|Frame settings/ }));
  await page.waitForTimeout(600);
};

export default [
  { name: "list", fixture: "framescoverage", route: "frames" },
  { name: "list-en", fixture: "framescoverage", route: "frames", lang: "en" },
  { name: "list-nonadmin", fixture: "framescoveragenonadmin", route: "frames" },
  { name: "list-states", fixture: "framescoveragestates", route: "frames" },
  { name: "list-states-en", fixture: "framescoveragestates", route: "frames", lang: "en" },
  ...COVERAGE_DETAILS.map((id, i) => ({ name: `detail-${String(i + 1).padStart(2, "0")}`, fixture: "framescoverage", route: `frames/${id}` })),
  { name: "detail-nonadmin", fixture: "framescoveragenonadmin", route: `frames/${COVERAGE_DETAILS[3]}` },
  { name: "detail-nonadmin-en", fixture: "framescoveragenonadmin", route: `frames/${COVERAGE_DETAILS[2]}`, lang: "en" },
  { name: "detail-offline", fixture: "framescoveragestates", route: "frames/AA0000000001" },
  { name: "detail-lowbattery", fixture: "framescoveragestates", route: "frames/AA0000000002" },
  { name: "detail-lag", fixture: "framescoveragestates", route: "frames/AA0000000003" },
  { name: "detail-unknown", fixture: "framescoveragestates", route: "frames/AA0000000004" },
  // a temporary show with its Jetzt zurück action (af-notice)
  { name: "detail-temporary", fixture: "default", route: "frames/AA0000000003" },
  // landscape upside down (90): the switch "Steht auf dem Kopf" is on
  { name: "settings-flipped", fixture: "framescoverage", route: `frames/${COVERAGE_DETAILS[3]}`, act: settings },
  { name: "settings-flipped-en", fixture: "framescoverage", route: `frames/${COVERAGE_DETAILS[3]}`, lang: "en", act: settings },
];
