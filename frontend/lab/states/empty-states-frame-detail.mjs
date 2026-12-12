// Lab states of the frame detail empty and error states.
// `npm run lab -- --state-file es8-frame-detail`. The battery list uses the existing battery fixtures.
export default [
  { name: "default", fixture: "default", route: "frames/AA0000000001" },
  { name: "offline", fixture: "detailOffline", route: "frames/AA0000000003" },
  { name: "never-reported", fixture: "detailNeverReported", route: "frames/AA0000000002" },
  { name: "gen1-lagging", fixture: "default", route: "frames/AA0000000002" },
  { name: "slideshow", fixture: "detailSlideshow", route: "frames/AA0000000003" },
  { name: "unknown-id", fixture: "default", route: "frames/AA9999999999", gate: { dead: true } },
  { name: "empty-history", fixture: "detailEmptyHistory", route: "frames/AA0000000002" },
  { name: "first-job", fixture: "detailFirstJob", route: "frames/AA0000000002" },
  { name: "battery-range", fixture: "battery", route: "frames/AA0000000001" },
  { name: "battery-bounds", fixture: "battery", route: "frames/AA0000000003" },
];
