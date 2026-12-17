// Lab states of the sync wording: a sleeping Gen 1 waited for 1:31 min and at 8 min, an awake Gen 2 at exactly 31 s (the
// open dock, the page clock frozen at SYNC_FROZEN_AT of src/data/fixtures/delivery-coverage.ts), and the Akkus section with the
// wake-jitter readings and with a real charge. `LAB_BUNDLE=<scratch bundle> npm run lab -- --state-file sync-wake`.
import { fileURLToPath } from "node:url";

const FROZEN_AT = Date.parse("2026-12-13T17:00:00Z");
const OUT = fileURLToPath(new URL("../../.lab-out/", import.meta.url));

/** Runs `fn(all)` in the page with every element of the panel (shadow roots included); a throw is an act error. */
const inPanel = (fn) => async (page) => {
  const err = await page.evaluate(async (body) => {
    const deep = (root, acc = []) => {
      for (const el of root.querySelectorAll("*")) {
        acc.push(el);
        if (el.shadowRoot) deep(el.shadowRoot, acc);
      }
      return acc;
    };
    const all = deep(document.querySelector("artframe-studio-panel").shadowRoot);
    try {
      await new Function("all", `return (${body})(all);`)(all);
      return "";
    } catch (e) {
      return String(e);
    }
  }, fn.toString());
  if (err) throw new Error(err);
  await page.waitForTimeout(500);
};

const freeze = async (page) => {
  await page.clock.setFixedTime(FROZEN_AT);
  await page.waitForTimeout(800);
};

const openDockOnly = inPanel(async (all) => {
  const dock = all.find((el) => el.localName === "af-dock");
  const button = dock?.shadowRoot?.querySelector("button.summary, button.bar");
  if (!button) throw new Error("sync-wake: no dock bar");
  if (button.getAttribute("aria-expanded") !== "true") button.click();
  await new Promise((r) => setTimeout(r, 700));
});

const openDock = async (page) => {
  await freeze(page);
  await openDockOnly(page);
};

const toAkkus = inPanel(async (all) => {
  const h = all.find((el) => el.id === "akkus");
  if (!h) throw new Error("sync-wake: no Akkus section");
  h.scrollIntoView({ block: "start" });
  await new Promise((r) => setTimeout(r, 600));
});

/** Scrolls to the Akkus section and writes a picture of just that section to .lab-out/<name>.png (a crop, not the page). */
const cropAkkus = (name) => async (page) => {
  await toAkkus(page);
  const box = await page.evaluate(() => {
    const deep = (root, acc = []) => {
      for (const el of root.querySelectorAll("*")) {
        acc.push(el);
        if (el.shadowRoot) deep(el.shadowRoot, acc);
      }
      return acc;
    };
    const h = deep(document.querySelector("artframe-studio-panel").shadowRoot).find((el) => el.id === "akkus");
    const r = h.getBoundingClientRect();
    return { y: r.y, vw: innerWidth };
  });
  await page.screenshot({ path: `${OUT}${name}.png`, clip: { x: 0, y: Math.max(0, box.y - 16), width: box.vw, height: 640 } });
};

export default [
  { name: "sync-sleeping-1m31", fixture: "deliveryCoverageSyncWake", route: "frames", act: openDock },
  { name: "sync-sleeping-8min", fixture: "deliveryCoverageSyncWakeLate", route: "frames", act: openDock },
  { name: "sync-akkus-jitter", fixture: "deliveryCoverageSyncWake", route: "frames", act: cropAkkus("sync2-akkus-jitter") },
  { name: "sync-akkus-charge", fixture: "deliveryCoverageSyncCharge", route: "frames", act: cropAkkus("sync2-akkus-charge") },
];
