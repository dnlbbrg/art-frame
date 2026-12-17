// Lab states of the setup panel's first run, run with
// `npm run lab -- --state-file setup-coverage --lang de,en` at desktop and phone, light and dark.
// Progress lives in localStorage, so each state writes the progress it needs and reloads before the shot.
const KEY = "artframe_studio.onboarding";
const CHAPTERS = ["frames", "walls", "image", "automation"];

const at = (step, then) => async (page, vp) => {
  const done = step === "done" ? CHAPTERS : CHAPTERS.slice(0, Math.max(0, CHAPTERS.indexOf(step)));
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, JSON.stringify({ step, done, later: false, finished: step === "done" })]);
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  if (then) await then(page, vp);
};

const press = (locator) => locator.first().evaluate((el) => el.click(), null, { timeout: 5000 });

const searchAgain = async (page) => {
  await press(page.locator("af-view-onboarding af-empty af-button[variant=primary]"));
  await page.waitForTimeout(2500);
};

const send = (ms) => async (page) => {
  await page.waitForTimeout(400);
  await press(page.locator("af-view-onboarding af-button[variant=primary]"));
  await page.waitForTimeout(ms);
};

const notAPhoto = async (page) => {
  await page.locator("af-view-onboarding input.bg-file").setInputFiles({ name: "notiz.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await page.waitForTimeout(400);
};

const view = (name, fixture, step, then) => ({ name: `coverage-setup-${name}`, fixture, route: "onboarding", act: at(step, then) });

export default [
  view("frames", "firstrun", "frames"),
  view("frames-fresh", "firstrunfresh", "frames"),
  view("frames-rooms", "housetidy", "frames"),
  view("frames-six", "unknown", "frames"),
  view("frames-none", "rescanNone", "frames"),
  view("frames-still-none", "rescanNone", "frames", searchAgain),
  view("walls", "firstrun", "walls"),
  view("walls-none", "obNoWalls", "walls"),
  view("walls-photo-error", "firstrun", "walls", notAPhoto),
  view("image", "firstrun", "image"),
  view("image-library-empty", "nopictures", "image"),
  view("image-pickup", "firstrun", "image", send(3600)),
  view("image-offline", "lost", "image"),
  view("image-budget-out", "budget100", "image"),
  view("automation", "firstrun", "automation"),
  view("automation-no-album", "obNoAlbums", "automation"),
  view("automation-budget-out", "budget100", "automation"),
  view("done", "firstrun", "done"),
  view("nonadmin", "nonadmin", "frames"),
];
