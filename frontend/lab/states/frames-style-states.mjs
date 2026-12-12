// The Rahmen states its fixes touch, run with `npm run lab -- --state-file p1-frames`.
// Battery overview (axis and rows on one inset), the battery figure, the picture title, the next-change row,
// the extra jobs behind af-disclosure (closed and open), the empty state's external action and the
// one-sentence offline summary.
const press = (locator) => locator.first().evaluate((el) => el.click(), null, { timeout: 5000 });
const openJobs = async (page) => {
  await press(page.locator("af-frame-detail af-disclosure.more-jobs >> button"));
  await page.waitForTimeout(400);
};

export default [
  { name: "battery-overview", fixture: "battery", route: "frames" },
  { name: "battery-overview-en", fixture: "battery", route: "frames", lang: "en" },
  { name: "detail-battery", fixture: "battery", route: "frames/AA0000000001" },
  { name: "detail-default", fixture: "default", route: "frames/AA0000000001" },
  { name: "detail-jobs", fixture: "phases", route: "frames/AA0000000004" },
  { name: "detail-jobs-open", fixture: "phases", route: "frames/AA0000000004", act: openJobs },
  { name: "list-empty", fixture: "empty", route: "frames", gate: { dead: true } },
  { name: "list-offline", fixture: "default", route: "frames" },
  { name: "list-offline-en", fixture: "default", route: "frames", lang: "en" },
];
