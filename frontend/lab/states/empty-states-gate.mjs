// Three trunk states that prove the empty-state layout gate on real pages (lab/empty-gate-run.mjs).
export default [
  { name: "gate-frames-empty", fixture: "empty", route: "frames", gate: { dead: true } },
  { name: "gate-library-nopictures", fixture: "nopictures", route: "library", gate: { dead: true } },
  { name: "gate-activity-empty", fixture: "empty", route: "activity", gate: { dead: true } },
];
