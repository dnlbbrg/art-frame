// Lab states of the narrow frame detail header (frame-detail-column), run with
// `npm run lab -- --state-file frame-detail-column --viewports 320x640,390x844,1440x900 --theme light` (and dark).
// The default fixture has a frame with an assumed size; the unknown fixture one without any status.
export default [
  { name: "detail-meta", fixture: "default", route: "frames/AA0000000001" },
  { name: "detail-meta-switcher", fixture: "default", route: "frames/AA0000000003" },
  { name: "detail-meta-places", fixture: "housetidy", route: "frames/AA0000000003" },
  { name: "detail-meta-en", fixture: "default", route: "frames/AA0000000001", lang: "en" },
];
