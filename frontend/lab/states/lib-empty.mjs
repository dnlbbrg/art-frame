// Lab states of the library's empty states in the page tier of every view: frames with their names beside or under the statement, copy per source.
// `npm run lab -- --state-file lib-empty`.
export default [
  { name: "lib-all", fixture: "nopictures", route: "library" },
  { name: "lib-upload", fixture: "nopictures", route: "library/source/upload" },
  { name: "lib-media", fixture: "nopictures", route: "library/source/media_source" },
  { name: "lib-media-en", fixture: "nopictures", route: "library/source/media_source", lang: "en" },
  { name: "lib-imports", fixture: "nopictures", route: "library/imports" },
  { name: "lib-trash", fixture: "nopictures", route: "library/trash" },
  { name: "lib-album", fixture: "default", route: "library/album/album-urlaub" },
];
