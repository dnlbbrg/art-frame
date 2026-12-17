// Lab states of the schedules page: the empty and filled sleep section, the editor's interval, the spent budget
// row and its statement, and the suggestion. `npm run lab -- --state-file schedules-sleep-states`.
import emptyStates from "./empty-states-schedules.mjs";
import sleep from "./schedules-sleep.mjs";

const pick = (list, names) =>
  names.map((n) => {
    const entry = list.find((e) => e.name === n);
    if (!entry) throw new Error(`schedules-sleep-states: no state ${n}`);
    return entry;
  });

export default [
  { name: "default-schedules", fixture: "default", route: "schedules" },
  { name: "default-schedules-en", fixture: "default", route: "schedules", lang: "en" },
  { name: "suggestion", fixture: "schedNone", route: "schedules" },
  { name: "suggestion-en", fixture: "schedNone", route: "schedules", lang: "en" },
  { name: "editor", fixture: "default", route: "schedules/new" },
  ...pick(sleep, ["leer", "nacht"]),
  ...pick(emptyStates, ["none", "none-nonadmin", "all-paused", "no-more-today", "over-budget", "exhausted-schedules"]),
  { name: "plain-empty", fixture: "schedNoneOffline", route: "schedules" },
];
