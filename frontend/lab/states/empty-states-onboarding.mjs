// the empty states of the first run (O2, O2b, O3, O4, O6, O7), German and English, all through the layout gate.
// O1 and E10 are filled pages with inputs and frames: lab/states/empty-states-onboarding-filled.mjs.
// Progress lives in localStorage, which every page of one browser context shares, so each state writes the
// progress it needs and reloads before the shot.
const KEY = "artframe_studio.onboarding";
const CHAPTERS = ["frames", "walls", "image", "automation"];

export const at = (step, then) => async (page, vp) => {
  const done = CHAPTERS.slice(0, Math.max(0, CHAPTERS.indexOf(step)));
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, JSON.stringify({ step, done, later: false, finished: false })]);
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  if (then) await then(page, vp);
};

export const press = (locator) => locator.first().evaluate((el) => el.click(), null, { timeout: 5000 });

/** Search again on the account without a frame; the second state shows what a search that finds none says. */
const searchAgain = async (page) => {
  await press(page.locator("af-view-onboarding af-empty af-button[variant=primary]"));
  await page.waitForTimeout(2500);
};

const statesIn = (lang) => {
  const page = (name, fixture, step, extra = {}) => ({ name: `${name}-${lang}`, fixture, route: "onboarding", lang, act: at(step, extra.then), ...(extra.gate ? { gate: extra.gate } : {}) });
  return [
    page("o2-no-frame", "rescanNone", "frames", { gate: { dead: true } }),
    page("o2b-still-no-frame", "rescanNone", "frames", { then: searchAgain, gate: { dead: true } }),
    page("o3-no-wall", "obNoWalls", "walls", { gate: { dead: true } }),
    page("o4-library-empty", "nopictures", "image", { gate: { dead: true } }),
    page("o6-no-album", "obNoAlbums", "automation", { gate: { dead: true } }),
    page("o7-no-admin", "nonadmin", "frames", { gate: { dead: true } }),
  ];
};

export default [...statesIn("de"), ...statesIn("en")];
