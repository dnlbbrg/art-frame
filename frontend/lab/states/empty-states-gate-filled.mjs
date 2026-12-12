// Filled reference states for the layout gate (`LAB_BUNDLE=<dir> node lab/empty-gate-run.mjs --state-file empty-states-gate-filled`).
// The default fixture holds real frames, pictures, activity and settings: rules a and b must pass on every one of them,
// a hit here is a false positive of the gate.

export default [
  { name: "wall", fixture: "default", route: "wall" },
  { name: "frames", fixture: "default", route: "frames" },
  { name: "frame-detail", fixture: "default", route: "frames/AA0000000001" },
  { name: "activity", fixture: "default", route: "activity" },
  { name: "library", fixture: "default", route: "library" },
  { name: "schedules", fixture: "default", route: "schedules" },
  { name: "settings", fixture: "default", route: "settings" },
];
