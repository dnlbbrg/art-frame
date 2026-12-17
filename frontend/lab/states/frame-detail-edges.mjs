// Lab states of the frame detail's info column edges: the section hairlines, the statement of a frame that never reported
// and the stacked notices. Run with
// `npm run lab -- --state-file frame-detail-edges --viewports 390x844,1280x800 --theme light` (and dark).
// Every state ends with the frame-detail-edges gate on the live page: a failed rule is logged as a console error
// ("lab check: ..."), which fails the run. The gate measures the two column page only, so the 390 px shots are for the eye.
import gate from "../gates/frame-detail-edges.mjs";

const check = async (page) => {
  await page.waitForTimeout(900);
  for (const f of await gate.run(page, {})) await page.evaluate((m) => console.error(`lab check: ${m}`), f);
};
const frame = (id, fixture = "default") => ({ fixture, route: `frames/${id}`, act: check });

export default [
  { name: "never-reported", ...frame("AA0000000002", "detailNeverReported") },
  { name: "offline-notices", ...frame("AA0000000003", "detailOffline") },
  { name: "temporary-and-paused", ...frame("AA0000000003") },
  { name: "lagging", ...frame("AA0000000002") },
  { name: "battery", ...frame("AA0000000002", "battery") },
];
