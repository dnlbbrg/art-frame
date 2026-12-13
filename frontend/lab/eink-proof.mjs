#!/usr/bin/env node
/**
 * Lab: measures the E-Ink proof of the Bildstudio (views Rahmen and Geteilt) on the real GPU and, with
 * --proto <dir>, the same proof of a local prototype for comparison. Per case it records the #proof canvas size,
 * its CSS box, devicePixelRatio, image-rendering, the computing class, every proof paint (fast or full by size)
 * and the full size proofSize asks for, and writes a crop of the picture plus a 2x zoom of its centre.
 *
 *   npm run build:lab && node lab/eink-proof.mjs --port 5390 --out <dir> [--proto <dir> --proto-port 5391]
 */
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright";
import { startServer } from "./lab-common.mjs";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);
const port = Number(args.port ?? 5390);
const out = resolve(args.out ?? ".lab-out/eink");
const proto = args.proto ? resolve(args.proto) : null;
const protoPort = Number(args["proto-port"] ?? port + 1);
const CASES = [
  { name: "1440x900@1", w: 1440, h: 900, dpr: 1, touch: false },
  { name: "1440x900@2", w: 1440, h: 900, dpr: 2, touch: false },
  { name: "390x844@3", w: 390, h: 844, dpr: 3, touch: true },
];
mkdirSync(out, { recursive: true });

/* Before any page script: counts every paint into the #proof canvas with its size. */
const PROBE = () => {
  const log = (window.__proofLog = []);
  const put = CanvasRenderingContext2D.prototype.putImageData;
  CanvasRenderingContext2D.prototype.putImageData = function (data, ...rest) {
    if (this.canvas.id === "proof") log.push({ w: data.width, h: data.height, t: performance.now() });
    return put.call(this, data, ...rest);
  };
};

/* In the page: the proof canvas and the state it was painted for. `S` and `cv` come from the caller. */
const MEASURE = (S, cv) => {
  const rect = S.dispRect;
  const key = rect.w < rect.h ? "3:4" : "4:3";
  const sc = S.lay[key].screen;
  const [FWs, FHs] = key === "3:4" ? [1200, 1600] : [1600, 1200];
  const full = [Math.max(8, Math.round((FWs * rect.w) / sc.w)), Math.max(8, Math.round((FHs * rect.h) / sc.h))];
  const box = cv.getBoundingClientRect();
  const cs = getComputedStyle(cv);
  const log = window.__proofLog;
  const isFull = (e) => Math.abs(e.w - full[0]) <= 1 && Math.abs(e.h - full[1]) <= 1;
  /* the share of canvas pixels that are exactly one of the six inks */
  const px = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
  const inks = new Set(["0,0,0", "255,255,255", "178,19,24", "239,222,68", "5,64,158", "35,106,66"]);
  let pure = 0;
  for (let i = 0; i < px.length; i += 4) if (inks.has(`${px[i]},${px[i + 1]},${px[i + 2]}`)) pure++;
  return {
    view: S.view,
    canvas: [cv.width, cv.height],
    cssBox: { x: box.x, y: box.y, w: box.width, h: box.height },
    dpr: devicePixelRatio,
    canvasPxPerDevicePx: +(cv.width / (box.width * devicePixelRatio)).toFixed(3),
    imageRendering: cs.imageRendering,
    opacity: cs.opacity,
    filter: cs.filter,
    animation: cs.animationName,
    transform: cs.transform,
    computing: cv.classList.contains("computing"),
    paints: log.length,
    fastPaints: log.filter((e) => !isFull(e)).length,
    fullPaints: log.filter(isFull).length,
    lastPaint: log.at(-1) ?? null,
    expectedFull: full,
    aspect: key,
    screen: sc,
    viewK: S.v?.k,
    inkShare: +(pure / (px.length / 4)).toFixed(4),
    img: { w: S.img.w, h: S.img.h, src: S.img.el.src.slice(0, 120) },
  };
};

/* Wait until the full proof is painted and nothing has repainted for 700 ms (at most 12 s). */
async function atRest(page) {
  const t0 = Date.now();
  for (;;) {
    const ok = await page.evaluate(`(() => {
      const log = window.__proofLog; const last = log.at(-1);
      return !!last && performance.now() - last.t > 700;
    })()`);
    if (ok || Date.now() - t0 > 12000) return Date.now() - t0;
    await page.waitForTimeout(150);
  }
}

