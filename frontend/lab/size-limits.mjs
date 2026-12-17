#!/usr/bin/env node
/**
 * Lab for file size: what the browser can do with the pictures `shrink.ts` must handle.
 * Synthetic fixtures (a 100 MP JPEG, a 40 MB PNG, a HEIC, an 80 MP JPEG) are served from a local server.
 * A page bundles the real `src/data/shrink.ts`, runs it on every fixture, probes `createImageBitmap` and
 * canvas areas (including an 8000 x 8000 target), and posts one JSON report back. Playwright drives
 * Chromium, Firefox and WebKit; `--ios <simulator name>` opens the same page in Safari in the iOS Simulator
 * (one simulator run at a time on the machine).
 *
 *   node lab/size-limits.mjs --out <dir> [--engines chromium,firefox,webkit] [--ios "iPhone 16 Pro"]
 *
 * Needs python3 with Pillow and numpy (fixtures) and macOS `sips` (the HEIC sample). Writes
 * `<out>/size-limits-<engine>.json` and `<out>/size-limits-fixtures.txt`; the fixtures stay in `<out>/fixtures` (delete them after).
 */
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { chromium, firefox, webkit } from "playwright";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);
const out = resolve(args.out ?? ".lab-out/size-limits");
const engines = (args.engines ?? "chromium,firefox,webkit").split(",").filter((e) => ["chromium", "firefox", "webkit"].includes(e));
const PORT = Number(args.port ?? 5441);
const fixtures = join(out, "fixtures");
mkdirSync(fixtures, { recursive: true });

const FIXTURE_PY = `
import os, sys
import numpy as np
from PIL import Image
d = sys.argv[1]
rng = np.random.default_rng(7)
def tiled(w, h):
    tile = rng.integers(0, 256, (512, 512, 3), dtype=np.uint8)
    return np.tile(tile, (-(-h // 512), -(-w // 512), 1))[:h, :w]
Image.fromarray(tiled(10000, 10000)).save(os.path.join(d, "jpeg-100mp.jpg"), "JPEG", quality=40)
Image.fromarray(tiled(10000, 8000)).save(os.path.join(d, "jpeg-80mp.jpg"), "JPEG", quality=40)
Image.fromarray(rng.integers(0, 256, (3500, 4200, 3), dtype=np.uint8)).save(os.path.join(d, "png-40mb.png"), "PNG", compress_level=1)
Image.fromarray(tiled(4000, 3000)).save(os.path.join(d, "heic-source.jpg"), "JPEG", quality=85)
Image.fromarray(tiled(1600, 1200)).save(os.path.join(d, "jpeg-small.jpg"), "JPEG", quality=85)
`;
if (!existsSync(join(fixtures, "png-40mb.png"))) {
  execFileSync("python3", ["-I", "-c", FIXTURE_PY, fixtures]);
  execFileSync("sips", ["-s", "format", "heic", join(fixtures, "heic-source.jpg"), "--out", join(fixtures, "sample.heic")], { stdio: "ignore" });
}
writeFileSync(
  join(out, "size-limits-fixtures.txt"),
  readdirSync(fixtures)
    .map((f) => `${f}\t${statSync(join(fixtures, f)).size} bytes`)
    .join("\n") + "\n",
);

// the real shrink module, bundled for the page
const entry = `import { shrink, browserDeps, targetSize, SHRINK_MAX_PIXELS } from ${JSON.stringify(resolve("src/data/shrink.ts"))};
window.__lab = { shrink, browserDeps, targetSize, SHRINK_MAX_PIXELS };`;
const { outputFiles } = await build({ stdin: { contents: entry, resolveDir: resolve("."), loader: "ts" }, bundle: true, format: "iife", write: false, target: "es2022" });
const script = outputFiles[0].text;

