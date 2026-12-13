// Lab states of one library entry per picture: the library before and after the frame copies of library pictures
// merged into their originals ("auf <Rahmen>" on the original), "Von Rahmen" with only frame-only pictures and the
// trash holding the merged copies. `npm run lab -- --state-file library-copies --lang de,en`.
export default [
  { name: "copies-before", fixture: "copiesBefore", route: "library" },
  { name: "copies-after", fixture: "copiesAfter", route: "library" },
  { name: "copies-after-imports", fixture: "copiesAfter", route: "library/imports" },
  { name: "copies-after-trash", fixture: "copiesAfter", route: "library/trash" },
];
