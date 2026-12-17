// States of the first run for `npm run lab -- --states firstrun`, in German and English.
// Progress lives in localStorage, which every page of one browser context shares, so each state
// writes the progress it needs and reloads before the shot.
import { readFileSync } from "node:fs";

const KEY = "artframe_studio.onboarding";
// any landscape photo stands in for the user's own wall
const OWN_PHOTO = readFileSync(new URL("../../custom_components/artframe_studio/backgrounds/wand-akustik.jpg", import.meta.url));
const CHAPTERS = ["frames", "walls", "image", "automation"];

const at = (step) => async (page) => {
  const done = step === "done" ? CHAPTERS : CHAPTERS.slice(0, Math.max(0, CHAPTERS.indexOf(step)));
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, JSON.stringify({ step, done, later: false, finished: step === "done" })]);
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
};

const press = (locator) => locator.first().evaluate((el) => el.click(), null, { timeout: 5000 });

/** Pick the first library image and send it, then wait `ms` for the mock delivery to move on. */
const sendAndWait = (ms) => async (page, vp) => {
  await at("image")(page, vp);
  await page.waitForTimeout(400);
  await press(page.locator("af-view-onboarding af-button[variant=primary]"));
  await page.waitForTimeout(ms);
};

/** Put a file on the own photo tile of the walls chapter, then wait `ms`. */
const ownPhoto = (file, ms) => async (page, vp) => {
  await at("walls")(page, vp);
  await page.locator("af-view-onboarding input.bg-file").setInputFiles(file);
  await page.waitForTimeout(ms);
};

/** Stop the page clock half way through the mock upload, so the shot shows its progress. */
const ownPhotoMidway = (file) => async (page, vp) => {
  await at("walls")(page, vp);
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 50);
  await page.locator("af-view-onboarding input.bg-file").setInputFiles(file);
  await page.clock.runFor(380);
};

/** Pick shipped walls in the walls chapter by their names in the shot's language, one after the other. */
const pickWalls =
  (...names) =>
  async (page, vp) => {
    await at("walls")(page, vp);
    for (const name of names) {
      await press(page.locator("af-view-onboarding af-wall-backgrounds button[role=radio]", { hasText: name }));
      await page.waitForTimeout(1200);
    }
  };

const WALLS = {
  de: { akustik: "Akustikwand", sideboard: "Sideboard mit Spiegel", regal: "Regal an der Küche", dach: "Dachschräge" },
  en: { akustik: "Slat wall", sideboard: "Sideboard with mirror", regal: "Kitchen shelf", dach: "Attic wall" },
};

/** Every state in one language: each step of the first run, its walls, uploads, deliveries and limits. */
const statesIn = (lang) => {
  const w = WALLS[lang];
  const view = (name, step, extra = {}) => ({ name, fixture: "firstrun", route: "onboarding", lang, act: at(step), ...extra });
  return [
    // a fresh install whose frames still carry the maker's names lands on the wall route and is sent to the first run
    {
      name: "auto-open",
      fixture: "firstrunfresh",
      route: "wall",
      lang,
      act: async (page) => {
        await page.evaluate((key) => localStorage.removeItem(key), KEY);
        await page.reload({ waitUntil: "networkidle" });
        await page.waitForTimeout(1200);
      },
    },
    // frames named in the SwitchBot app on places of their own: the wall stays, the first run does not push in
    {
      name: "auto-open-named",
      fixture: "firstrun",
      route: "wall",
      lang,
      act: async (page) => {
        await page.evaluate((key) => localStorage.removeItem(key), KEY);
        await page.reload({ waitUntil: "networkidle" });
        await page.waitForTimeout(1200);
      },
    },
    view("frames", "frames"),
    view("frames-fresh", "frames", { fixture: "firstrunfresh" }),
    view("frames-rooms", "frames", { fixture: "housetidy" }),
    // Gen 1 frames report through the cloud: the long state line and the battery stay inside the card
    view("frames-gen1-cloud", "frames"),
    view("frames-unknown", "frames", { fixture: "unknown" }),
    view("walls", "walls"),
    // every shipped wall keeps four frames on free wall; picking the Sideboard again runs the same path
    { name: "walls-sideboard", fixture: "firstrun", route: "onboarding", lang, act: pickWalls(w.akustik, w.sideboard) },
    { name: "walls-akustik", fixture: "firstrun", route: "onboarding", lang, act: pickWalls(w.akustik) },
    { name: "walls-regal", fixture: "firstrun", route: "onboarding", lang, act: pickWalls(w.regal) },
    { name: "walls-dachschraege", fixture: "firstrun", route: "onboarding", lang, act: pickWalls(w.dach) },
    view("walls-six", "walls", { fixture: "firstrun6" }),
    { name: "walls-six-akustik", fixture: "firstrun6", route: "onboarding", lang, act: pickWalls(w.akustik) },
    { name: "walls-six-regal", fixture: "firstrun6", route: "onboarding", lang, act: pickWalls(w.regal) },
    { name: "walls-six-dachschraege", fixture: "firstrun6", route: "onboarding", lang, act: pickWalls(w.dach) },
    { name: "walls-own", fixture: "firstrun", route: "onboarding", lang, act: ownPhoto({ name: "Flur.jpg", mimeType: "image/jpeg", buffer: OWN_PHOTO }, 1800) },
    { name: "walls-upload-error", fixture: "firstrun", route: "onboarding", lang, act: ownPhoto({ name: "notiz.txt", mimeType: "text/plain", buffer: Buffer.from("x") }, 300) },
    view("image", "image"),
    { name: "image-pickup", fixture: "firstrun", route: "onboarding", lang, act: sendAndWait(3600) },
    { name: "image-arrived", fixture: "firstrun", route: "onboarding", lang, act: sendAndWait(8600) },
    view("automation", "automation"),
    view("done", "done"),
    view("none", "frames", { fixture: "empty" }),
    view("offline", "image", { fixture: "lost" }),
    view("budget-low", "image", { fixture: "budget85" }),
    view("budget-out", "image", { fixture: "budget100" }),
    view("budget-out-auto", "automation", { fixture: "budget100" }),
    view("nonadmin", "frames", { fixture: "nonadmin" }),
    { name: "settings-entry", fixture: "default", route: "settings", lang },
  ];
};

// LAB_LANGS=de runs one language only (a quick pass); both by default.
const LANGS = (process.env.LAB_LANGS ?? "de,en").split(",");

export default [
  ...LANGS.flatMap(statesIn),
  // last: its paused clock belongs to the whole browser context and would stall every later page
  ...LANGS.map((lang) => ({ name: "walls-uploading", fixture: "firstrun", route: "onboarding", lang, act: ownPhotoMidway({ name: "Flur.jpg", mimeType: "image/jpeg", buffer: OWN_PHOTO }) })),
];
