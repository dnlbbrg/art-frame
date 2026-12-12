// Lab states of the battery forecast on the Rahmen page and in the frame detail, run with
// `npm run lab -- --state-file frames-battery`. The fixture "battery" has the four states of the battery forecast:
// a range, a frame under a week, a lower bound and a fresh charge. Every state ends with the battery gate on the
// live page: a failed rule is logged as a console error ("lab check: ..."), which fails the run.
import gate from "../gates/battery.mjs";

const check = async (page) => {
  await page.waitForTimeout(900);
  for (const f of await gate.run(page, {})) await page.evaluate((m) => console.error(`lab check: ${m}`), f);
};
const frame = (id) => ({ fixture: "battery", route: `frames/${id}`, act: check });

export default [
  { name: "overview", fixture: "battery", route: "frames", act: check },
  { name: "overview-en", fixture: "battery", route: "frames", lang: "en", act: check },
  { name: "detail-range", ...frame("AA0000000001") },
  { name: "detail-soon", ...frame("AA0000000002") },
  { name: "detail-bound", ...frame("AA0000000003") },
  { name: "detail-fresh", ...frame("AA0000000004") },
];
