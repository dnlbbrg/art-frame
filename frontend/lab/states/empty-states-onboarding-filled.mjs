// the filled first run pages that changed (O1 frames found, E10 own wall photo unreadable), German and
// English. They hold text fields and frame cards, so they are shot but not run through the empty state layout gate.
import { at } from "./empty-states-onboarding.mjs";

/** Pick an own wall photo the server cannot read (the mock answers `unreadable` for a file that is no image). */
const unreadablePhoto = async (page) => {
  await page.locator("af-view-onboarding input.bg-file").setInputFiles({ name: "flur.jpg", mimeType: "application/octet-stream", buffer: Buffer.from("x") });
  await page.waitForTimeout(1500);
};

const statesIn = (lang) => {
  const page = (name, fixture, step, then) => ({ name: `${name}-${lang}`, fixture, route: "onboarding", lang, act: at(step, then) });
  return [
    page("o1-frames-found", "firstrun", "frames"),
    page("o1-frames-found-fresh", "firstrunfresh", "frames"),
    page("e10-photo-unreadable", "firstrun", "walls", unreadablePhoto),
  ];
};

export default [...statesIn("de"), ...statesIn("en")];
