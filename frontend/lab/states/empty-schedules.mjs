// Lab states for the schedules page with nothing yet, and the narrow empty state elsewhere.
// `npm run lab -- --state-file z3-empty-schedules`.
export default [
  { name: "schedules-none", fixture: "schedNone", route: "schedules" },
  { name: "activity-none", fixture: "activityNone", route: "activity" },
  { name: "frames-none", fixture: "empty", route: "frames" },
  { name: "settings", fixture: "default", route: "settings" },
];
