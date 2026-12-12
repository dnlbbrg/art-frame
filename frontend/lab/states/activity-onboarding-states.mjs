// Lab states of the activity log: its first run and empty page, and the first run
// pages whose header, footer, links and notices changed. `npm run lab -- --state-file activity-onboarding-states --lang de,en`.
// An act that finds nothing throws, so a state that never showed its part is never a green shot.
import { at } from "./empty-states-onboarding.mjs";

/** The first run's image chapter after a send, then the journey's job set to `phase` (the mock lets every send arrive). */
const journeyEnding = (phase, error) => async (page, vp) => {
  await at("image")(page, vp);
  await page
    .locator("af-view-onboarding af-button[variant=primary]")
    .first()
    .evaluate((el) => el.click());
  await page.waitForTimeout(8600);
  const err = await page.evaluate(
    async ([p, e]) => {
      const deep = (root, acc = []) => {
        for (const el of root.querySelectorAll("*")) {
          acc.push(el);
          if (el.shadowRoot) deep(el.shadowRoot, acc);
        }
        return acc;
      };
      const journey = deep(document.querySelector("artframe-studio-panel").shadowRoot).find((el) => el.localName === "af-ob-journey");
      if (!journey?.delivery) return "no first-run journey";
      journey.delivery = { ...journey.delivery, phase: p, error: e };
      await journey.updateComplete;
      return journey.shadowRoot.querySelector("af-notice") ? "" : "no notice in the journey";
    },
    [phase, error],
  );
  if (err) throw new Error(`activity-onboarding-states: ${err}`);
  await page.waitForTimeout(400);
};

const statesIn = (lang) => [
  { name: `act-first-${lang}`, fixture: "activityNone", route: "activity", lang },
  { name: `act-first-nonadmin-${lang}`, fixture: "activityNoneNonAdmin", route: "activity", lang },
  { name: `act-noframes-${lang}`, fixture: "activityNoFrames", route: "activity", lang },
  { name: `ob-frames-none-${lang}`, fixture: "rescanNone", route: "onboarding", lang, act: at("frames") },
  { name: `ob-frames-found-${lang}`, fixture: "firstrun", route: "onboarding", lang, act: at("frames") },
  { name: `ob-no-wall-${lang}`, fixture: "obNoWalls", route: "onboarding", lang, act: at("walls") },
  { name: `ob-walls-${lang}`, fixture: "firstrun", route: "onboarding", lang, act: at("walls") },
  { name: `ob-image-${lang}`, fixture: "firstrun", route: "onboarding", lang, act: at("image") },
  { name: `ob-image-unconfirmed-${lang}`, fixture: "firstrun", route: "onboarding", lang, act: journeyEnding("unconfirmed", null) },
  { name: `ob-image-failed-${lang}`, fixture: "firstrun", route: "onboarding", lang, act: journeyEnding("failed", "frame_full") },
  { name: `ob-auto-${lang}`, fixture: "firstrun", route: "onboarding", lang, act: at("automation") },
];

export default [...statesIn("de"), ...statesIn("en")];
