/**
 * The edges gate's judgement (lab/gates/edges.mjs): a measured page or sheet (from `inPage`) and the source as lists
 * of failures.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cssRules } from "./gate-dom.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const srcDir = (ctx) => ctx?.srcDir ?? join(here, "../src");

const r1 = (n) => Math.round(n * 10) / 10;
/** Closer to an edge than this and not on it: a block meant to stand on the edge that misses it by its padding. */
export const NEAR = 24;
/**
 * A row that starts or ends a few px inside an edge (more than tol, at most NEAR): the eye reads it as a missed line.
 * A row that ends in running words (ragged) wraps where its words wrap and is not held to the right edge.
 */
const nearMiss = (w, left, right, tol, where) => {
  const out = [];
  const inL = w.left - left;
  const inR = right - w.right;
  if (inL > tol && inL <= NEAR) out.push(`${where}row at y ${r1(w.top)} starts ${r1(inL)} px inside the left edge ${r1(left)} (${w.leftWhat})`);
  if (inR > tol && inR <= NEAR && !w.ragged) out.push(`${where}row at y ${r1(w.top)} ends ${r1(inR)} px inside the right edge ${r1(right)} (${w.rightWhat})`);
  return out;
};

/**
 * A row of repeated items side by side (cards, tiles, columns) that starts on the left edge and stops far (more than
 * NEAR) before the right one, without ending in running words: a fixed width grid that leaves the free width empty.
 * A short last row of a grid whose other rows reach the right edge (the same lane) is no such row, nor is a strip
 * that scrolls sideways, nor a grid with columns left over (fewer cards than columns), nor a label with its control or a heading with its help icon (not repeated).
 */
const shortRow = (w, rows, left, right, tol, where) => {
  const gap = right - w.right;
  if (!w.repeated || w.strip || w.open || w.ragged || Math.abs(w.left - left) > tol || gap <= NEAR) return [];
  if (w.lane != null && rows.some((o) => o !== w && o.lane === w.lane && o.right >= right - tol)) return [];
  return [`${where}row at y ${r1(w.top)}: ${w.count} blocks run ${r1(w.left)}..${r1(w.right)} (${w.leftWhat} .. ${w.rightWhat}) and stop ${r1(gap)} px before the right edge ${r1(right)}`];
};

const centred = (m, w, tol) => Math.abs(w.left - m.edges.left - (m.edges.right - w.right)) <= tol;
/**
 * A row that is one frame's preview shown whole, centred between the edges (af-frame, sized by the frame detail's own
 * height rule: a portrait device drawn to scale). A photo is no exception: it runs from edge to edge.
 */
const fittedPicture = (m, w, tol) => !!w.picture && centred(m, w, tol) && w.picture.kind === "af-frame";
/** A row that is one empty state's statement, centred between the edges: af-empty centres its words by design. */
const centredStatement = (m, w, tol) => !!w.statement && centred(m, w, tol);
/** The rows a fitted picture accepts: itself and the caption rows right under it on the same axis. */
const pictureRows = (m, tol) => {
  const out = new Set();
  let held = false;
  for (const w of m.rows ?? []) {
    const off = !(w.left <= m.edges.left + tol || w.right >= m.edges.right - tol);
    if (off && fittedPicture(m, w, tol)) held = true;
    else if (!(off && held && !w.picture && centred(m, w, tol))) held = false;
    if (off && held) out.add(w);
  }
  return out;
};

/** What the gate accepts on purpose, with its numbers, so a reader of results.json sees it. */
export function acceptedOf(m, tol = 1) {
  if (!m || m.edges.left === null) return [];
  const out = [];
  for (const w of pictureRows(m, tol)) {
    if (!w.picture) out.push(`caption under it, centred on the same axis: ${r1(w.left)}..${r1(w.right)} (${w.leftWhat})`);
    else out.push(`frame preview shown whole: ${r1(w.left)}..${r1(w.right)}, centred between the edges ${r1(m.edges.left)}..${r1(m.edges.right)}`);
  }
  for (const w of m.rows ?? [])
    if (centredStatement(m, w, tol) && !(w.left <= m.edges.left + tol || w.right >= m.edges.right - tol))
      out.push(`empty state statement, centred between the edges ${r1(m.edges.left)}..${r1(m.edges.right)}: ${r1(w.left)}..${r1(w.right)} (${w.leftWhat})`);
  for (const st of m.stages ?? []) if (st.bleeds) out.push(`studio stage: its ground runs ${r1(st.left)}..${r1(st.right)}, the picture fitted into its middle`);
  return out;
}

/**
 * The open sheet or dialog as a list of failures: its content keeps one inset from both panel sides (the rightmost
 * ink reaches the right content edge), nothing stands outside it, and every row of its blocks starts on the left
 * content edge or ends on the right one.
 */
