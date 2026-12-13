#!/usr/bin/env node
/**
 * Renders the video cards of the README: one WebP per video in docs/images/, the YouTube thumbnail with its length on
 * top and a dark band below with the channel, the title and a play mark. Corners are rounded and transparent so the
 * card sits on GitHub's light and dark page alike. Uses the installed Roboto (the face of the panel inside Home
 * Assistant) and falls back to the system sans, like lab/social-preview.mjs.
 *
 *   node lab/video-cards.mjs [--only <videoId>] [--out <dir>]
 *
 * Fetches the thumbnail from i.ytimg.com (maxresdefault, else hqdefault), composes it in headless Chromium, encodes
 * WebP in the page and checks the size (under 1 MB). Needs no Home Assistant, shows nothing private.
 *
 * Order: the newest video about Art Frame Studio itself comes first, as the large card at the top of the Videos section
 * (owner, 13.12.2026); the frame test video moves below it.
 * A new video: add one line to VIDEOS (id, file, seconds as YouTube reports them in "lengthSeconds", the title exactly
 * as on YouTube), run this, then add one card block to the Videos section of the README (copy the one there).
 */
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = fileURLToPath(new URL(".", import.meta.url));
const root = resolve(here, "../..");
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] ?? "1"]] : acc), []));

export const WIDTH = 1200;
export const THUMB_HEIGHT = 675;
export const MAX_BYTES = 1_000_000;
export const CHANNEL = "Alles Automatisch";
const ACCENT = "#b21318"; // --_ink-red in frontend/src/styles/tokens.css
// the videos about Art Frame Studio on the Alles Automatisch channel; titles as on YouTube (German)
export const VIDEOS = [
  { id: "YG9j3th_D0k", file: "video-art-frame-studio.webp", seconds: 1602, title: "E-Ink Bilderrahmen automatisch: SwitchBot Art Frame in Home Assistant" },
  { id: "rNkDUXucO5I", file: "video-art-frame-test.webp", seconds: 823, title: "SwitchBot KI Art Frame im Test: E-Ink Bilderrahmen mit Home Assistant" },
];

/** 854 -> "14:14", 3725 -> "1:02:05". */
export function duration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** The problems of a finished card: not a WebP, 1 MB or more. */
export function cardProblems(buf) {
  if (buf.length < 12 || buf.toString("latin1", 0, 4) !== "RIFF" || buf.toString("latin1", 8, 12) !== "WEBP") return ["not a WebP"];
  return buf.length >= MAX_BYTES ? [`${buf.length} bytes, not under 1 MB`] : [];
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// a hyphenated word such as "E-Ink" stays on one line
const nowrapHyphens = (html) => html.replace(/\S+-\S+/g, (w) => `<span style="white-space:nowrap">${w}</span>`);

export const cardHtml = (thumb, video) => `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
html,body{background:transparent}
.card{width:${WIDTH}px;border-radius:28px;overflow:hidden;background:#141414;font-family:Roboto,-apple-system,"Segoe UI",system-ui,sans-serif;color:#f3f3f3}
.thumb{position:relative;width:${WIDTH}px;height:${THUMB_HEIGHT}px}
.thumb img{display:block;width:100%;height:100%;object-fit:cover}
.len{position:absolute;right:24px;bottom:22px;padding:7px 14px 8px;border-radius:10px;background:rgba(20,20,20,.86);font-size:30px;font-weight:600;font-variant-numeric:tabular-nums}
.band{display:flex;align-items:center;gap:36px;padding:34px 44px 40px}
.text{flex:1;min-width:0}
.kicker{display:flex;align-items:center;gap:14px;font-size:22px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#b5b5b5}
.kicker i{display:block;width:40px;height:6px;background:${ACCENT}}
h1{margin-top:14px;font-size:46px;font-weight:700;line-height:1.1;letter-spacing:-.015em;text-wrap:balance}
.play{flex:none;display:grid;place-items:center;width:112px;height:112px;border-radius:50%;background:${ACCENT}}
.play svg{display:block;width:44px;height:44px;margin-left:8px}
</style><div class="card"><div class="thumb"><img alt="" src="data:image/jpeg;base64,${thumb.toString("base64")}"><span class="len">${duration(video.seconds)}</span></div>
<div class="band"><div class="text"><div class="kicker"><i></i>${esc(CHANNEL)} · YouTube · Deutsch</div><h1>${nowrapHyphens(esc(video.title))}</h1></div>
<div class="play"><svg viewBox="0 0 10 12"><path d="M0 0v12l10-6z" fill="#fff"/></svg></div></div></div>`;

async function thumbnail(id) {
  for (const name of ["maxresdefault", "hqdefault"]) {
    const res = await fetch(`https://i.ytimg.com/vi/${id}/${name}.jpg`);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
  }
  throw new Error(`${id}: no thumbnail on i.ytimg.com`);
}

async function main() {
  const outDir = resolve(args.out ?? join(root, "docs/images"));
  const videos = VIDEOS.filter((v) => !args.only || v.id === args.only);
  if (!videos.length) {
    console.error(`no video ${args.only}`);
    process.exit(2);
  }
  let failed = false;
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: 1000 } });
    for (const v of videos) {
      await page.setContent(cardHtml(await thumbnail(v.id), v));
      await page.evaluate(() => document.fonts.ready);
      const png = await page.locator(".card").screenshot({ omitBackground: true });
      // WebP keeps the photo small and the rounded corners transparent; Chromium encodes it from a canvas
      const b64 = await page.evaluate(
        async (src) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width;
          c.height = img.height;
          c.getContext("2d").drawImage(img, 0, 0);
          return c.toDataURL("image/webp", 0.86).split(",")[1];
        },
        `data:image/png;base64,${png.toString("base64")}`,
      );
      const webp = Buffer.from(b64, "base64");
      const problems = cardProblems(webp);
      if (problems.length) {
        console.error(`${v.file}: ${problems.join("; ")}`);
        failed = true;
        continue;
      }
      const out = join(outDir, v.file);
      writeFileSync(out, webp);
      console.log(`${out} (${webp.length} bytes)`);
    }
  } finally {
    await browser.close();
  }
  if (failed) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
