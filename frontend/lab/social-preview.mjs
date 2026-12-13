#!/usr/bin/env node
/**
 * Renders the social preview of the repository: docs/images/social-preview.png, PNG, exactly 1280 x 640, under 1 MB.
 *
 *   node lab/social-preview.mjs [--out <file>]
 *
 * Puts docs/images/wall.png (a README shot, render it first with lab/readme-shots.mjs) into a window next to the
 * title and a German subline, composed in HTML, screenshots it at 1280 x 640, strips PNG text chunks and checks size
 * and dimensions (exit 1 otherwise). Uses the installed Roboto (the face of the panel inside Home Assistant) and falls
 * back to the system sans. Needs no Home Assistant.
 *
 * GitHub has no API for the social preview: upload the file in Settings, General, Social preview.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(here, "../..");
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] ?? "1"]] : acc), []));

export const WIDTH = 1280;
export const HEIGHT = 640;
export const MAX_BYTES = 1_000_000;
// the words on the preview (on screen text, German like the guides on alles-automatisch.de)
export const TITLE = "Art Frame Studio";
export const SUBLINE = "Eigene Bilder, Diashows und deine Wand für den SwitchBot AI Art Frame in Home Assistant.";
const ACCENT = "#b21318"; // --_ink-red in frontend/src/styles/tokens.css
const TEXT_CHUNKS = new Set(["tEXt", "zTXt", "iTXt"]);

/** The PNG without its text chunks. */
export function stripTextChunks(png) {
  const parts = [png.subarray(0, 8)];
  for (let p = 8; p + 12 <= png.length;) {
    const len = png.readUInt32BE(p);
    const type = png.toString("latin1", p + 4, p + 8);
    if (!TEXT_CHUNKS.has(type)) parts.push(png.subarray(p, p + 12 + len));
    p += 12 + len;
  }
  return Buffer.concat(parts);
}

/** The problems of a finished preview: not a PNG, wrong size, 1 MB or more. */
export function previewProblems(png) {
  if (png.length < 33 || png.toString("latin1", 1, 4) !== "PNG") return ["not a PNG"];
  const problems = [];
  const w = png.readUInt32BE(16);
  const h = png.readUInt32BE(20);
  if (w !== WIDTH || h !== HEIGHT) problems.push(`${w} x ${h}, want ${WIDTH} x ${HEIGHT}`);
  if (png.length >= MAX_BYTES) problems.push(`${png.length} bytes, not under 1 MB`);
  return problems;
}

const page = (shot) => `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:${WIDTH}px;height:${HEIGHT}px;background:#f3f3f3;font-family:Roboto,-apple-system,"Segoe UI",system-ui,sans-serif;color:#141414;position:relative;overflow:hidden}
.bar{position:absolute;left:56px;top:178px;width:72px;height:8px;background:${ACCENT}}
h1{position:absolute;left:56px;top:206px;width:400px;font-size:62px;font-weight:700;line-height:1.04;letter-spacing:-.015em}
p{position:absolute;left:56px;top:372px;width:372px;font-size:24px;line-height:1.35;color:#4a4a4a}
.window{position:absolute;left:472px;top:92px;width:760px;height:475px;border-radius:14px;overflow:hidden;background:#fff;box-shadow:0 1px 0 rgba(0,0,0,.06),0 18px 44px rgba(0,0,0,.18)}
.window img{display:block;width:760px;height:475px}
</style><div class="bar"></div><h1>${TITLE}</h1><p>${SUBLINE.replace("Home Assistant", "Home&nbsp;Assistant").replace("AI Art Frame", "AI&nbsp;Art&nbsp;Frame")}</p>
<div class="window"><img alt="" src="data:image/png;base64,${shot.toString("base64")}"></div>`;

async function main() {
  const out = resolve(args.out ?? join(root, "docs/images/social-preview.png"));
  const source = join(root, "docs/images/wall.png");
  if (!existsSync(source)) {
    console.error(`${source} is missing: render it first (lab/readme-shots.mjs)`);
    process.exit(1);
  }
  const browser = await chromium.launch({ headless: true });
  try {
    const compose = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
    await compose.setContent(page(readFileSync(source)));
    await compose.evaluate(() => document.fonts.ready);
    const png = stripTextChunks(await compose.screenshot());
    const problems = previewProblems(png);
    if (problems.length) {
      console.error(`social preview: ${problems.join("; ")}`);
      process.exit(1);
    }
    writeFileSync(out, png);
    console.log(`${out} (${png.length} bytes)`);
  } finally {
    await browser.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