export function checkSheet(m, tol = 1) {
  const sh = m?.sheet;
  if (!sh || !sh.edges) return [];
  const fails = [];
  const { left, right } = sh.edges;
  if (Math.abs(sh.right - right) > tol)
    fails.push(`sheet: the content starts ${r1(sh.inset)} px into the panel (${sh.leftWhat}) and ends ${r1(sh.panel.right - sh.right)} px before its edge (${sh.rightWhat})`);
  if (sh.footRight != null && Math.abs(sh.footRight - right) > tol) fails.push(`sheet: the footer's actions end at ${r1(sh.footRight)}, the right content edge is ${r1(right)}`);
  for (const o of sh.outside) fails.push(`sheet: outside its content edges ${r1(left)}..${r1(right)}: ${o.what} at ${r1(o.left)}..${r1(o.right)}`);
  const inner = { edges: sh.edges, rows: sh.rows };
  const accepted = pictureRows(inner, tol);
  for (const w of sh.rows) {
    if (accepted.has(w) || centredStatement(inner, w, tol)) continue;
    fails.push(...nearMiss(w, left, right, tol, "sheet: "), ...shortRow(w, sh.rows, left, right, tol, "sheet: "));
    if (w.left <= left + tol || w.right >= right - tol) continue;
    fails.push(`sheet: row at y ${r1(w.top)}: ${r1(w.left)}..${r1(w.right)} (${w.leftWhat} .. ${w.rightWhat}) stands on neither content edge ${r1(left)}..${r1(right)} (set by ${sh.leftWhat})`);
  }
  return fails;
}

/** The measured page as a list of failures. `m` comes from `inPage`. */
export function checkMeasured(m, tol = 1) {
  const fails = [];
  if (!m) return fails;
  const { left, right } = m.edges;
  if (left === null || right === null) return ["the app bar has no brand mark or no last icon to measure"];
  if (m.ink.count) {
    if (Math.abs(m.ink.left - left) > tol) fails.push(`leftmost ink at ${r1(m.ink.left)} (${m.ink.leftWhat}), the app bar edge is ${r1(left)}`);
    if (Math.abs(m.ink.right - right) > tol) fails.push(`rightmost ink at ${r1(m.ink.right)} (${m.ink.rightWhat}), the app bar edge is ${r1(right)}`);
  }
  for (const o of m.outside) fails.push(`outside the edges ${r1(left)}..${r1(right)}: ${o.what} at ${r1(o.left)}..${r1(o.right)}`);
  // every row of top-level blocks starts on the left edge or ends on the right edge; one floating in between is the
  // narrow centred column this gate exists for, unless it is a frame's preview drawn to scale; a row of several blocks
  // from the left edge runs up to the right one
  const accepted = pictureRows(m, tol);
  for (const w of m.rows ?? []) {
    if (accepted.has(w) || centredStatement(m, w, tol)) continue;
    fails.push(...nearMiss(w, left, right, tol, ""), ...shortRow(w, m.rows, left, right, tol, ""));
    if (w.left <= left + tol || w.right >= right - tol) continue;
    fails.push(`row at y ${r1(w.top)}: ${r1(w.left)}..${r1(w.right)} (${w.leftWhat} .. ${w.rightWhat}) stands on neither edge ${r1(left)}..${r1(right)}`);
  }
  for (const st of m.stages ?? []) if (!st.bleeds) fails.push(`studio stage at ${r1(st.left)}..${r1(st.right)} does not run from panel side to panel side`);
  fails.push(...checkSheet(m, tol));
  return fails;
}

const files = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : /\.(ts|css)$/.test(f) ? [join(dir, f)] : []));
/** The root boxes of a view: a width cap on one of them narrows the whole page. */
const PAGE_ROOT = /^(:host|\.page|\.column|\.wrap|\.view)$/;

/** The token relation in the source. Exported for the unit test. */
export function checkSource(ctx) {
  const src = srcDir(ctx);
  const fails = [];
  const tokens = readFileSync(join(src, "styles/tokens.css"), "utf8");
  if (!/--af-edge:\s*max\(var\(--af-gutter\)/.test(tokens)) fails.push("tokens.css: --af-edge is not derived from --af-gutter");
  const body = (path, selector) => cssRules(join(src, path)).find((r) => r.selector === selector)?.body ?? "";
  if (!/padding-inline: var\(--af-edge\)/.test(body("components/af-toolbar.ts", "header"))) fails.push("af-toolbar: the app bar does not pad with --af-edge");
  if (!/padding-inline: var\(--af-edge\)/.test(body("components/af-router-outlet-styles.ts", ".column"))) fails.push("af-router-outlet: the page column does not pad with --af-edge");
  for (const file of files(src)) {
    const name = file.slice(src.length + 1);
    if (readFileSync(file, "utf8").includes("--af-content-max")) fails.push(`${name}: narrows the content with --af-content-max`);
    if (!name.startsWith("views/") || !file.endsWith(".ts")) continue;
    for (const { selector, body: decl } of cssRules(file)) {
      const cap = /(?:^|; ?)max-width: ([^;]+)/.exec(decl)?.[1];
      // a reading measure (--af-measure, a text block's ~70ch) is the one width cap a block may keep
      if (cap && !/^(none|100%)$|--af-measure/.test(cap) && selector.split(",").some((part) => PAGE_ROOT.test(part.trim()))) fails.push(`${name}: ${selector} caps the page at max-width ${cap}`);
    }
  }
  return fails;
}
