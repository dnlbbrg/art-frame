// Lab states of the frame transition: the incoming picture painted over the current one by a band that follows
// the delivery's phase. `npm run lab -- --state-file inflight`. An act that finds nothing throws, so a state that
// never showed its part is never a green shot. Motion capture (motion-capture.mjs) measures router transitions
// only, so the band is shot as stills here.

/** Waits until a frame reports `data-incoming` (looked up through every shadow root), else throws. */
const bandShows = async (page) => {
  const found = await page
    .waitForFunction(
      () => {
        const deep = (root) => {
          for (const el of root.querySelectorAll("*")) {
            if (el.localName === "af-frame" && el.dataset.incoming) return true;
            if (el.shadowRoot && deep(el.shadowRoot)) return true;
          }
          return false;
        };
        const panel = document.querySelector("artframe-studio-panel");
        return !!panel?.shadowRoot && deep(panel.shadowRoot);
      },
      null,
      { timeout: 8000 },
    )
    .then(() => true)
    .catch(() => false);
  if (!found) throw new Error("inflight: no af-frame in flight");
  // the band travels for 1.6 s, let it settle on its phase
  await page.waitForTimeout(2000);
};

export default [
  { name: "inflight-frames", fixture: "inflightPhases", route: "frames", act: bandShows },
  { name: "inflight-wall", fixture: "inflightWall", route: "wall", act: bandShows },
];
