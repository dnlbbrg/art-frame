// Lab states of the schedules page sleep section (`npm run lab -- --state-file schedules-sleep`).
// Every state ends with the sleep gate on the live page: a failed rule is logged as a console error ("lab check: ..."),
// which counts in the shot's consoleErrors and fails the run. A control that is missing throws (an act error).
import { liveFails } from "../gates/sleep.mjs";

// a list row activates from its inner button, so the press goes there; a button host takes the click itself
const press = async (locator) => locator.first().evaluate((el) => (el.shadowRoot?.querySelector("button.row") ?? el).click(), null, { timeout: 5000 });
/** Whether a sheet is open anywhere on the page, through every shadow root. */
const sheetOpen = (page) =>
  page.waitForFunction(
    () => {
      const deep = (root) => [...root.querySelectorAll("*")].some((el) => (el.localName === "af-sheet" && el.hasAttribute("open")) || (el.shadowRoot && deep(el.shadowRoot)));
      return deep(document);
    },
    null,
    { timeout: 5000 },
  );
const check = async (page) => {
  await page.waitForTimeout(700);
  for (const f of await liveFails(page)) await page.evaluate((m) => console.error(`lab check: ${m}`), f);
};
const open = (selector, text) => async (page) => {
  if (selector) {
    await press(text ? page.locator(selector, { hasText: text }) : page.locator(selector));
    // a press that opened no sheet throws, so a picture of the plain page is never taken for the sheet
    await sheetOpen(page);
  }
  await check(page);
};

const NEW = "af-sleep-section .head af-button";
const EDIT = "af-sleep-plan-row af-list-item.main";
const AWAY = "af-sleep-section .row af-button";
const AUTO = "af-sleep-section af-list-item";

export default [
  { name: "leer", fixture: "sleepleer", route: "schedules", act: open() },
  { name: "nacht", fixture: "sleepnacht", route: "schedules", act: open() },
  { name: "nacht-en", fixture: "sleepnacht", route: "schedules", lang: "en", act: open() },
  { name: "mehrere", fixture: "sleepmehrere", route: "schedules", act: open() },
  { name: "nie", fixture: "sleepnie", route: "schedules", act: open() },
  { name: "automation", fixture: "sleepautomation", route: "schedules", act: open() },
  { name: "abwesend", fixture: "sleepaway", route: "schedules", act: open() },
  { name: "sheet-bearbeiten", fixture: "sleepnacht", route: "schedules", act: open(EDIT) },
  { name: "sheet-mehrere-bearbeiten", fixture: "sleepmehrere", route: "schedules", act: open(EDIT) },
  { name: "sheet-nie-bearbeiten", fixture: "sleepnie", route: "schedules", act: open(EDIT) },
  { name: "sheet-neu", fixture: "sleepnacht", route: "schedules", act: open(NEW) },
  { name: "sheet-abwesend", fixture: "sleepnacht", route: "schedules", act: open(AWAY, "Einschalten") },
  { name: "sheet-automationen", fixture: "sleepnacht", route: "schedules", act: open(AUTO, "Automationen") },
];
