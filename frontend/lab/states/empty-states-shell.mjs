// Lab states of the shell: the shell's own statements (outside the router outlet), the banners and the job notices.
// Run: LAB_BUNDLE=<dir> npm run lab -- --state-file es8-shell --widths 390,1440 --themes light,dark --lang de,en
// accepted exception: a centred statement (a headline, a sentence, one action or one thin line) is short by design (the not-set-up, failed and booting statements), rule d wants 30 % of the viewport
const SHORT_STATEMENT = ["d: content spans"];
export const shellStates = [
  // the not-set-up, failed and booting statements stand in place of the outlet; the non-admin case needs a Home Assistant user, which the mock panel does not fake
  { name: "not-set-up-frames", fixture: "notsetup", route: "frames", accept: SHORT_STATEMENT },
  { name: "failed-frames", fixture: "failed", route: "frames", accept: SHORT_STATEMENT },
  // a bootstrap that fails after frames were loaded: the frames keep their last image in the object slot
  {
    name: "failed-with-frames-frames",
    fixture: "default",
    route: "frames",
    act: (page) =>
      page.evaluate(() => {
        document.querySelector("artframe-studio-panel").store.set({ status: "failed", error: "Bootstrap got no answer in time" });
      }),
  },
  { name: "booting-frames", fixture: "booting", route: "frames", accept: SHORT_STATEMENT },
];

// banners and job notices sit above or inside real pages, so the layout gate judges these
export const pageStates = [
  { name: "budget85-frames", fixture: "budget85", route: "frames" },
  { name: "budget85-activity", fixture: "budget85", route: "activity" },
  { name: "budget85-settings", fixture: "budget85", route: "settings" },
  { name: "budget100-frames", fixture: "budget100", route: "frames" },
  { name: "budget100-activity", fixture: "budget100", route: "activity" },
  { name: "budget100-settings", fixture: "budget100", route: "settings" },
  { name: "app-signed-out-frames", fixture: "appauth", route: "frames" },
  { name: "app-signed-out-activity", fixture: "appauth", route: "activity" },
  { name: "app-signed-out-settings", fixture: "appauth", route: "settings" },
  { name: "delivery-phases-activity", fixture: "phases", route: "activity" },
  // a real frame without an image is drawn as af-frame with its white panel, that is content, not a placeholder
  { name: "unknown-frames", fixture: "unknown", route: "frames", accept: ["b:"] },
  // the one-line theme hint with its sentence at full length: the sentence must stay on one line next to the action and the close button
  {
    name: "theme-hint-frames",
    fixture: "default",
    route: "frames",
    // accepted exception: the 40 px line moves the filled frames list so the gate's quadrant count reads its empty right side as a dead corner (the same page without the line passes); the line itself is measured at 320 to 1440 px in evidence
    accept: ["d: <section>: top right quadrant"],
    act: async (page) => {
      await page.goto(`${page.url()}&ha=default`, { waitUntil: "networkidle" });
      await page.waitForFunction(() => !!document.querySelector("artframe-studio-panel")?.shadowRoot?.querySelector("af-theme-hint")?.shadowRoot?.querySelector(".line"));
    },
  },
  { name: "nonadmin-settings", fixture: "nonadmin", route: "settings" },
];

export default [...shellStates, ...shellStates.map((e) => ({ ...e, name: `${e.name}-en`, lang: "en" })), ...pageStates];
