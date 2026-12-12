#!/usr/bin/env node
// Every [[allowlists]] entry of .gitleaks.toml carries "# reason:", "# owner:" and "# expires: YYYY-MM-DD".
// Fails when one is missing or an expiry is past, so a waived finding is looked at again.
// Usage: node scripts/check-allowlist-expiry.mjs [config] [--today YYYY-MM-DD]
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const todayIndex = args.indexOf("--today");
const today = todayIndex >= 0 ? args[todayIndex + 1] : new Date().toISOString().slice(0, 10);
const file = args.find((a, i) => !a.startsWith("--") && i !== todayIndex + 1) ?? ".gitleaks.toml";

const blocks = readFileSync(file, "utf8").split(/^\[\[allowlists\]\]\s*$/m).slice(1);
const problems = [];
blocks.forEach((block, i) => {
  const field = (name) => new RegExp(`^#\\s*${name}:\\s*(\\S.*)$`, "m").exec(block)?.[1].trim();
  for (const name of ["reason", "owner", "expires"]) if (!field(name)) problems.push(`allowlist ${i + 1}: no "# ${name}:" line`);
  const expires = field("expires");
  if (expires && !/^\d{4}-\d{2}-\d{2}$/.test(expires)) problems.push(`allowlist ${i + 1}: expiry "${expires}" is not YYYY-MM-DD`);
  else if (expires && expires < today) problems.push(`allowlist ${i + 1}: expired on ${expires}; review the finding and renew or remove`);
});
if (problems.length) {
  console.error(`check-allowlist-expiry: ${problems.length} problem(s)\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`check-allowlist-expiry: ok (${blocks.length} allowlists)`);
