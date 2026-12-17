// Lab states of the schedules and settings empty and error states.
// `npm run lab -- --state-file es8-schedules`. An act that finds nothing throws, so a state that never showed its part is never a green shot.
const deep = (page, tag, fn, arg) =>
  page.evaluate(
    ({ tag, fn, arg }) => {
      const find = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.localName === tag) return el;
          const inner = el.shadowRoot && find(el.shadowRoot);
          if (inner) return inner;
        }
        return null;
      };
      const el = find(document.querySelector("artframe-studio-panel").shadowRoot);
      if (!el) return false;
      return new Function("el", "arg", fn)(el, arg);
    },
    { tag, fn, arg },
  );

const showEditorPart = (selector) => async (page) => {
  await page.waitForTimeout(1200);
  const found = await deep(page, "af-schedule-editor", "const t = el.shadowRoot.querySelector(arg); t?.scrollIntoView({ block: 'center' }); return Boolean(t);", selector);
  if (!found) throw new Error(`editor state: ${selector} not found`);
  await page.waitForTimeout(300);
};

// "Nach Zeitplan" on a new slideshow, every weekday of its weekly rule cleared: the card says a day is missing.
const noDays = async (page) => {
  await page.waitForTimeout(1200);
  await deep(page, "af-schedule-editor", "el.shadowRoot.querySelector('af-schedule-when').shadowRoot.querySelector('[data-key=rules]').dispatchEvent(new CustomEvent('af-activate')); return true;");
  await page.waitForTimeout(900);
  await deep(
    page,
    "af-schedule-editor",
    "el.shadowRoot.querySelector('af-schedule-when').shadowRoot.querySelector('af-rule-card').shadowRoot.querySelector('af-weekdays').dispatchEvent(new CustomEvent('af-change', { detail: [], bubbles: true, composed: true })); return true;",
  );
  await page.waitForTimeout(400);
  await showEditorPart("af-schedule-when")(page);
};

// a 15 minute rhythm on a share that is spent but for a few requests.
const tooOften = async (page) => {
  await page.waitForTimeout(1200);
  await deep(
    page,
    "af-schedule-editor",
    "el.shadowRoot.querySelector('af-schedule-often').shadowRoot.querySelector('[data-key=\\'15\\']').dispatchEvent(new CustomEvent('af-activate')); return true;",
  );
  await page.waitForTimeout(600);
  await showEditorPart("af-inline-error")(page);
};

const deadGate = { gate: { dead: true } };

export default [
  { name: "none", fixture: "schedNone", route: "schedules", ...deadGate },
  { name: "none-en", fixture: "schedNone", route: "schedules", lang: "en", ...deadGate },
  { name: "none-nonadmin", fixture: "schedNoneNonAdmin", route: "schedules", ...deadGate },
  { name: "all-paused", fixture: "schedPaused", route: "schedules", ...deadGate },
  { name: "all-paused-en", fixture: "schedPaused", route: "schedules", lang: "en", ...deadGate },
  { name: "no-more-today", fixture: "schedNoMoreToday", route: "schedules" },
  { name: "album-empty", fixture: "schedAlbumEmpty", route: "schedules" },
  { name: "album-gone", fixture: "schedAlbumGone", route: "schedules" },
  { name: "manual-pause", fixture: "default", route: "schedules" },
  { name: "offline", fixture: "schedOffline", route: "schedules" },
  { name: "over-budget", fixture: "schedOver", route: "schedules/new", act: tooOften },
  { name: "exhausted-schedules", fixture: "budget100", route: "schedules", ...deadGate },
  { name: "exhausted-settings", fixture: "budget100", route: "settings" },
  { name: "no-days", fixture: "default", route: "schedules/new", act: noDays },
  { name: "no-albums", fixture: "schedNoAlbums", route: "schedules/new", act: showEditorPart(".sentence") },
  { name: "no-calls", fixture: "schedNoCalls", route: "settings" },
  { name: "no-numbers", fixture: "schedNoNumbers", route: "settings" },
  { name: "connection-lost", fixture: "lost", route: "settings" },
];
