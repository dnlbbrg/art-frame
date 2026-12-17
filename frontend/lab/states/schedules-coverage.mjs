// Coverage states of Zeitpläne and sleep: `npm run lab -- --state-file schedules-coverage`.
// Every view state that the older state files (es8-schedules, schedules-sleep, schedules-editor,
// schedules-suggestion) leave out. An act that finds no control throws, so a state that never opened is never green.

/** Runs `fn(el, arg)` on the first element called `tag` anywhere in the panel's shadow trees. */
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

const must = async (page, tag, fn, arg, what) => {
  if (!(await deep(page, tag, fn, arg))) throw new Error(`schedules-coverage: ${what} not found`);
};

const settle = (page, ms = 900) => page.waitForTimeout(ms);

/** Scrolls an editor part into view. */
const show = (selector) => async (page) => {
  await settle(page, 1200);
  await must(page, "af-schedule-editor", "const t = el.shadowRoot.querySelector(arg); t?.scrollIntoView({ block: 'center' }); return Boolean(t);", selector, selector);
  await settle(page, 300);
};

/** Chooses "Nach Zeitplan" on a new slideshow: the editor adds the first rule and opens its card. */
const newRule = async (page) => {
  await settle(page, 1200);
  await must(
    page,
    "af-schedule-editor",
    "const w = el.shadowRoot.querySelector('af-schedule-when'); const r = w?.shadowRoot.querySelector('[data-key=rules]'); r?.dispatchEvent(new CustomEvent('af-activate')); return Boolean(r);",
    null,
    "Nach Zeitplan",
  );
  await settle(page, 900);
  await show("af-schedule-when")(page);
};

/** Types 1,5 into the interval field while it reads hours: the editor moves to minutes and shows 90. */
const halfHours = async (page) => {
  await settle(page, 1200);
  const often = "const o = el.shadowRoot.querySelector('af-schedule-often').shadowRoot;";
  await must(page, "af-schedule-editor", `${often} const r = o.querySelector('[data-key=custom]'); r?.dispatchEvent(new CustomEvent('af-activate')); return Boolean(r);`, null, "custom row");
  await settle(page, 300);
  await must(
    page,
    "af-schedule-editor",
    `${often} const m = o.querySelector('af-menu'); m?.dispatchEvent(new CustomEvent('af-select', { detail: { id: 'hours' } })); return Boolean(m);`,
    null,
    "unit menu",
  );
  await settle(page, 300);
  await must(
    page,
    "af-schedule-editor",
    `${often} const f = o.querySelector('af-field.interval'); f?.dispatchEvent(new CustomEvent('af-input', { detail: '1.5' })); return Boolean(f);`,
    null,
    "interval field",
  );
  await settle(page, 300);
  await show("af-schedule-often")(page);
};

/** Opens the more menu of the first schedule row. */
const rowMenu = async (page) => {
  await settle(page);
  await must(page, "af-view-schedules", "const b = el.shadowRoot.querySelector('.row af-menu af-icon-button'); b?.click(); return Boolean(b);", null, "row menu");
  await settle(page, 500);
};

/** Deletes the first schedule through its menu: the row leaves and the toast offers undo. */
const deleteFirst = async (page) => {
  await settle(page);
  await must(
    page,
    "af-view-schedules",
    "const m = el.shadowRoot.querySelector('.row af-menu'); m?.dispatchEvent(new CustomEvent('af-select', { detail: { id: 'delete' } })); return Boolean(m);",
    null,
    "row menu",
  );
  await settle(page, 900);
};

/** Presses a button of the empty page's suggestion by its position (0 adopt, 1 set up by hand). */
const suggestionButton = (i) => async (page) => {
  await settle(page, 1500);
  await must(page, "af-view-schedules", `const b = el.shadowRoot.querySelectorAll('.sug-actions af-button')[arg]; b?.click(); return Boolean(b);`, i, "suggestion button");
  await settle(page, 1500);
};