/** Crop the picture box and a 2x nearest zoom of its centre quarter (device pixels). */
async function crops(page, box, base) {
  const clip = { x: Math.max(0, box.x), y: Math.max(0, box.y), width: box.w, height: box.h };
  const crop = `${base}.png`;
  await page.screenshot({ path: crop, clip });
  const zoom = `${base}-zoom2x.png`;
  const r = spawnSync("python3", ["-I", "-c", ZOOM, crop, zoom], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(r.stderr);
  return { crop, zoom };
}
const ZOOM = `
import sys
from PIL import Image
im = Image.open(sys.argv[1]); w, h = im.size
c = im.crop((w * 3 // 8, h * 3 // 8, w * 5 // 8, h * 5 // 8))
c.resize((c.width * 2, c.height * 2), Image.NEAREST).save(sys.argv[2])
`;

/* Fidelity at viewing distance: mean abs difference between the box-blurred proof and photo crops (0..255),
   and the neighbour contrast of the proof (high-frequency energy). */
const SCORE = `
import sys, json
from PIL import Image, ImageFilter, ImageChops, ImageStat
p = Image.open(sys.argv[1]).convert("RGB"); f = Image.open(sys.argv[2]).convert("RGB").resize(p.size)
r = int(sys.argv[3])
bp = p.filter(ImageFilter.BoxBlur(r)); bf = f.filter(ImageFilter.BoxBlur(r))
mae = sum(ImageStat.Stat(ImageChops.difference(bp, bf)).mean) / 3
g = p.convert("L"); sh = g.transform(g.size, Image.AFFINE, (1, 0, 1, 0, 1, 0))
hf = ImageStat.Stat(ImageChops.difference(g, sh)).mean[0]
print(json.dumps({"blurMAE": round(mae, 2), "neighbourDiff": round(hf, 2), "blurRadiusDevPx": r}))
`;
const score = (proofPng, photoPng, dpr) => JSON.parse(spawnSync("python3", ["-I", "-c", SCORE, proofPng, photoPng, String(Math.round(2 * dpr))], { encoding: "utf8" }).stdout);

async function gpu(page) {
  const r = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const ext = gl && gl.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "none";
  });
  if (/swiftshader|llvmpipe|none/i.test(r)) throw new Error(`software renderer: ${r}`);
  return r;
}

const report = { generatedAt: new Date().toISOString(), renderer: null, cases: [] };
const ROOT = `(() => { const deep = (r, s) => { const h = r.querySelector(s); if (h) return h; for (const e of r.querySelectorAll("*")) { const i = e.shadowRoot && deep(e.shadowRoot, s); if (i) return i; } return null; }; return deep(document, "af-studio").shadowRoot; })()`;

