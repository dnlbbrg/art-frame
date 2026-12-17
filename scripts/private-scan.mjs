#!/usr/bin/env node
// Scans the repository for private data (frame serials, frame nicknames, room names, private image names).
//
//   node scripts/private-scan.mjs --staged | --tree | --history [--patterns <file>]
//
// --staged   the files in the index that differ from HEAD (pre-commit)
// --tree     every file of HEAD (pre-push)
// --history  every commit reachable from any ref (git log --all -p), one count per commit
//
// Patterns: one case-insensitive regex per line, # starts a comment. They come from --patterns, else
// $ARTFRAME_PRIVATE_PATTERNS, else ~/.config/art-frame-studio/private-patterns.txt. That file holds the private
// literals and never enters the repository. A missing pattern file is a warning (exit 0): the gate stays fail-open
// on a machine without it. File paths are scanned too, so a private image name in a file name is found.
//
// Output never contains the matched text or the pattern; a matching path is printed masked. One line
// "path:line: pattern N" per hit, or "<sha>: N hit(s)" per commit in history mode.
// Exit 0 clean (or no patterns), 1 hits, 2 usage or setup error.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const mode = ["--staged", "--tree", "--history"].filter((m) => args.includes(m));
const fail = (msg) => {
  console.error(`private-scan: ${msg}`);
  process.exit(2);
};
if (mode.length !== 1) fail("pass exactly one of --staged, --tree, --history");

const optIndex = args.indexOf("--patterns");
const patternFile =
  (optIndex >= 0 ? args[optIndex + 1] : null) ||
  process.env.ARTFRAME_PRIVATE_PATTERNS ||
  join(homedir(), ".config", "art-frame-studio", "private-patterns.txt");

if (!existsSync(patternFile)) {
  console.warn(`private-scan: WARNING no pattern file at ${patternFile}; private data is not checked`);
  process.exit(0);
}

function readPatterns(text) {
  return text
    .split("\n")
    .map((line, i) => [line.trim(), i + 1])
    .filter(([line]) => line && !line.startsWith("#"))
    .map(([src, n]) => {
      try {
        return { n, re: new RegExp(src, "i") };
      } catch {
        return fail(`invalid regex on line ${n} of the pattern file`);
      }
    });
}

const patterns = readPatterns(readFileSync(patternFile, "utf8"));
if (!patterns.length) {
  console.warn("private-scan: WARNING the pattern file has no patterns; private data is not checked");
  process.exit(0);
}

// Hooks export GIT_DIR and friends; the scan must read the repository of the working directory.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_")));
const git = (...a) => execFileSync("git", a, { env, maxBuffer: 1 << 30 });

const isBinary = (buf) => buf.subarray(0, 8000).includes(0);
const hits = [];
// The export gate and its test spell out what they refuse. Each such line carries the marker; elsewhere it counts for nothing.
const EXAMPLE_FILES = new Set(["scripts/export-public.sh", "tests/test_export_public.py"]);
const EXAMPLE = "# private-scan: example";
const scanLines = (label, text) => {
  text.split("\n").forEach((line, i) => {
    if (EXAMPLE_FILES.has(label) && line.trimEnd().endsWith(EXAMPLE)) return;
    for (const p of patterns) if (p.re.test(line)) hits.push(`${mask(label)}:${i + 1}: pattern ${p.n}`);
  });
};
// A path that matches a pattern is printed with the match masked, so the report never repeats the private text.
const mask = (path) => patterns.reduce((out, p) => out.replace(new RegExp(p.re.source, "gi"), "***"), path);
const scanPath = (path) => {
  for (const p of patterns) if (p.re.test(path)) hits.push(`${mask(path)}: file name matches pattern ${p.n}`);
};

// Reads many blobs with one git process: `git cat-file --batch` answers "<sha> <type> <size>\n<bytes>\n".
function readBlobs(specs) {
  if (!specs.length) return [];
  const out = execFileSync("git", ["cat-file", "--batch"], { env, input: specs.join("\n") + "\n", maxBuffer: 1 << 30 });
  const blobs = [];
  let pos = 0;
  for (let i = 0; i < specs.length; i++) {
    const nl = out.indexOf(10, pos);
    const header = out.toString("utf8", pos, nl);
    pos = nl + 1;
    if (header.endsWith(" missing")) {
      blobs.push(null);
      continue;
    }
    const size = Number(header.split(" ")[2]);
    blobs.push(out.subarray(pos, pos + size));
    pos += size + 1;
  }
  return blobs;
}

if (mode[0] === "--history") {
  // One pass over every patch; each commit is reported as a count, never with the lines.
  const log = git("log", "--all", "-p", "--no-color", "--no-ext-diff", "--format=%x00commit %H").toString("utf8");
  let total = 0;
  for (const chunk of log.split("\0commit ").filter(Boolean)) {
    const sha = chunk.slice(0, 40);
    let count = 0;
    for (const line of chunk.split("\n")) for (const p of patterns) if (p.re.test(line)) count++;
    if (count) {
      console.log(`${sha.slice(0, 12)}: ${count} hit(s)`);
      total += count;
    }
  }
  console.log(total ? `private-scan: ${total} hit(s) in history` : "private-scan: history clean");
  process.exit(total ? 1 : 0);
}

let entries; // [path, blob spec]
if (mode[0] === "--staged") {
  const names = git("diff", "--cached", "--name-only", "-z", "--diff-filter=ACMR").toString().split("\0").filter(Boolean);
  entries = names.map((p) => [p, `:${p}`]);
} else {
  const tree = git("ls-tree", "-r", "-z", "HEAD").toString().split("\0").filter(Boolean);
  entries = tree
    .map((line) => line.split("\t"))
    .filter(([meta]) => meta.split(" ")[1] === "blob")
    .map(([meta, path]) => [path, meta.split(" ")[2]]);
}
const blobs = readBlobs(entries.map(([, spec]) => spec));
entries.forEach(([path], i) => {
  scanPath(path);
  const buf = blobs[i];
  if (buf && !isBinary(buf)) scanLines(path, buf.toString("utf8"));
});
for (const h of hits) console.log(h);
console.log(hits.length ? `private-scan: ${hits.length} hit(s)` : `private-scan: clean (${entries.length} files)`);
process.exit(hits.length ? 1 : 0);
