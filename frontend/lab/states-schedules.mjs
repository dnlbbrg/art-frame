// States of the Schedules, Settings and Activity screens for `npm run lab -- --states schedules`.
// The request budget instrument at 28 % (default), 86 % (budget85) and spent (budget100), the empty
// day, English, and the schedule editor.
// a missing control throws (an act error that fails the run), so a state that never opened is never a green shot
const press = async (locator) => locator.first().evaluate((el) => el.click(), null, { timeout: 5000 });
/** An act for the phone layout only (the tabs and the budget toggle exist below 600 px); wide shows the state without it. */
const narrowOnly = (act) => async (page, vp) => {
  if (vp.width < 600) await act(page, vp);
};

/**
 * Geometry checks that run in the page after an entry's act. A failed check is logged as a console
 * error ("lab check: ..."), so it counts in the shot's consoleErrors and fails the run.
 * - narrow Settings: the first card starts at the column padding (16 px) under the toolbar, no empty band
 * - day curve: the mid label never overlaps a bar
 */
const probe = async (page) => {
  await page.evaluate(() => {
    const deep = (root, acc = []) => {
      for (const el of root.querySelectorAll("*")) {
        acc.push(el);
        if (el.shadowRoot) deep(el.shadowRoot, acc);
      }
      return acc;
    };
    const all = deep(document.querySelector("artframe-studio-panel").shadowRoot);
    const fail = (msg) => console.error(`lab check: ${msg}`);
    const meets = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const settings = all.find((el) => el.localName === "af-view-settings");
    if (settings?.hasAttribute("narrow")) {
      const layer = settings.closest?.("section.layer") ?? all.find((el) => el.matches?.('section.layer[data-state="active"]'));
      const card = settings.shadowRoot.querySelector(".main > section .group");
      const gap = card.getBoundingClientRect().top - layer.getBoundingClientRect().top;
      if (gap > 16.5) fail(`settings: ${Math.round(gap)} px band above the first card`);
    }
    for (const curve of all.filter((el) => el.localName === "af-day-curve")) {
      const label = curve.shadowRoot.querySelector(".scale.mid span:not(.off)")?.getBoundingClientRect();
      if (!label) continue;
      const hit = [...curve.shadowRoot.querySelectorAll(".col i")].map((i) => i.getBoundingClientRect()).filter((r) => r.height > 1 && meets(r, label));
      if (hit.length) fail(`day curve: ${hit.length} bars run behind the mid label`);
    }
  });
};

/** Gives the day curve a peak in the given hour (now = 23:00), then runs the probe. */
const peak = (hour, height) => async (page) => {
  await page.evaluate(
    async ([h, n]) => {
      const deep = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.localName === "af-day-curve") return el;
          const inner = el.shadowRoot && deep(el.shadowRoot);
          if (inner) return inner;
        }
        return null;
      };
      const curve = deep(document.querySelector("artframe-studio-panel").shadowRoot);
      if (!curve) return;
      curve.hourly = Array.from({ length: 24 }, (_, i) => (i === h ? n : 40 + ((i * 7) % 30)));
      curve.hour = 23;
      await curve.updateComplete;
    },
    [hour, height],
  );
  await probe(page);
};

export default [
  { name: "settings-28", fixture: "default", route: "settings", act: probe },
  { name: "settings-86", fixture: "budget85", route: "settings", act: probe },
  { name: "settings-exhausted", fixture: "budget100", route: "settings", act: probe },
  { name: "settings-zero", fixture: "empty", route: "settings", act: probe },
  { name: "settings-en", fixture: "budget85", route: "settings", lang: "en", act: probe },
  { name: "settings-noapp", fixture: "appauth", route: "settings", act: probe },
  // The day curve's mid label: a peak at 23:00 reaches it (the label steps aside), one at 20:00 does not.
  { name: "settings-peak23", fixture: "default", route: "settings", act: peak(23, 240) },
  { name: "settings-peak20", fixture: "default", route: "settings", lang: "en", act: peak(20, 240) },
  { name: "activity", fixture: "default", route: "activity" },
  { name: "activity-en", fixture: "default", route: "activity", lang: "en" },
  { name: "schedules", fixture: "default", route: "schedules" },
  { name: "schedules-86", fixture: "budget85", route: "schedules" },
  { name: "schedules-exhausted", fixture: "budget100", route: "schedules" },
  { name: "schedules-en", fixture: "default", route: "schedules", lang: "en" },
  { name: "schedules-sleep-plans", fixture: "sleepnacht", route: "schedules" },
  { name: "schedules-sleep-none", fixture: "sleepohne", route: "schedules" },
  { name: "editor", fixture: "default", route: "schedules/new" },
  { name: "editor-en", fixture: "default", route: "schedules/new", lang: "en" },
  { name: "editor-86", fixture: "budget85", route: "schedules/new" },
  // Narrow: the budget block tapped open, with the marker's legend line (wide has no toggle and skips the act).
  { name: "editor-open", fixture: "default", route: "schedules/new", act: narrowOnly(async (page) => press(page.locator("af-schedule-editor .bhead"))) },
  { name: "editor-86-open", fixture: "budget85", route: "schedules/new", act: narrowOnly(async (page) => press(page.locator("af-schedule-editor .bhead"))) },
];
