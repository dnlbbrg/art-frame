// Lab states of the info column rhythm: the frame detail in every state, then the other
// views that use the same section pattern. `npm run lab -- --state-file detail-rhythm --viewports 390x844,1440x900`.
// The rhythm gate (lab/gates/rhythm.mjs) runs on every shot.
const open = (selector) => async (page) => {
  const hit = page.locator(selector).first();
  await hit.waitFor({ state: "visible", timeout: 4000 });
  await hit.click();
};

export default [
  // online, with a schedule and a full history (13.3 in, size assumed)
  { name: "detail-online-schedule", fixture: "default", route: "frames/AA0000000001" },
  // online, no schedule, a report that may lag (the notice with its cost line, as seen in a real report)
  { name: "detail-no-schedule", fixture: "default", route: "frames/AA0000000002" },
  { name: "detail-offline", fixture: "detailOffline", route: "frames/AA0000000003" },
  { name: "detail-offline-low", fixture: "default", route: "frames/AA0000000004" },
  { name: "detail-empty-history", fixture: "detailEmptyHistory", route: "frames/AA0000000002" },
  { name: "detail-never-reported", fixture: "detailNeverReported", route: "frames/AA0000000002" },
  { name: "detail-battery", fixture: "battery", route: "frames/AA0000000001" },
  { name: "detail-nonadmin", fixture: "nonadmin", route: "frames/AA0000000001" },
  // each size: 31.5 in Gen 1, 13.3 in with another frame, 7.1 in Gen 2
  { name: "detail-size-31", fixture: "mixed", route: "frames/AA0000000001" },
  { name: "detail-size-13-other", fixture: "mixed", route: "frames/AA0000000002" },
  { name: "detail-size-7", fixture: "mixed", route: "frames/AA0000000003" },
  { name: "detail-data-open", fixture: "default", route: "frames/AA0000000001", act: open("af-frame-detail af-disclosure.data-disclosure button") },
  // the other views with sections and headings
  { name: "activity", fixture: "default", route: "activity" },
  { name: "settings", fixture: "default", route: "settings" },
  { name: "schedules", fixture: "default", route: "schedules" },
  { name: "frames-battery", fixture: "battery", route: "frames" },
  { name: "onboarding", fixture: "default", route: "onboarding" },
  { name: "viewer", fixture: "default", route: "library/image/img-0001" },
];
