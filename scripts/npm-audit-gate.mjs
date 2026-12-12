#!/usr/bin/env node
// Judges `npm audit --json` (read from stdin) against quality/npm-audit-allow.json: fails on every high or critical
// advisory that is not allowlisted or whose allowlist entry expired. npm audit itself has no ignore list.
//   (cd frontend && npm audit --json) | node scripts/npm-audit-gate.mjs [--allow <file>] [--today YYYY-MM-DD]
// Exit 0 clean, 1 advisories, 2 unreadable input (npm could not reach the registry: the caller decides).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const today = opt("--today") ?? new Date().toISOString().slice(0, 10);
const allowFile = opt("--allow") ?? join(fileURLToPath(import.meta.url), "../../quality/npm-audit-allow.json");

let report;
try {
  report = JSON.parse(readFileSync(0, "utf8"));
} catch {
  console.error("npm-audit-gate: no audit report on stdin");
  process.exit(2);
}
if (report.error || !report.vulnerabilities) {
  console.error(`npm-audit-gate: npm audit failed: ${report.error?.summary ?? "no vulnerabilities field"}`);
  process.exit(2);
}

const allow = new Map(JSON.parse(readFileSync(allowFile, "utf8")).allow.map((a) => [a.id, a]));
const seen = new Map();
for (const [pkg, v] of Object.entries(report.vulnerabilities)) {
  for (const via of v.via) {
    if (typeof via === "string" || !["high", "critical"].includes(via.severity)) continue;
    const id = String(via.url ?? via.source).split("/").pop();
    seen.set(id, { id, pkg, severity: via.severity, title: via.title });
  }
}
const problems = [];
const known = [];
for (const a of seen.values()) {
  const entry = allow.get(a.id);
  if (!entry) problems.push(`${a.severity} ${a.id} in ${a.pkg}: ${a.title}`);
  else if (entry.expires < today) problems.push(`${a.severity} ${a.id} in ${a.pkg}: allowlist entry expired on ${entry.expires}`);
  else known.push(`${a.id} (${a.pkg}, ${entry.reason})`);
}
if (known.length) console.log(`npm-audit-gate: known and allowlisted: ${known.join("; ")}`);
if (problems.length) {
  console.error(`npm-audit-gate: ${problems.length} advisory(ies)\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log("npm-audit-gate: ok");