let server;
let protoServer;
let browser;
try {
  server = await startServer(port);
  if (proto) {
    /* a plain static server: the prototype's canvas taints under file:// */
    const TYPES = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml" };
    protoServer = createServer((req, res) => {
      const file = join(proto, normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)));
      if (!file.startsWith(proto) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
      res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
      createReadStream(file).pipe(res);
    });
    await new Promise((ok) => protoServer.listen(protoPort, "127.0.0.1", ok));
  }
  browser = await chromium.launch({ channel: "chrome", headless: false, args: ["--window-position=-2400,0", "--ignore-gpu-blocklist"] });
  for (const c of CASES) {
    const ctx = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: c.dpr, hasTouch: c.touch, isMobile: c.touch, locale: "de-DE", colorScheme: "light" });
    await ctx.addInitScript(PROBE);
    const page = await ctx.newPage();
    report.renderer ??= await gpu(page);
    /* the app */
    const q = new URLSearchParams({ mock: "1", fixture: "default", dark: "0", path: "/library/image/img-0001/studio?for=AA0000000001", lang: "de" });
    await page.goto(`http://127.0.0.1:${port}/?${q}`, { waitUntil: "networkidle" });
    await page.waitForFunction(
      (root) => {
        const R = eval(root);
        const s = R && R.host.debug?.S;
        return !!(s && s.img && s.lay);
      },
      ROOT,
      { timeout: 45000 },
    );
    await page.waitForTimeout(800);
    const S = `${ROOT}.host.debug.S`;
    const photoBase = join(out, `app-${c.name}-photo`);
    const box0 = await page.evaluate(`(() => { const r = ${ROOT}.querySelector("#proof").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    const photo = await crops(page, box0, photoBase);
    const imgSrc = await page.evaluate(`${S}.img.el.src`);
    for (const view of ["proof", "split"]) {
      await page.evaluate(`(() => { window.__proofLog.length = 0; ${ROOT}.host.debug.setView("${view}"); })()`);
      await page.waitForTimeout(400);
      const restMs = await atRest(page);
      const m = await page.evaluate(`(${MEASURE})(${S}, ${ROOT}.querySelector("#proof"))`);
      const shots = await crops(page, m.cssBox, join(out, `app-${c.name}-${view}`));
      const sc = view === "proof" ? score(shots.crop, photo.crop, c.dpr) : null;
      report.cases.push({ app: "repo", case: c.name, view, restMs, ...m, shots, photo: photo.crop, score: sc });
    }
    /* the same picture, CSS smoothing instead of pixelated: does the look come from the scaling? */
    await page.evaluate(`(() => { ${ROOT}.host.debug.setView("proof"); })()`);
    await page.waitForTimeout(1200);
    await page.evaluate(`${ROOT}.querySelector("#proof").style.imageRendering = "auto"`);
    await page.waitForTimeout(200);
    const mAuto = await page.evaluate(`(${MEASURE})(${S}, ${ROOT}.querySelector("#proof"))`);
    const autoShots = await crops(page, mAuto.cssBox, join(out, `app-${c.name}-proof-smooth`));
    report.cases.push({ app: "repo", case: c.name, ...mAuto, view: "proof+image-rendering:auto", shots: autoShots, score: score(autoShots.crop, photo.crop, c.dpr) });
    await ctx.close();

    if (proto) {
      const pctx = await browser.newContext({ viewport: { width: c.w, height: c.h }, deviceScaleFactor: c.dpr, hasTouch: c.touch, isMobile: c.touch, locale: "de-DE", colorScheme: "light" });
      await pctx.addInitScript(PROBE);
      const pp = await pctx.newPage();
      const demo = imgSrc.startsWith("http") ? imgSrc : null;
      const bytes = demo ? Buffer.from(await (await fetch(demo)).arrayBuffer()).toString("base64") : null;
      for (const pic of ["own", "same"]) {
        if (pic === "same" && !bytes) continue;
        await pp.goto(`http://127.0.0.1:${protoPort}/index.html`, { waitUntil: "networkidle" });
        await pp.waitForFunction("typeof S !== 'undefined' && S.img && S.lay && S.dispRect", null, { timeout: 30000 });
        if (pic === "same") {
          await pp.evaluate(`loadImage("data:image/webp;base64,${bytes}", "demo")`);
          await pp.waitForFunction("S.img && S.img.title === 'demo'", null, { timeout: 30000 });
        }
        await pp.waitForTimeout(800);
        const pbox = await pp.evaluate(`(() => { const r = document.querySelector("#proof").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
        const pphoto = await crops(pp, pbox, join(out, `proto-${pic}-${c.name}-photo`));
        for (const view of ["proof", "split"]) {
          await pp.evaluate(`window.__proofLog.length = 0; setView("${view}")`);
          await pp.waitForTimeout(400);
          const restMs = await atRest(pp);
          const m = await pp.evaluate(`(${MEASURE})(S, document.querySelector("#proof"))`);
          const shots = await crops(pp, m.cssBox, join(out, `proto-${pic}-${c.name}-${view}`));
          const sc = view === "proof" ? score(shots.crop, pphoto.crop, c.dpr) : null;
          report.cases.push({ app: `proto-${pic}`, case: c.name, view, restMs, ...m, shots, photo: pphoto.crop, score: sc });
        }
        await pp.evaluate(`setView("photo")`);
      }
      await pctx.close();
    }
  }
} finally {
  await browser?.close();
  server?.close();
  protoServer?.close();
}
writeFileSync(join(out, "eink-proof.json"), JSON.stringify(report, null, 2));
for (const r of report.cases)
  console.log(
    [
      r.app,
      r.case,
      r.view,
      `canvas ${r.canvas.join("x")}`,
      `css ${r.cssBox.w.toFixed(0)}x${r.cssBox.h.toFixed(0)}`,
      `dpr ${r.dpr}`,
      `c/dev ${r.canvasPxPerDevicePx}`,
      `full ${r.expectedFull.join("x")}`,
      `paints ${r.fastPaints}f/${r.fullPaints}F`,
      r.computing ? "COMPUTING" : "rest",
      r.imageRendering,
      `img ${r.img.w}x${r.img.h}`,
      r.score ? `blurMAE ${r.score.blurMAE} hf ${r.score.neighbourDiff}` : "",
    ].join(" | "),
  );
console.log("renderer:", report.renderer);

/* Fit-to-view must average the dots like the panel's eye does: about one canvas pixel per device pixel, mostly
   blended colours, and no more neighbour contrast than twice the photo's. Fails on the old nearest-neighbour proof. */
const bad = [];
for (const r of report.cases.filter((x) => x.app === "repo" && x.view === "proof" && x.photo)) {
  const photoHf = score(r.photo, r.photo, r.dpr).neighbourDiff;
  if (r.canvasPxPerDevicePx > 1.01) bad.push(`${r.case}: ${r.canvasPxPerDevicePx} canvas px per device px`);
  if (r.inkShare >= 0.5) bad.push(`${r.case}: ink share ${r.inkShare}`);
  if (r.score.neighbourDiff > 2 * photoHf) bad.push(`${r.case}: high-frequency ${r.score.neighbourDiff} against photo ${photoHf}`);
}
if (bad.length) {
  console.error("E-Ink proof looks grainy:\n" + bad.join("\n"));
  process.exitCode = 1;
}
