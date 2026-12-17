# Look gate files

`lab/look-gate.mjs` runs every `lab/gates/*.mjs` in name order after its own checks. One file per gate
(`<key>.mjs`); do not append to another gate's file or to `look-gate.mjs`.

```js
export default {
  name: "house-data",
  // page: a Playwright page, or null when the gate runs from the command line without a browser
  // ctx: { shotsDir: string | null, srcDir: string }
  // return a list of failure strings, nothing when it passes. A throw counts as a failure.
  async run(page, ctx) {
    return [];
  },
};
```

Lab states live in `lab/states/<key>.mjs` (default export: a list of `{ name, fixture, route, lang?, act? }`)
and run with `npm run lab -- --state-file <key>`.

Gates with their own browser run: `edges.mjs` also runs from the command line (`npm run lab:edges -- --port <free port>
--out <dir>`, after `npm run build:lab` or with `LAB_BUNDLE`). It loads every view, the image studio, the onboarding
and every sheet case of `lab/sheet-cases.mjs` (the cases `lab/dialogs.mjs` runs too) at 390x844, 768x1024, 1440x900 and
2560x1440. On a page the content meets the app bar's left and right edge (`--af-edge`), every row of blocks starts on
the left edge or ends on the right one, and a row of repeated items (cards, tiles) from the left edge runs up to the
right one (a short last row of a grid and a scrolling strip excepted); a hairline from edge to edge does not stand in
for content on an edge. The studio stage runs from panel side to panel side. In a sheet the content
keeps one inset on both panel sides (`--af-sheet-inset`) and every row stands on one of those inner edges. Rows are
measured by their ink (words, glyphs, fills, borders), not by the padding of their hit boxes. A photo runs from edge
to edge (the wall photo too); only a frame's preview drawn to scale may sit centred with its caption: `results.json`
lists it under `accepted`. It writes `results.json` and one screenshot per view and viewport. Its measuring and judging
live in `lab/edges-ink.mjs`, `lab/edges-rows.mjs` and `lab/edges-check.mjs`, outside this folder (every file here is
run as a gate).
