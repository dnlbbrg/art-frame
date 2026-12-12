#!/usr/bin/env node
/**
 * File size ratchet (A8). Every hand-written source file over 400 lines is listed in quality/size-ratchet.json with
 * its line count. The check fails when a listed file grows or an unlisted file crosses 400 lines; split it instead.
 *
 *   node frontend/scripts/check-size.mjs            check
 *   node frontend/scripts/check-size.mjs --update   record shrunk files (lower counts, drop files under the limit);
 *                                                   refuses while any file grew
 *   node frontend/scripts/check-size.mjs --baseline rewrite the list from the current tree (only with a reason in
 *                                                   the commit body)
 *
 * Source files: tracked or new, not ignored, ending in .ts .mjs .js .py .sh .css .html, outside the committed bundle
 * and docs/. Lockfiles, JSON, images and snapshots are data, not source.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const LIMIT = 400;
const SOURCE = /\.(ts|mjs|js|py|sh|css|html)$/;
const EXCLUDED = /^(custom_components\/artframe_studio\/frontend\/|docs\/)/;

/** Line count as editors show it (a final newline does not start another line). */
export const countLines = (text) => text.split("\n").length - (text.endsWith("\n") ? 1 : 0);

/** @param {string} path repository-relative path */
export const isSource = (path) => SOURCE.test(path) && !EXCLUDED.test(path);

/**
 * @param {Record<string, number>} current line count of every source file
 * @param {Record<string, number>} listed the ratchet
 * @returns {string[]} one message per violation
 */
export function findSizeProblems(current, listed, limit = LIMIT) {
  const problems = [];
  for (const [path, lines] of Object.entries(current)) {
    if (path in listed) {
      if (lines > listed[path]) problems.push(`${path}: ${lines} lines, ratchet ${listed[path]} (grew by ${lines - listed[path]}; split it)`);
    } else if (lines > limit) {
      problems.push(`${path}: ${lines} lines, new over ${limit} (split it)`);
    }
  }
  return problems;
}

/** The ratchet after shrinking: lower counts, files now at or under the limit or gone are dropped. */
export function shrink(current, listed, limit = LIMIT) {
  return Object.fromEntries(
    Object.entries(listed)
      .filter(([path]) => path in current && current[path] > limit)
      .map(([path, lines]) => [path, Math.min(lines, current[path])])
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

/** Files over the limit, as a fresh ratchet. */
export function baseline(current, limit = LIMIT) {
  return Object.fromEntries(
    Object.entries(current)
      .filter(([, lines]) => lines > limit)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(fileURLToPath(import.meta.url), "../../..");
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
  const paths = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, env })
    .toString()
    .split("\0")
    .filter((p) => p && isSource(p));
  const current = {};
  for (const path of new Set(paths)) {
    try {
      current[path] = countLines(readFileSync(join(root, path), "utf8"));
    } catch {
      // deleted in the working tree but still in the index
    }
  }
  const ratchetFile = join(root, "quality/size-ratchet.json");
  const ratchet = JSON.parse(readFileSync(ratchetFile, "utf8"));
  const write = (files) => writeFileSync(ratchetFile, `${JSON.stringify({ ...ratchet, files }, null, 2)}\n`);
  const args = process.argv.slice(2);

  if (args.includes("--baseline")) {
    write(baseline(current, ratchet.limit));
    console.log(`check-size: baseline written (${Object.keys(baseline(current, ratchet.limit)).length} files)`);
    process.exit(0);
  }
  const problems = findSizeProblems(current, ratchet.files, ratchet.limit);
  if (args.includes("--update")) {
    if (problems.length) {
      console.error(`check-size: not updated, ${problems.length} file(s) grew or crossed the limit\n  ${problems.join("\n  ")}`);
      process.exit(1);
    }
    write(shrink(current, ratchet.files, ratchet.limit));
    console.log("check-size: ratchet updated");
    process.exit(0);
  }
  if (problems.length) {
    console.error(`check-size: ${problems.length} problem(s)\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  const shrunk = Object.entries(ratchet.files).filter(([p, n]) => (current[p] ?? 0) < n).length;
  console.log(`check-size: ok (${Object.keys(current).length} source files, ${Object.keys(ratchet.files).length} over ${ratchet.limit} lines${shrunk ? `, ${shrunk} shrunk: run --update` : ""})`);
}
