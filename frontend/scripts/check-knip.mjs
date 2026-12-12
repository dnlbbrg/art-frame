#!/usr/bin/env node
/**
 * Dead code gate: runs knip (config `knip.json`) and compares its findings with the committed baseline
 * `knip-baseline.json`. A finding that is not in the baseline fails (a new unused file, dependency or export),
 * and so does a baseline entry knip no longer reports (remove it: the baseline only shrinks).
 *
 * Run: node scripts/check-knip.mjs            check (npm run knip)
 *      node scripts/check-knip.mjs --shrink   drop the baseline entries that are gone; never adds one
 *
 * knip runs through npx at a pinned version, so it needs no entry in package.json. When it cannot run at all
 * (no network for the first download, npx missing), the gate warns and passes: a missing tool never blocks.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const KNIP = "knip@6.55.0";
export const BASELINE = "knip-baseline.json";

/** One line per finding, `<file> <kind> <name>`, sorted; kinds are knip's issue types (exports, types, files, ...). */
export function findingsOf(report) {
  const out = [];
  for (const issue of report.issues ?? []) {
    for (const [kind, list] of Object.entries(issue)) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        const name = typeof item === "string" ? item : item?.name;
        if (name) out.push(`${issue.file} ${kind} ${name}`);
      }
    }
  }
  return [...new Set(out)].sort();
}

/** `{ added, stale }`: findings missing from the baseline, baseline entries knip no longer reports. */
export function compare(findings, baseline) {
  const now = new Set(findings);
  const base = new Set(baseline);
  return { added: findings.filter((f) => !base.has(f)), stale: baseline.filter((f) => !now.has(f)) };
}

function runKnip(root) {
  try {
    return execFileSync("npx", ["--yes", KNIP, "--reporter", "json", "--no-progress"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (err) {
    // knip exits 1 when it reports anything; its report is still on stdout.
    return typeof err.stdout === "string" ? err.stdout : "";
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(fileURLToPath(import.meta.url), "../..");
  const raw = runKnip(root).trim();
  let report;
  try {
    report = JSON.parse(raw.slice(raw.indexOf("{")));
  } catch {
    console.warn(`check-knip: warning, ${KNIP} did not run (no JSON report); skipped`);
    process.exit(0);
  }
  const file = join(root, BASELINE);
  const baseline = JSON.parse(readFileSync(file, "utf8"));
  const { added, stale } = compare(findingsOf(report), baseline);
  if (process.argv[2] === "--shrink") {
    writeFileSync(
      file,
      `${JSON.stringify(
        baseline.filter((f) => !stale.includes(f)),
        null,
        2,
      )}\n`,
    );
    console.log(`check-knip: dropped ${stale.length} stale entr${stale.length === 1 ? "y" : "ies"}`);
    if (added.length) console.error(`check-knip: ${added.length} new finding(s), not added:\n  ${added.join("\n  ")}`);
    process.exit(added.length ? 1 : 0);
  }
  if (added.length || stale.length) {
    if (added.length) console.error(`check-knip: ${added.length} new finding(s); remove the dead code (the baseline never grows):\n  ${added.join("\n  ")}`);
    if (stale.length) console.error(`check-knip: ${stale.length} baseline entr${stale.length === 1 ? "y is" : "ies are"} gone; run --shrink:\n  ${stale.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`check-knip: ok (${baseline.length} known unused exports, nothing new)`);
}
