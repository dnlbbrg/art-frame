// Lab states of the empty schedules page with its suggestion.
// `npm run lab -- --state-file schedules-suggestion`. Frame names and pictures are the fixtures' invented ones.
export default [
  { name: "sugg-albums", fixture: "schedNone", route: "schedules" },
  { name: "sugg-one-album", fixture: "schedSuggestOne", route: "schedules" },
  { name: "sugg-non-admin", fixture: "schedNoneNonAdmin", route: "schedules" },
  { name: "sugg-library-empty", fixture: "nopictures", route: "schedules" },
  { name: "sugg-one-album-en", fixture: "schedSuggestOne", route: "schedules", lang: "en" },
];