/** Opens the album menu of the suggestion. */
const albumMenu = async (page) => {
  await settle(page, 1500);
  await must(page, "af-view-schedules", "const b = el.shadowRoot.querySelector('.sug-album af-button'); b?.click(); return Boolean(b);", null, "album menu");
  await settle(page, 500);
};

/** Opens the sleep plan sheet: a new one from the section head, or the stored plan of row `arg`. */
const sleepSheet = (row) => async (page) => {
  await settle(page, 1200);
  const fn =
    row === null
      ? "const b = [...el.shadowRoot.querySelectorAll('af-button')].find((x) => x.textContent.trim() === 'Ruhezeit anlegen' || x.textContent.trim() === 'Add sleep time'); b?.click(); return Boolean(b);"
      : "const r = el.shadowRoot.querySelectorAll('af-sleep-plan-row')[arg]; const b = r?.shadowRoot.querySelector('af-list-item').shadowRoot.querySelector('button'); b?.click(); return Boolean(b);";
  await must(page, "af-sleep-section", fn, row, "sleep sheet opener");
  await settle(page, 900);
};

/** Runs `fn` inside the open sleep plan sheet. */
const inSheet = (page, fn, arg, what) => must(page, "af-sleep-editor", fn, arg, what);

/** Types `value` into the sheet field labelled `label` (index `i`) the way a person does, then leaves the field. */
const typeIn = (page, label, value, i = 0) =>
  inSheet(
    page,
    "const f = el.shadowRoot.querySelectorAll(`af-field[label='${arg.label}']`)[arg.i]; const input = f?.shadowRoot.querySelector('input'); if (!input) return false; input.value = arg.value; input.dispatchEvent(new Event('input', { bubbles: true, composed: true })); input.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true })); return true;",
    { label, value, i },
    `field ${label}`,
  );

const press = (page, label) =>
  inSheet(page, "const b = [...el.shadowRoot.querySelectorAll('af-button')].find((x) => x.textContent.trim() === arg); b?.click(); return Boolean(b);", label, `button ${label}`);

const scrollSheet = (page, selector) => inSheet(page, "const t = el.shadowRoot.querySelector(arg); t?.scrollIntoView({ block: 'center' }); return Boolean(t);", selector, selector);

/** Werktags from 8:30: the night ends at 7:00, so the sheet offers to fill the gap. */
const sleepGap = async (page) => {
  await sleepSheet(null)(page);
  await press(page, "Werktags");
  await typeIn(page, "Von", "8:30");
  await typeIn(page, "Bis", "12:00");
  await settle(page, 900);
  await scrollSheet(page, ".result");
  await settle(page, 300);
};

/** A time that does not parse: the field and the help line say so, Fertig waits. */
const sleepBadTime = async (page) => {
  await sleepSheet(null)(page);
  await typeIn(page, "Von", "25:00");
  await settle(page, 500);
};

/** Two windows: the first a whole weekend day, the second weekdays at noon. */
const sleepTwoWindows = async (page) => {
  await sleepSheet(null)(page);
  await press(page, "Wochenende");
  await inSheet(page, "const b = el.shadowRoot.querySelector('.win af-checkbox')?.shadowRoot.querySelector('input'); b?.click(); return Boolean(b);", null, "Ganzer Tag");
  await press(page, "Weitere Zeit");
  await settle(page, 300);
  await inSheet(page, "const b = el.shadowRoot.querySelectorAll('.win')[1]?.querySelectorAll('.quick af-button')[1]; b?.click(); return Boolean(b);", null, "Werktags of window 2");
  await settle(page, 900);
  await scrollSheet(page, ".win:nth-of-type(2)");
  await settle(page, 300);
};

