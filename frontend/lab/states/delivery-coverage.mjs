// Lab states of delivery: the activity log with every ending and its reason,
// the dock with live, stuck and failed jobs, a ticket's Details landing on its row, a used up budget
// and the automation examples. `LAB_BUNDLE=<scratch bundle> npm run lab -- --state-file delivery-coverage --lang de,en`.
// An act that finds nothing throws, so a state that never showed its part is never a green shot.

/** Runs `fn(all, arg)` in the page with every element of the panel (shadow roots included). */
const inPanel = (fn, arg) => async (page) => {
  const err = await page.evaluate(
    async ([body, a]) => {
      const deep = (root, acc = []) => {
        for (const el of root.querySelectorAll("*")) {
          acc.push(el);
          if (el.shadowRoot) deep(el.shadowRoot, acc);
        }
        return acc;
      };
      const all = deep(document.querySelector("artframe-studio-panel").shadowRoot);
      try {
        await new Function("all", "arg", `return (${body})(all, arg);`)(all, a);
        return "";
      } catch (e) {
        return String(e);
      }
    },
    [fn.toString(), arg],
  );
  if (err) throw new Error(err);
  await page.waitForTimeout(500);
};

/** Every finished activity row opened: the breakdown and the reason sentence show. */
const openRows = inPanel(async (all) => {
  const rows = all.filter((el) => el.localName === "af-activity-row");
  if (!rows.length) throw new Error("delivery-coverage: no activity row");
  for (const row of rows) row.open = true;
  await Promise.all(rows.map((r) => r.updateComplete));
  await new Promise((r) => setTimeout(r, 400));
});

/** The dock opened: the popover on wide panels, the sheet on narrow ones. */
const openDock = inPanel(async (all) => {
  const dock = all.find((el) => el.localName === "af-dock");
  const button = dock?.shadowRoot?.querySelector("button.summary, button.bar");
  if (!button) throw new Error("delivery-coverage: no dock bar");
  if (button.getAttribute("aria-expanded") !== "true") button.click();
  await new Promise((r) => setTimeout(r, 700));
});

/** The result filter (the select of the wide toolbar, the register of the narrow sheet) set to "failed". */
const onlyFailed = inPanel(async (all) => {
  const view = all.find((el) => el.localName === "af-view-activity");
  const reg = view?.shadowRoot?.querySelector("af-filter-select, af-filter-register");
  if (!reg) throw new Error("delivery-coverage: no result filter");
  reg.dispatchEvent(new CustomEvent("af-change", { detail: "failed", bubbles: true, composed: true }));
  await new Promise((r) => setTimeout(r, 300));
});

/** The automation examples opened at the end of the log. */
const openAuto = inPanel(async (all) => {
  const d = all.find((el) => el.localName === "af-disclosure" && el.classList.contains("auto"));
  const button = d?.shadowRoot?.querySelector("button");
  if (!button) throw new Error("delivery-coverage: no automation disclosure");
  button.click();
  await new Promise((r) => setTimeout(r, 400));
});

/**
 * The first run's image chapter after a send the mock lets arrive; the journey then gets the same job
 * as failed with `reason`, so the shot shows the failure line (the mock has no failing send).
 */
const firstRunFailed = (reason) => async (page, vp) => {
  await page.evaluate(() => localStorage.setItem("artframe_studio.onboarding", JSON.stringify({ step: "image", done: ["frames", "walls"], later: false, finished: false })));
  await page.reload({ waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1300);
  await page
    .locator("af-view-onboarding af-button[variant=primary]")
    .first()
    .evaluate((el) => el.click());
  await page.waitForTimeout(8600);
  await inPanel(async (all, error) => {
    const journey = all.find((el) => el.localName === "af-ob-journey");
    if (!journey?.delivery) throw new Error("delivery-coverage: no first-run journey");
    journey.delivery = { ...journey.delivery, phase: "failed", error };
    await journey.updateComplete;
    if (!journey.shadowRoot.querySelector("af-notice[tone=danger]")) throw new Error("delivery-coverage: no failure line");
  }, reason)(page, vp);
};

const both =
  (...acts) =>
  async (page, vp) => {
    for (const act of acts) await act(page, vp);
  };

export default [
  // every ending with its reason sentence, admin and not
  { name: "coverage-activity-endings", fixture: "deliveryCoverageEndings", route: "activity", act: openRows },
  { name: "coverage-activity-endings-nonadmin", fixture: "deliveryCoverageEndingsNonAdmin", route: "activity", act: openRows },
  { name: "coverage-activity-failed", fixture: "deliveryCoverageEndings", route: "activity", act: both(onlyFailed, openRows) },
  { name: "coverage-activity-auto", fixture: "deliveryCoverageEndings", route: "activity", act: openAuto },
  // a ticket's Details: the frame's log with that job open
  { name: "coverage-activity-details", fixture: "deliveryCoverageEndings", route: "activity/AA0000000001?delivery=coverage-1" },
  // the dock: endings, then live jobs (stuck confirming without cancel, stuck making room with cancel, offline frame)
  { name: "coverage-dock-endings", fixture: "deliveryCoverageEndings", route: "library", act: openDock },
  { name: "coverage-dock-live", fixture: "deliveryCoverageLive", route: "library", act: openDock },
  // the first run's journey when the frame's album is full: the reason names the frame
  { name: "coverage-firstrun-failed", fixture: "firstrun", route: "onboarding", act: firstRunFailed("frame_full") },
  // a used up budget: the log with its banner, the settings instrument (core fixture, figures that add up)
  { name: "coverage-budget-activity", fixture: "deliveryCoverageBudgetSpent", route: "activity" },
  { name: "coverage-budget-settings", fixture: "budget100", route: "settings" },
];