const PAGE = `<!doctype html><meta charset="utf-8"><title>size limits</title><body>running<script>${script}</script><script>
const { shrink, browserDeps, SHRINK_MAX_PIXELS } = window.__lab;
const FILES = [["jpeg-100mp.jpg","image/jpeg"],["jpeg-80mp.jpg","image/jpeg"],["png-40mb.png","image/png"],["sample.heic","image/heic"],["jpeg-small.jpg","image/jpeg"]];
const msg = (e) => String((e && (e.code || e.name)) || "error") + ": " + String((e && e.message) || e).slice(0, 120);
async function timed(fn) { const t = performance.now(); try { return { ok: true, ...(await fn()), ms: Math.round(performance.now() - t) }; } catch (e) { return { ok: false, error: msg(e), ms: Math.round(performance.now() - t) }; } }
async function canvasProbe(w, h) {
  // draws a mark in the far corner and reads it back: a canvas over the area limit comes back blank or throws
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); if (!g) return { usable: false, why: "no context" };
  g.fillStyle = "#f00"; g.fillRect(w - 4, h - 4, 4, 4);
  const px = g.getImageData(w - 2, h - 2, 1, 1).data;
  return { usable: px[0] === 255 && px[3] === 255, mp: Math.round((w * h) / 1e5) / 10 };
}
(async () => {
  const report = { ua: navigator.userAgent, shrink: {}, bitmap: {}, canvas: {}, target8000: null };
  for (const [name, type] of FILES) {
    const blob = await (await fetch("/fixtures/" + name)).blob();
    const file = new File([blob], name, { type });
    report.shrink[name] = await timed(async () => { const r = await shrink(file, browserDeps); return { inBytes: file.size, outBytes: r.file.size, outW: r.size[0], outH: r.size[1], outMp: Math.round((r.size[0] * r.size[1]) / 1e5) / 10 }; });
    report.bitmap[name] = await timed(async () => { const b = await createImageBitmap(file); const r = { w: b.width, h: b.height }; b.close(); return r; });
  }
  // the 8000 x 8000 canvas target: the encode step with a target above the 16 MP the module itself ever asks for
  report.target8000 = await timed(async () => {
    const small = await createImageBitmap(await (await fetch("/fixtures/jpeg-small.jpg")).blob());
    const blob = await browserDeps.encode(small, [8000, 8000], 0.92); small.close();
    return { outBytes: blob.size, type: blob.type };
  });
  for (const [w, h] of [[4096, 4096], [4000, 4000], [4472, 4472], [4096, 4097 * 1], [5792, 2896], [8000, 8000], [16384, 1024], [1024, 16384]]) {
    report.canvas[w + "x" + h] = await timed(() => canvasProbe(w, h));
  }
  report.maxPixels = SHRINK_MAX_PIXELS;
  await fetch("/report", { method: "POST", body: JSON.stringify(report) });
  document.body.textContent = "done";
})().catch((e) => fetch("/report", { method: "POST", body: JSON.stringify({ fatal: msg(e), ua: navigator.userAgent }) }));
</script>`;

let onReport = () => {};
const server = createServer((req, res) => {
  if (req.method === "POST" && req.url === "/report") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.writeHead(204).end();
      onReport(JSON.parse(body));
    });
    return;
  }
  if (req.url?.startsWith("/fixtures/")) {
    const file = join(fixtures, decodeURIComponent(req.url.slice(10)));
    if (!file.startsWith(fixtures) || !existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, { "content-length": statSync(file).size });
    return void createReadStream(file).pipe(res);
  }
  res.writeHead(200, { "content-type": "text/html" }).end(PAGE);
});
await new Promise((ok) => server.listen(PORT, "127.0.0.1", ok));
const nextReport = (ms) =>
  new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new Error("no report in time")), ms);
    onReport = (r) => {
      clearTimeout(t);
      ok(r);
    };
  });

let failed = false;
const launchers = { chromium, firefox, webkit };
for (const name of engines) {
  const browser = await launchers[name].launch();
  try {
    const pending = nextReport(240_000);
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${PORT}/`);
    const report = await pending;
    report.engine = name;
    report.version = browser.version();
    writeFileSync(join(out, `size-limits-${name}.json`), JSON.stringify(report, null, 2));
    console.log(name, "ok");
  } catch (e) {
    failed = true;
    console.error(name, "failed:", e.message);
  } finally {
    await browser.close();
  }
}

if (args.ios) {
  // Safari in the iOS Simulator; one simulator at a time on this machine, so shut it down afterwards
  const sim = (...a) => execFileSync("xcrun", ["simctl", ...a], { encoding: "utf8" });
  try {
    sim("boot", args.ios);
  } catch {
    /* already booted */
  }
  try {
    const pending = nextReport(300_000);
    sim("openurl", args.ios, `http://127.0.0.1:${PORT}/`);
    const report = await pending;
    report.engine = "ios-safari";
    report.device = args.ios;
    report.runtime =
      sim("list", "devices", args.ios)
        .split("\n")
        .find((l) => l.startsWith("--"))
        ?.trim() ?? "";
    writeFileSync(join(out, "size-limits-ios-safari.json"), JSON.stringify(report, null, 2));
    console.log("ios-safari ok");
  } catch (e) {
    failed = true;
    console.error("ios-safari failed:", e.message);
  } finally {
    sim("shutdown", args.ios);
  }
}
server.close();
process.exit(failed ? 1 : 0);
