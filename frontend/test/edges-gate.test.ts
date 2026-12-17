/** One left and one right edge for the app bar and every page (lab/gates/edges.mjs). */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain ESM script without types
import { acceptedOf, checkMeasured, checkSource } from "../lab/gates/edges.mjs";

const src = join(__dirname, "../src");

/** A minimal source tree: the real tokens, toolbar and outlet, plus the given extra files. */
function tree(extra: Record<string, string>, patch: (path: string, text: string) => string = (_p, t) => t): string {
  const root = mkdtempSync(join(tmpdir(), "edges-gate-"));
  const files: Record<string, string> = {};
  for (const path of ["styles/tokens.css", "components/af-toolbar.ts", "components/af-router-outlet-styles.ts"]) files[path] = patch(path, readFileSync(join(src, path), "utf8"));
  for (const [path, text] of Object.entries({ ...files, ...extra })) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const page = (over: object = {}) => ({
  edges: { left: 32, right: 1408 },
  ink: { left: 32, leftWhat: "h1", right: 1408, rightWhat: "button", count: 12 },
  outside: [],
  sheet: null,
  ...over,
});

describe("edges gate, source", () => {
  it("passes on the real source: the app bar and the page column pad with --af-edge, no view caps its width", () => {
    expect(checkSource({ srcDir: src })).toEqual([]);
  });

  it("derives --af-edge from the gutter", () => {
    expect(readFileSync(join(src, "styles/tokens.css"), "utf8")).toMatch(/--af-edge: max\(var\(--af-gutter\)/);
  });

  it("fails when the app bar pads with its own value", () => {
    const root = tree({}, (path, text) => (path.endsWith("af-toolbar.ts") ? text.replace("padding-inline: var(--af-edge);", "padding-inline: var(--af-gutter);") : text));
    expect(checkSource({ srcDir: root })).toContain("af-toolbar: the app bar does not pad with --af-edge");
  });

  it("fails on a view that narrows the page to a centred column", () => {
    const view = "import { css } from 'lit';\nexport const s = css`\n  .page {\n    max-width: var(--af-dialog-xl);\n    margin: 0 auto;\n  }\n`;\n";
    const old = "import { css } from 'lit';\nexport const s = css`\n  .list {\n    max-width: var(--af-content-max);\n  }\n`;\n";
    const fails = checkSource({ srcDir: tree({ "views/x/x-styles.ts": view, "views/y/y-styles.ts": old }) });
    expect(fails).toContain("views/x/x-styles.ts: .page caps the page at max-width var(--af-dialog-xl)");
    expect(fails).toContain("views/y/y-styles.ts: narrows the content with --af-content-max");
  });

  it("lets a text block keep its reading measure", () => {
    const view = "import { css } from 'lit';\nexport const s = css`\n  :host {\n    max-width: var(--af-measure);\n  }\n`;\n";
    expect(checkSource({ srcDir: tree({ "views/x/x-styles.ts": view }) })).toEqual([]);
  });
});

describe("edges gate, measured page", () => {
  it("passes when the ink spans exactly from edge to edge (1 px tolerance)", () => {
    expect(checkMeasured(page({ ink: { left: 32.8, right: 1407.2, count: 3 } }))).toEqual([]);
  });

  it("fails a centred column that leaves the app bar's edges", () => {
    const fails = checkMeasured(page({ ink: { left: 592, leftWhat: 'h1 "Rahmen"', right: 1968, rightWhat: "section.panel", count: 40 } }));
    expect(fails).toEqual(['leftmost ink at 592 (h1 "Rahmen"), the app bar edge is 32', "rightmost ink at 1968 (section.panel), the app bar edge is 1408"]);
  });

  it("names every box outside the edges", () => {
    expect(checkMeasured(page({ outside: [{ what: "lib-rail div.trash-wrap", left: 16, right: 264 }] }))).toEqual(["outside the edges 32..1408: lib-rail div.trash-wrap at 16..264"]);
  });

  it("fails a row of blocks that stands on neither edge, like a centred console", () => {
    const rows = [
      { top: 80, left: 32, leftWhat: "h1", right: 1408, rightWhat: "button", count: 2, picture: null },
      { top: 1175, left: 400, leftWhat: "af-studio div.c-inner", right: 1040, rightWhat: "af-studio div.c-inner", count: 1, picture: null },
    ];
    expect(checkMeasured(page({ rows }))).toEqual(["row at y 1175: 400..1040 (af-studio div.c-inner .. af-studio div.c-inner) stands on neither edge 32..1408"]);
  });

  it("fails a centred photo even at the full height it has: a photo runs from edge to edge", () => {
    const photo = { top: 100, left: 446, leftWhat: "img", right: 994, rightWhat: "img", count: 1, picture: { kind: "img", height: 600, room: 600 } };
    const caption = { top: 710, left: 600, leftWhat: "p", right: 840, rightWhat: "p", count: 1, picture: null };
    const m = page({ rows: [photo, caption] });
    expect(checkMeasured(m)).toEqual(["row at y 100: 446..994 (img .. img) stands on neither edge 32..1408", "row at y 710: 600..840 (p .. p) stands on neither edge 32..1408"]);
    expect(acceptedOf(m)).toEqual([]);
  });

  it("accepts only a frame's preview drawn to scale, centred with its caption, and says so", () => {
    const frame = { top: 100, left: 446, leftWhat: "af-frame", right: 994, rightWhat: "af-frame", count: 1, picture: { kind: "af-frame", height: 600, room: 600 } };
    const caption = { top: 710, left: 600, leftWhat: "p", right: 840, rightWhat: "p", count: 1, picture: null };
    const m = page({ rows: [frame, caption] });
    expect(checkMeasured(m)).toEqual([]);
    expect(acceptedOf(m)).toEqual(["frame preview shown whole: 446..994, centred between the edges 32..1408", "caption under it, centred on the same axis: 600..840 (p)"]);
  });

  it("fails a row whose ink misses an edge by a few px (a glyph inside its hit box)", () => {
    const row = (left: number, right: number, ragged = false) => ({ top: 60, left, leftWhat: "af-wall-tabs", right, rightWhat: "af-help", count: 2, picture: null, ragged });
    expect(checkMeasured(page({ rows: [row(32.8, 1407.2)] }))).toEqual([]);
    expect(checkMeasured(page({ rows: [row(38, 1408)] }))).toEqual(["row at y 60 starts 6 px inside the left edge 32 (af-wall-tabs)"]);
    expect(checkMeasured(page({ rows: [row(32, 1398)] }))).toEqual(["row at y 60 ends 10 px inside the right edge 1408 (af-help)"]);
    // running words wrap where they wrap: a ragged right end is no miss
    expect(checkMeasured(page({ rows: [row(32, 1398, true)] }))).toEqual([]);
  });

  it("fails a row of repeated items that stops far before the right edge, like fixed width cards", () => {
    const cards = { top: 500, left: 32, leftWhat: "af-ob-frame-setup", right: 1000, rightWhat: "af-ob-frame-setup", count: 4, lane: 3, repeated: true, strip: false, picture: null, ragged: false };
    expect(checkMeasured(page({ rows: [cards] }))).toEqual(["row at y 500: 4 blocks run 32..1000 (af-ob-frame-setup .. af-ob-frame-setup) and stop 408 px before the right edge 1408"]);
    // the short last row of a grid whose first row reaches the edge, a strip that scrolls, a label with its control
    const full = { ...cards, top: 100, right: 1408 };
    expect(checkMeasured(page({ rows: [full, cards] }))).toEqual([]);
    expect(checkMeasured(page({ rows: [{ ...cards, strip: true }] }))).toEqual([]);
    expect(checkMeasured(page({ rows: [{ ...cards, repeated: false }] }))).toEqual([]);
    // four cards in a grid of seven columns keep the width of a card
    expect(checkMeasured(page({ rows: [{ ...cards, open: true }] }))).toEqual([]);
  });

  it("asks the studio stage to run from panel side to panel side", () => {
    expect(checkMeasured(page({ stages: [{ left: 0, right: 1440, bleeds: true }] }))).toEqual([]);
    expect(checkMeasured(page({ stages: [{ left: 400, right: 1040, bleeds: false }] }))).toEqual(["studio stage at 400..1040 does not run from panel side to panel side"]);
  });

  it("asks a sheet for one inset on both sides, its footer and every row on a content edge", () => {
    const sheet = (over: object = {}) => ({
      panel: { left: 440, right: 1000 },
      inset: 24,
      edges: { left: 464, right: 976 },
      right: 976,
      leftWhat: "h2",
      rightWhat: "af-icon-button",
      footRight: 976,
      outside: [],
      rows: [{ top: 120, left: 464, leftWhat: "p", right: 900, rightWhat: "p", count: 1, picture: null }],
      ...over,
    });
    expect(checkMeasured(page({ sheet: sheet() }))).toEqual([]);
    expect(checkMeasured(page({ sheet: sheet({ right: 984, rightWhat: "button.close" }) }))).toEqual([
      "sheet: the content starts 24 px into the panel (h2) and ends 16 px before its edge (button.close)",
    ]);
    expect(checkMeasured(page({ sheet: sheet({ footRight: 950 }) }))).toEqual(["sheet: the footer's actions end at 950, the right content edge is 976"]);
    expect(checkMeasured(page({ sheet: sheet({ outside: [{ what: "af-empty", left: 456, right: 960 }] }) }))).toEqual(["sheet: outside its content edges 464..976: af-empty at 456..960"]);
    const centred = { top: 300, left: 600, leftWhat: "af-button", right: 840, rightWhat: "af-button", count: 1, picture: null };
    expect(checkMeasured(page({ sheet: sheet({ rows: [centred] }) }))).toEqual(["sheet: row at y 300: 600..840 (af-button .. af-button) stands on neither content edge 464..976 (set by h2)"]);
  });
});
