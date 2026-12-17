// Lab states of the activity log's empty states.
// `npm run lab -- --state-file es8-activity`. An act that finds nothing throws, so a state that never showed its part is never a green shot.
const deep = (page, fn, arg) =>
  page.evaluate(
    ({ fn, arg }) => {
      const find = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.localName === "af-view-activity") return el;
          const inner = el.shadowRoot && find(el.shadowRoot);
          if (inner) return inner;
        }
        return null;
      };
      const el = find(document.querySelector("artframe-studio-panel").shadowRoot);
      if (!el) return false;
      return new Function("el", "arg", fn)(el, arg);
    },
    { fn, arg },
  );

// Pick an option of the result (0) or frame (1) filter: the wide toolbar has selects, the narrow sheet registers; the labels follow the language, the order does not.
const pick = (register, option) => async (page) => {
  await page.waitForTimeout(1200);
  const ok = await deep(
    page,
    `const reg = el.shadowRoot.querySelectorAll('af-filter-select, af-filter-register')[arg.register];
     if (!reg) return false;
     reg.dispatchEvent(new CustomEvent('af-change', { detail: arg.option, bubbles: true, composed: true }));
     return true;`,
    { register, option },
  );
  if (!ok) throw new Error(`activity state: filter ${register} not found`);
  await page.waitForTimeout(500);
};

const deadGate = { gate: { dead: true } };
const failed = { act: pick(0, "failed") };
const quiet = { act: pick(1, "AA0000000002") };

export default [
  { name: "G1-none", fixture: "activityNone", route: "activity", ...deadGate },
  { name: "G1-none-en", fixture: "activityNone", route: "activity", lang: "en", ...deadGate },
  { name: "G2-failed-none", fixture: "activityAllArrived", route: "activity", ...failed, ...deadGate },
  { name: "G2-failed-none-en", fixture: "activityAllArrived", route: "activity", lang: "en", ...failed, ...deadGate },
  { name: "G3-quiet-frame", fixture: "activityQuietFrame", route: "activity", ...quiet, ...deadGate },
  { name: "G3-quiet-frame-en", fixture: "activityQuietFrame", route: "activity", lang: "en", ...quiet, ...deadGate },
];
