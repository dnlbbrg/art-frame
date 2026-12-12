#!/usr/bin/env node
/**
 * Bundle and dependency budget. Reads the committed panel in custom_components/artframe_studio/frontend/ (no build needed) and the budgets in
 * quality/budgets.json, and fails when
 *   - the entry chunk (the one artframe-studio.js imports) is above its gzip budget,
 *   - any other .js file is above the per-chunk gzip budget,
 *   - all .js files together are above the raw total budget,
 *   - frontend/package-lock.json has more runtime (non-dev) packages than budgeted,
 *   - manifest.json lists more Python requirements than budgeted.
 * gzip is what a browser downloads, so it is the measure per file; the raw total guards the disk footprint.
 * Raise a budget only with a measured reason in the commit body, never to make a build pass.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** gzip size as the budgets measure it (zlib level 9). */
export const gzipSize = (buf) => gzipSync(buf, { level: 9 }).length;

/**
 * @param {{ name: string, raw: number, gzip: number }[]} files every .js file, names relative to the bundle folder
 * @param {string} entry name of the entry chunk
 * @param {{ entry_gzip: { budget: number }, chunk_gzip: { budget: number }, total_raw: { budget: number } }} bundle
 * @returns {string[]} one message per violation
 */
export function findProblems(files, entry, bundle) {
  const problems = [];
  if (!files.some((f) => f.name === entry)) problems.push(`entry chunk ${entry} not found in the bundle`);
  for (const f of files) {
    const isEntry = f.name === entry;
    const budget = isEntry ? bundle.entry_gzip.budget : bundle.chunk_gzip.budget;
    if (f.gzip > budget) problems.push(`${f.name}: ${f.gzip} bytes gzip, budget ${budget}${isEntry ? " (entry chunk)" : ""}`);
  }
  const total = files.reduce((sum, f) => sum + f.raw, 0);
  if (total > bundle.total_raw.budget) problems.push(`bundle total: ${total} bytes raw, budget ${bundle.total_raw.budget}`);
  return problems;
}

/** Strings that only the demo photographs (lab/demo) carry: the shipped bundle must hold none of them. */
export const DEMO_MARKERS = ["artframe_studio_static/demo", "Daniel Boberg", "Geranien vor dem Restaurant", "lab/demo"];

/** @param {{ name: string, text: string }[]} files @returns {string[]} one message per file that names a demo photograph */
export function findDemoLeaks(files) {
  return files.flatMap((f) => DEMO_MARKERS.filter((m) => f.text.includes(m)).map((m) => `${f.name}: names a demo photograph ("${m}")`));
}

/** Runtime packages: every package of the lockfile that is not marked dev (the root entry "" excluded). */
export function countRuntimePackages(lock) {
  return Object.entries(lock.packages ?? {}).filter(([path, info]) => path !== "" && !info.dev && !info.devOptional).length;
}

/**
 * @param {{ frontend: number, python: number }} counts
 * @param {{ runtime_packages_frontend: { budget: number }, runtime_packages_python: { budget: number } }} budgets
 */
export function findDependencyProblems(counts, budgets) {
  const problems = [];
  const fe = budgets.runtime_packages_frontend.budget;
  const py = budgets.runtime_packages_python.budget;
  if (counts.frontend > fe) problems.push(`frontend runtime packages: ${counts.frontend}, budget ${fe} (a new runtime dependency needs a budget change with a reason)`);
  if (counts.python > py) problems.push(`manifest.json requirements: ${counts.python}, budget ${py} (Home Assistant installs them on every user's machine)`);
  return problems;
}

function listJs(dir, prefix = "") {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listJs(path, `${prefix}${name}/`);
    if (!name.endsWith(".js")) return [];
    const buf = readFileSync(path);
    return [{ name: `${prefix}${name}`, raw: buf.length, gzip: gzipSize(buf) }];
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(fileURLToPath(import.meta.url), "../../..");
  const dir = join(root, "custom_components/artframe_studio/frontend");
  if (!existsSync(join(dir, "artframe-studio.js"))) {
    console.error(`check-bundle: no bundle in ${dir}; run npm run build first`);
    process.exit(1);
  }
  const budgets = JSON.parse(readFileSync(join(root, "quality/budgets.json"), "utf8"));
  const entry = /["']\.\/(chunks\/[\w.-]+\.js)["']/.exec(readFileSync(join(dir, "artframe-studio.js"), "utf8"))?.[1] ?? "chunks/main.js";
  const files = listJs(dir);
  const counts = {
    frontend: countRuntimePackages(JSON.parse(readFileSync(join(root, "frontend/package-lock.json"), "utf8"))),
    python: (JSON.parse(readFileSync(join(root, "custom_components/artframe_studio/manifest.json"), "utf8")).requirements ?? []).length,
  };
  const texts = files.map((f) => ({ name: f.name, text: readFileSync(join(dir, f.name), "utf8") }));
  const problems = [...findProblems(files, entry, budgets.bundle), ...findDependencyProblems(counts, budgets), ...findDemoLeaks(texts)];
  if (problems.length) {
    console.error(`check-bundle: ${problems.length} problem(s)\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  const entryGzip = files.find((f) => f.name === entry)?.gzip;
  console.log(
    `check-bundle: ok (${files.length} files, ${files.reduce((s, f) => s + f.raw, 0)} bytes raw, entry ${entryGzip} bytes gzip, ` +
      `${counts.frontend} runtime packages, ${counts.python} Python requirements)`,
  );
}