/** The Gilt für menu, open. */
const sleepScope = async (page) => {
  await sleepSheet(null)(page);
  await scrollSheet(page, "af-menu");
  await inSheet(page, "const t = el.shadowRoot.querySelector('af-menu [slot=trigger]'); t?.click(); return Boolean(t);", null, "scope menu");
  await settle(page, 500);
};

export default [
  // the page
  { name: "page-default", fixture: "default", route: "schedules" },
  { name: "page-default-en", fixture: "default", route: "schedules", lang: "en" },
  { name: "page-nonadmin", fixture: "schedulesCoverageNonAdmin", route: "schedules" },
  { name: "page-nonadmin-en", fixture: "schedulesCoverageNonAdmin", route: "schedules", lang: "en" },
  { name: "page-shared-frame", fixture: "schedulesCoverageShared", route: "schedules" },
  { name: "page-row-menu", fixture: "default", route: "schedules", act: rowMenu },
  { name: "page-deleted-undo", fixture: "default", route: "schedules", act: deleteFirst },
  { name: "page-hold", fixture: "sleepautomation", route: "schedules" },
  { name: "page-hold-en", fixture: "sleepautomation", route: "schedules", lang: "en" },
  { name: "page-away", fixture: "sleepaway", route: "schedules" },
  { name: "page-never", fixture: "sleepnie", route: "schedules" },
  // the editor
  { name: "editor-edit-windows", fixture: "default", route: "schedules/rot-1", act: show("af-schedule-when") },
  { name: "editor-edit-interval", fixture: "default", route: "schedules/rot-2" },
  { name: "editor-edit-interval-en", fixture: "default", route: "schedules/rot-2", lang: "en" },
  { name: "editor-half-hours", fixture: "default", route: "schedules/new", act: halfHours },
  { name: "editor-new-rule", fixture: "default", route: "schedules/new", act: newRule },
  { name: "editor-shared-frame", fixture: "schedulesCoverageShared", route: "schedules/rot-2" },
  { name: "editor-nonadmin-route", fixture: "schedulesCoverageNonAdmin", route: "schedules/rot-1" },
  // the sleep plan sheet, field by field
  { name: "sleep-new", fixture: "sleepnacht", route: "schedules", act: sleepSheet(null) },
  { name: "sleep-new-gap", fixture: "sleepnacht", route: "schedules", act: sleepGap },
  { name: "sleep-new-bad-time", fixture: "sleepnacht", route: "schedules", act: sleepBadTime },
  { name: "sleep-new-two-windows", fixture: "sleepnacht", route: "schedules", act: sleepTwoWindows },
  { name: "sleep-new-scope", fixture: "sleepnacht", route: "schedules", act: sleepScope },
  { name: "sleep-edit", fixture: "sleepmehrere", route: "schedules", act: sleepSheet(1) },
  // readers: plan rows without sheet or switch, the hold still offers Aufwecken
  { name: "page-sleep-nonadmin", fixture: "schedulesCoverageSleepNonAdmin", route: "schedules" },
  { name: "page-hold-nonadmin", fixture: "schedulesCoverageHoldNonAdmin", route: "schedules" },
  // the suggestion: an album menu when there is a choice, one line for one album or none, adopted on the page
  { name: "sugg-albums", fixture: "schedNone", route: "schedules" },
  { name: "sugg-albums-en", fixture: "schedNone", route: "schedules", lang: "en" },
  { name: "sugg-album-menu", fixture: "schedNone", route: "schedules", act: albumMenu },
  { name: "sugg-no-album", fixture: "schedNoAlbums", route: "schedules" },
  { name: "sugg-adopted-picked", fixture: "schedNone", route: "schedules", act: suggestionButton(0) },
  { name: "sugg-adopted-no-album", fixture: "schedNoAlbums", route: "schedules", act: suggestionButton(0) },
  { name: "sugg-adopted", fixture: "schedSuggestOne", route: "schedules", act: suggestionButton(0) },
  { name: "sugg-manual", fixture: "schedNone", route: "schedules", act: suggestionButton(1) },
];
