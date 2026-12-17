// What a frame says about a slideshow that waits (the "Diashow" section): a condition that does not hold, nobody home, a lost entity, times
// that are over, between its times and several side by side, German and English.
// `npm run lab -- --state-file frame-shows-wait`. The states start from the fixtures of frame-shows-source.ts and set the part of the store that
// decides the words; an act that finds nothing throws, so a state that never showed its part is never a green shot.

/** Runs `patch(store, nowMs)` in the page (it must not use anything outside itself), then scrolls the section into the middle of the screen; throws when it is missing. */
const waiting = (name, patch) => async (page) => {
  await page.waitForTimeout(900);
  const ok = await page.evaluate(
    async ([source]) => {
      const root = document.querySelector("artframe-studio-panel").shadowRoot;
      const store = document.querySelector("artframe-studio-panel").store;
      new Function("store", "now", `(${source})(store, now)`)(store, Date.now());
      await new Promise((done) => setTimeout(done, 600));
      const deep = (node) => {
        for (const el of node.querySelectorAll("*")) {
          if (el.localName === "af-frame-shows") return el;
          const inner = el.shadowRoot && deep(el.shadowRoot);
          if (inner) return inner;
        }
        return null;
      };
      const el = deep(root);
      el?.scrollIntoView({ block: "center" });
      return !!el?.shadowRoot?.querySelector(".lines");
    },
    [patch.toString()],
  );
  if (!ok) throw new Error(`frame-shows-wait ${name}: the section was not found`);
  await page.waitForTimeout(500);
};

const detail = "frames/AA0000000003";
const entries = [
  {
    name: "wait-between-times",
    fixture: "sourceOwnTimes",
    route: detail,
    act: waiting("between times", (store, now) => {
      const at = new Date(now);
      at.setDate(at.getDate() + 1);
      at.setHours(14, 0, 0, 0);
      store.set({ frames: store.state.frames.map((f) => (f.info.device_id === "AA0000000003" ? { ...f, next_change: { at: at.toISOString(), title: null } } : f)) });
    }),
  },
  {
    name: "wait-condition",
    fixture: "sourceOwnTimes",
    route: detail,
    act: waiting("condition", (store) => store.set({ rotationStatus: { "own-1": { holds: false, conditions: [{ index: 0, holds: false, broken: false, detail: null }] } } })),
  },
  {
    name: "wait-nobody-home",
    fixture: "sourceOwnAlbums",
    route: detail,
    act: waiting("nobody home", (store, now) => {
      const at = new Date(now + 3 * 3_600_000).toISOString();
      const frames = store.state.sleep.frames.map((f) => (f.device_id === "AA0000000003" ? { ...f, asleep: true, reasons: ["nobody_home"], until: null } : f));
      store.set({ sleep: { ...store.state.sleep, frames }, frames: store.state.frames.map((f) => (f.info.device_id === "AA0000000003" ? { ...f, next_change: { at, title: null } } : f)) });
    }),
  },
  {
    name: "wait-entity-lost",
    fixture: "sourceOwnTimes",
    route: detail,
    act: waiting("entity lost", (store) => store.set({ rotationStatus: { "own-1": { holds: false, conditions: [{ index: 0, holds: false, broken: true, detail: null }] } } })),
  },
  {
    name: "wait-ended",
    fixture: "sourceOwnTimes",
    route: detail,
    act: waiting("ended", (store) => store.set({ rotations: store.state.rotations.map((r) => (r.id === "own-1" ? { ...r, ended: true } : r)) })),
  },
  {
    name: "wait-several",
    fixture: "sourceSeveral",
    route: detail,
    act: waiting("several", (store) =>
      store.set({
        rotations: store.state.rotations.map((r) => (r.id === "old-2" ? { ...r, conditions: [{ kind: "presence", entity_id: null, persons: [], state: "home" }] } : r)),
        rotationStatus: { "old-2": { holds: false, conditions: [{ index: 0, holds: false, broken: false, detail: null }] } },
      }),
    ),
  },
];

export default entries.flatMap((entry) => [
  { ...entry, lang: "de" },
  { ...entry, name: `${entry.name}-en`, lang: "en" },
]);
