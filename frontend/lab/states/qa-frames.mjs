// Lab states of the Rahmen list and detail over every pair of generation, size, frame colour
// and mounting (fixture qaframes, twelve frames), the edge states (qaframesstates) and a non-admin (qaframesnonadmin).
// Run with `npm run lab -- --state-file qa-frames`. A missing control throws (an act error fails the run).
// device ids of the twelve qaframes frames, in QA_COMBOS order
const QA_DETAILS = Array.from({ length: 12 }, (_, i) => `QA${String(i + 1).padStart(10, "0")}`);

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
  { name: "list", fixture: "qaframes", route: "frames" },
  { name: "list-en", fixture: "qaframes", route: "frames", lang: "en" },
  { name: "list-nonadmin", fixture: "qaframesnonadmin", route: "frames" },
  { name: "list-states", fixture: "qaframesstates", route: "frames" },
  { name: "list-states-en", fixture: "qaframesstates", route: "frames", lang: "en" },
  ...QA_DETAILS.map((id, i) => ({ name: `detail-${String(i + 1).padStart(2, "0")}`, fixture: "qaframes", route: `frames/${id}` })),
  { name: "detail-nonadmin", fixture: "qaframesnonadmin", route: `frames/${QA_DETAILS[3]}` },
  { name: "detail-nonadmin-en", fixture: "qaframesnonadmin", route: `frames/${QA_DETAILS[2]}`, lang: "en" },
  { name: "detail-offline", fixture: "qaframesstates", route: "frames/AA0000000001" },
  { name: "detail-lowbattery", fixture: "qaframesstates", route: "frames/AA0000000002" },
  { name: "detail-lag", fixture: "qaframesstates", route: "frames/AA0000000003" },
  { name: "detail-unknown", fixture: "qaframesstates", route: "frames/AA0000000004" },
  // a temporary show with its Jetzt zurück action (af-notice)
  { name: "detail-temporary", fixture: "default", route: "frames/AA0000000003" },
  // landscape upside down (90): the switch "Steht auf dem Kopf" is on
  { name: "settings-flipped", fixture: "qaframes", route: `frames/${QA_DETAILS[3]}`, act: settings },
  { name: "settings-flipped-en", fixture: "qaframes", route: `frames/${QA_DETAILS[3]}`, lang: "en", act: settings },
];
