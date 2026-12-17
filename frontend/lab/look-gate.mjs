#!/usr/bin/env node
/**
 * Look gate: no cream and no blue in the interface.
 *
 *   node lab/look-gate.mjs [--shots <dir>] [--table]
 *
 * 1. Parses src/styles/tokens.css (light :host, dark :host([dark]) on top of it), resolves var() and
 *    color-mix(in srgb, ...), and fails on any colour token that is
 *      cream: OKLCH L > 0.75, C 0.006 to 0.08, hue 30 to 120 (ivory, beige, linen, peach washes;
 *             a saturated orange or the yellow ink is a signal, not a tint)
 *      blue:  C > 0.03, hue 200 to 285
 *      tinted near-black: L < 0.4, 0.006 < C < 0.06 (brown or maroon standing in for black)
 *    Colours inside shadows and gradients are checked one by one. INK_SIGNALS lists the tokens that
 *    are a panel ink at full strength (the Spectra 6 yellow is a saturated ink, not a tint).
 *    Stricter for every neutral role: surfaces, lines, text, washes, hover and pressed fills, the
 *    mat, the stage and the bezel must be true neutrals (OKLCH C <= 0.004). A wash mixed from a status
 *    colour into white turns pink or peach, into graphite brown; this catches each of them.
 * 2. Scans the source (every .ts and .css file under src) for an outline, border or box-shadow in an accent token
 *    on a picture (af-image, img) or on one of its two nearest ancestors: selection and focus next to
 *    a picture take the neutral --af-picture-select and --af-picture-focus-ring.
 * 3. Fails on frosted glass (backdrop-filter) and stripe fills (repeating gradients) in the source.
 * 4. With --shots, samples the chrome of every lab screenshot (the top bar, the bottom bar on narrow
 *    shots and the page gutters, leaving out the pictures the lab recorded next to the shot) and fails
 *    when more than 0.5 % of a region's solid pixels are cream or blue by the same rule (checkShot).
 * 5. Runs every gate file in lab/gates/*.mjs in name order after the checks above (see lab/gates/README.md).
 * --table prints every colour token per theme with hex, OKLCH and WCAG contrast against its ground.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { decodePng } from "./png-decode.mjs";

export { decodePng };

const here = fileURLToPath(new URL(".", import.meta.url));
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : "1"]] : acc), []),
);

/** Panel inks used as signals at full strength: allowed whatever the cream rule says about their hue. */
const INK_SIGNALS = new Set(["--_ink-yellow", "--af-warning", "--af-warning-edge"]);
/** Neutral roles: these must carry no tint at all. */
const NEUTRAL = /^--af-(surface-|line|mat$|stage-text|bezel|picture-|text(-2|-3|-disabled)?$|hover$|pressed$|strong(-hover|-pressed)?$|[\w-]*-wash(-2)?$)/;

// ---------- colour maths ----------
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function oklch([r, g, b]) {
  const [R, G, B] = [r, g, b].map((v) => lin(v / 255));
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(A, Bb);
  const H = C < 1e-6 ? 0 : (Math.atan2(Bb, A) * 180) / Math.PI + (Math.atan2(Bb, A) < 0 ? 360 : 0);
  return { L, C, H };
}
export const isCream = ({ L, C, H }) => L > 0.75 && C > 0.006 && C < 0.08 && H >= 30 && H <= 120;
export const isBlue = ({ C, H }) => C > 0.03 && H >= 200 && H <= 285;
export const isTintedBlack = ({ L, C }) => L < 0.4 && C > 0.006 && C < 0.06;
const luminance = ([r, g, b]) => 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
export const hex = ([r, g, b]) => "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

// ---------- tokens.css ----------
function block(css, selector) {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no ${selector} block`);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(css.indexOf("{", start) + 1, i);
  }
  throw new Error(`unclosed ${selector}`);
}
function declarations(body) {
  const out = new Map();
  const clean = body.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of clean.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(m[1], m[2].trim().replace(/\s+/g, " "));
  return out;
}

/** Parse one colour expression to [r, g, b, a], or null when the value is not a single colour. */
function parse(value, vars, depth = 0) {
  if (depth > 20) throw new Error(`var() loop at ${value}`);
  const v = value.trim();
  let m;
  if ((m = v.match(/^var\((--[\w-]+)(?:,\s*(.+))?\)$/))) {
    const ref = vars.get(m[1]);
    return ref !== undefined ? parse(ref, vars, depth + 1) : m[2] ? parse(m[2], vars, depth + 1) : null;
  }
  if ((m = v.match(/^#([0-9a-f]{3,8})$/i))) {
    let h = m[1];
    if (h.length <= 4) h = [...h].map((c) => c + c).join("");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1);
  }
  if ((m = v.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[/,]\s*([\d.]+%?))?\s*\)$/))) {
    const a = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return [Number(m[1]), Number(m[2]), Number(m[3]), a];
  }
  if (v === "transparent") return [0, 0, 0, 0];
  if ((m = v.match(/^color-mix\(in srgb,\s*(.+)\)$/))) {
    const parts = splitTop(m[1]);
    if (parts.length !== 2) return null;
    const [[ca, pa], [cb, pb]] = parts.map((p) => {
      const pm = p.match(/^(.*?)\s+([\d.]+)%$/);
      return pm ? [parse(pm[1], vars, depth + 1), parseFloat(pm[2]) / 100] : [parse(p, vars, depth + 1), undefined];
    });
    if (!ca || !cb) return null;
    const wa = pa ?? 1 - (pb ?? 0.5);
    const wb = pb ?? 1 - wa;
    // premultiplied sRGB mix, as CSS does it
    const alpha = ca[3] * wa + cb[3] * wb;
    if (alpha === 0) return [0, 0, 0, 0];
    const ch = [0, 1, 2].map((i) => (ca[i] * ca[3] * wa + cb[i] * cb[3] * wb) / alpha);
    return [...ch, alpha];
  }
  return null;
}
/** Split on commas that sit at bracket depth 0. */
function splitTop(s) {
  const out = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
/** Every colour literal inside a composite value (shadow, gradient), resolved. */
function literals(value, vars) {
  const found = [];
  for (const m of value.matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|var\(--[\w-]+\)/gi)) {
    const c = parse(m[0], vars);
    if (c) found.push([m[0], c]);
  }
  return found;
}

export function themes(css = readFileSync(join(here, "../src/styles/tokens.css"), "utf8") + readFileSync(join(here, "../src/styles/tokens-features.css"), "utf8")) {
  const light = declarations([...css.matchAll(/^:host \{/gm)].map((m) => block(css.slice(m.index), ":host")).join("\n")); /* tokens.css and tokens-features.css share the light theme */
  const dark = new Map([...light, ...declarations(block(css, ":host([dark])"))]);
  return { light, dark };
}

function judge(c) {
  if (c[3] === 0) return null;
  const o = oklch(c);
  return isCream(o) ? "cream" : isBlue(o) ? "blue" : null;
}

/** Every colour token of the given tokens.css text (default: the committed file) in light and dark. */
export function checkTokens(css) {
  const fails = [];
  let checked = 0;
  for (const [theme, vars] of Object.entries(themes(css))) {
    for (const [name, value] of vars) {
      if (name === "--af-mask") continue;
      const single = parse(value, vars);
      const colours = single ? [[value, single]] : literals(value, vars);
      for (const [src, c] of colours) {
        checked++;
        const verdict =
          judge(c) ?? (c[3] > 0 && !MATERIAL.test(name) && isTintedBlack(oklch(c)) ? "tinted near-black" : null) ?? (NEUTRAL.test(name) && c[3] > 0 && oklch(c).C > 0.004 ? "tinted" : null);
        if (!verdict) continue;
        if (verdict === "cream" && INK_SIGNALS.has(name) && oklch(c).C > 0.12) continue;
        const o = oklch(c);
        fails.push(`${theme} ${name}: ${src} = ${hex(c)} is ${verdict} (L ${o.L.toFixed(3)} C ${o.C.toFixed(3)} h ${o.H.toFixed(0)})`);
      }
    }
  }
  return { fails, checked };
}

// ---------- rings next to pictures ----------
/** Picture elements: the shared af-image, the plain img some grids draw for speed, and af-frame (a picture in its bezel). */
const PICTURE = new Set(["af-image", "img", "af-frame"]);
const VOID = new Set(["img", "input", "br", "hr", "meta", "link", "source", "wbr", "col", "area", "embed", "track"]);
/** Accent tokens that must not draw an outline, border or ring next to a picture. */
const ACCENT_REF = /var\(--af-(accent(-[\w-]+)?|focus|focus-ring|focus-halo|selected-rule)(?![\w-])/;
const CHECK_FILL_PROP = /(?:^|;|\s)(background(?:-color)?|border(?:-color)?)\s*:\s*([^;]+)/g;
const RING_PROP = /(?:^|;|\s)(outline(?:-color)?|border(?:-(?:top|right|bottom|left|color|block|inline)[\w-]*)?|box-shadow)\s*:\s*([^;]+)/g;

/**
 * Walks the source of one Lit module and returns, for every picture element in its html`` templates,
 * its own static classes, its two nearest ancestors ({ tag, classes }) and its depth, across nested templates (`${cond ? html`...` : ...}`).
 * A small lexer: JS code, strings and comments, template literals, `${}` expressions, tags.
 * shortcut: static classes only (a class set from `${}` is not seen) and no class map directives,
 * upgrade to a real HTML parser on the template strings when a view hides its tile classes that way.
 */
export function pictureParents(source) {
  const found = [];
  const frames = [{ type: "code", depth: 0 }];
  const s = source;
  let i = 0;
  const tplStacks = () => frames.filter((f) => f.type === "tpl").flatMap((f) => f.tags);
  while (i < s.length) {
    const f = frames[frames.length - 1];
    const c = s[i];
    if (f.type === "code" || f.type === "expr") {
      if (c === "/" && s[i + 1] === "/") {
        i = s.indexOf("\n", i);
        if (i < 0) break;
        continue;
      }
      if (c === "/" && s[i + 1] === "*") {
        i = s.indexOf("*/", i + 2) + 2;
        if (i < 2) break;
        continue;
      }
      if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < s.length && s[j] !== c && s[j] !== "\n") j += s[j] === "\\" ? 2 : 1;
        i = j + 1;
        continue;
      }
      if (c === "`") {
        frames.push({ type: "tpl", tags: [], tag: null });
        i++;
        continue;
      }
      if (c === "{") f.depth++;
      if (c === "}") {
        if (f.type === "expr" && f.depth === 0) {
          frames.pop();
          i++;
          continue;
        }
        f.depth--;
      }
      i++;
      continue;
    }
    // template literal
    if (c === "\\") {
      i += 2;
      continue;
    }
    if (c === "$" && s[i + 1] === "{") {
      frames.push({ type: "expr", depth: 0 });
      i += 2;
      continue;
    }
    if (c === "`") {
      frames.pop();
      i++;
      continue;
    }
    if (f.tag) {
      if (c === ">") {
        const { name, closing, attrs } = f.tag;
        const self = s[i - 1] === "/";
        f.tag = null;
        if (closing) {
          const at = f.tags.map((t) => t.tag).lastIndexOf(name);
          if (at >= 0) f.tags.length = at;
        } else {
          const classes = (attrs.match(/(?:^|\s)class="([^"]*)"/)?.[1] ?? "").split(/\s+/).filter(Boolean);
          if (PICTURE.has(name)) {
            const all = tplStacks();
            found.push({ picture: name, classes, parents: all.slice(-2).reverse(), depth: all.length, line: s.slice(0, i).split("\n").length });
          }
          if (!self && !VOID.has(name)) f.tags.push({ tag: name, classes });
        }
      } else f.tag.attrs += c;
      i++;
      continue;
    }
    const m = c === "<" ? s.slice(i, i + 64).match(/^<(\/?)([a-z][\w-]*)/) : null;
    if (m) {
      f.tag = { name: m[2], closing: m[1] === "/", attrs: "" };
      i += m[0].length;
      continue;
    }
    i++;
  }
  return found;
}

/** Flat CSS rules ({ selector, body }) of the css`` literals and .css text of one module. */
function cssRules(source, isCss) {
  const blocks = isCss ? [source] : [...source.matchAll(/css`([\s\S]*?)`/g)].map((m) => m[1]);
  const rules = [];
  for (const b of blocks) {
    const clean = b.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\$\{[^}]*\}/g, "");
    for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) rules.push({ selector: m[1].trim(), body: m[2] });
  }
  return rules;
}

/** The compound a rule styles: the part after its last combinator. */
const lastCompound = (sel) =>
  sel
    .trim()
    .split(/\s*[>+~]\s*|\s+(?![^(]*\))/)
    .pop() ?? "";

/**
 * Fails when a rule draws an outline, border or box-shadow in an accent token (red: --af-accent*,
 * --af-focus*, --af-selected-rule) on a picture or on one of its two nearest
 * ancestors, and when a .check in a module with a picture fills or borders in an accent token. Pictures
 * take --af-picture-select and --af-picture-focus-ring.
 * `files`: [{ path, source }]; .css files pair with the .ts modules of the same folder.
 */
export function checkPictureRings(files) {
  const fails = [];
  const byDir = new Map();
  for (const f of files) {
    const dir = f.path.replace(/\/[^/]+$/, "");
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir).push(f);
  }
  for (const f of files) {
    if (!f.path.endsWith(".ts")) continue;
    const pics = pictureParents(f.source);
    if (!pics.length) continue;
    const near = new Set(PICTURE);
    for (const p of pics) {
      // the host is next to a picture its own template holds at most two levels down (a tile element)
      if (p.depth <= 2) near.add(":host");
      for (const c of p.classes) near.add(`.${c}`);
      for (const a of p.parents) {
        for (const c of a.classes) near.add(`.${c}`);
        if (a.tag.includes("-") && !a.classes.length) near.add(a.tag);
      }
    }
    const sheets = [f, ...byDir.get(f.path.replace(/\/[^/]+$/, "")).filter((o) => o.path.endsWith(".css"))];
    for (const sheet of sheets) {
      for (const rule of cssRules(sheet.source, sheet.path.endsWith(".css"))) {
        for (const sel of rule.selector.split(",")) {
          const comp = lastCompound(sel);
          // a .check in a module that holds a picture sits on that picture (tile, cover, thumbnail): its
          // fill is neutral too; a list-row checkbox away from it uses another class
          if (/\.check(?![\w-])/.test(comp)) {
            for (const d of rule.body.matchAll(CHECK_FILL_PROP)) {
              if (ACCENT_REF.test(d[2]))
                fails.push(`${sheet.path}: ${sel.trim()} { ${d[1]}: ${d[2].trim().replace(/\s+/g, " ")} } fills a check on a picture with the accent; use --af-picture-select`);
            }
          }
          const hit = [...near].find((n) =>
            n === ":host" ? comp.startsWith(":host") : n.startsWith(".") ? new RegExp(`\\${n}(?![\\w-])`).test(comp) : new RegExp(`(^|[^\\w-])${n}(?![\\w-])`).test(comp),
          );
          if (!hit) continue;
          for (const d of rule.body.matchAll(RING_PROP)) {
            if (ACCENT_REF.test(d[2]))
              fails.push(
                `${sheet.path}: ${sel.trim()} { ${d[1]}: ${d[2].trim().replace(/\s+/g, " ")} } puts the accent next to a picture (${hit}); use --af-picture-select or --af-picture-focus-ring`,
              );
          }
        }
      }
    }
  }
  return [...new Set(fails)];
}

/** Every .ts and .css file under src, as { path, source } relative to the frontend folder. */
export function sourceFiles(dir = join(here, "../src"), base = join(here, "..")) {
  const out = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, name.name);
    if (name.isDirectory()) out.push(...sourceFiles(p, base));
    else if (/\.(ts|css)$/.test(name.name)) out.push({ path: p.slice(base.length + 1), source: readFileSync(p, "utf8") });
  }
  return out;
}

// ---------- textures ----------
/**
 * Stripe fills allowed where colour alone cannot carry the meaning.
 * The red dashed snap guides on the wall stage are a functional guide line, not a fill.
 */
export const STRIPES_ALLOWED = new Set(["src/views/wall/wall-stage.ts", "src/views/wall/wall-stage-styles.ts", "src/components/af-frame-mat-styles.ts"]); // af-frame: the grain of the Gen 2 walnut frame at small sizes, a drawn material
/** Tokens that draw a real material (the measured walnut of the Gen 2 frame): its dark browns are wood, not a UI black standing in for black. */
const MATERIAL = /^--af-frame-walnut/;
/** Files a running cleanup still has of textures: their findings print as pending and do not fail. */
export const STRIPES_PENDING = {};

/**
 * Look v3 has no textures: fails on any backdrop-filter (frosted glass, the glassmorphism tell) and on
 * any repeating-linear-gradient (decorative stripe fills) outside STRIPES_ALLOWED, in every .ts and .css
 * file under src. Comments do not count. `files`: [{ path, source }].
 */
export function checkTextures(files) {
  const fails = [];
  for (const f of files) {
    // comments blanked in place, so the line numbers stay those of the file
    const code = f.source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
    code.split("\n").forEach((line, i) => {
      if (/(^|[^\w-])(-webkit-)?backdrop-filter\s*:/.test(line)) fails.push(`${f.path}:${i + 1}: backdrop-filter is frosted glass; use an opaque surface or a solid scrim`);
      if (/repeating-(linear|radial|conic)-gradient\(/.test(line) && !STRIPES_ALLOWED.has(f.path))
        fails.push(`${f.path}:${i + 1}: a repeating gradient is a stripe texture; use a flat tone plus a hairline outline`);
    });
  }
  return fails;
}

/**
 * shortcut: view files still being moved to the picture tokens in parallel; their findings
 * print as pending and do not fail. Remove an entry when it is clean (the gate names clean ones).
 */
const PENDING = {};

// ---------- screenshots ----------
/** Two pixels read as one solid fill when no channel differs by more than this. */
const SOLID = 8;

/**
 * The chrome regions of one decoded shot (`img` from decodePng) over 0.5 % cream or blue.
 * `regions` is the sidecar a lab writes next to the shot (lab-common shotRegions): with it, the gutters
 * are sampled on every route and only the boxes of its pictures are left out, and the bottom bar is
 * not sampled where an open sheet covers it (the sheet is not the bar; the bar beside it still counts). Without one (a lab that writes none) the old rule holds:
 * no gutters on the wall route and in the narrow library grid, found by the file name.
 * A pixel counts as cream or blue only inside a solid fill (its four neighbours within SOLID), so the
 * antialiased fringe of red text over white is not read as a cream surface.
 * shortcut: a cream or blue line thinner than 3 px is not seen, sample lines too when a hairline token
 * ever needs this gate (the token check above already covers every line token).
 */
export function checkShot(file, img, regions = null) {
  const fails = [];
  const scale = regions?.scale ?? 1;
  const boxes = (list) => (list ?? []).map((b) => b.map((v) => v * scale));
  const pictures = boxes(regions?.pictures);
  const sheets = boxes(regions?.sheets);
  const narrow = img.width / scale < 600;
  const gutter = Math.round((narrow ? 12 : 24) * scale);
  const top = Math.min(Math.round(48 * scale), img.height);
  const bottom = img.height - Math.round(56 * scale);
  const list = [["top bar", 0, 0, img.width, top]];
  if (narrow) list.push(["bottom bar", 0, bottom, img.width, img.height]);
  if (regions || (!/-wall-/.test(file) && !(narrow && /-library-/.test(file)))) {
    const end = img.height - (narrow ? Math.round(64 * scale) : 0);
    list.push(["left gutter", 0, top, gutter, end]);
    list.push(["right gutter", img.width - gutter, top, img.width, end]);
  }
  const inside = (boxes, x, y) => boxes.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1);
  const solid = (x, y, c) =>
    [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ].every(([nx, ny]) => {
      if (nx < 0 || ny < 0 || nx >= img.width || ny >= img.height) return true;
      const o = img.at(nx, ny);
      return Math.abs(o[0] - c[0]) <= SOLID && Math.abs(o[1] - c[1]) <= SOLID && Math.abs(o[2] - c[2]) <= SOLID;
    });
  let sampled = 0;
  for (const [label, x0, y0, x1, y1] of list) {
    let n = 0;
    const hits = { cream: 0, blue: 0 };
    const example = {};
    for (let y = y0; y < y1; y += 2) {
      for (let x = x0; x < x1; x += 2) {
        if (inside(pictures, x, y) || (label === "bottom bar" && inside(sheets, x, y))) continue;
        const c = img.at(x, y);
        n++;
        const v = judge([...c, 1]);
        if (v && solid(x, y, c)) {
          hits[v]++;
          example[v] ??= `${hex(c)} at ${x},${y}`;
        }
      }
    }
    sampled += n;
    for (const kind of ["cream", "blue"]) {
      if (n && hits[kind] / n > 0.005) fails.push(`${file} ${label}: ${((hits[kind] / n) * 100).toFixed(1)} % ${kind} (${example[kind]})`);
    }
  }
  return { fails, sampled };
}

/** Every PNG in `dir` through checkShot, each with its <name>.regions.json when the lab wrote one. */
export function checkShots(dir) {
  const fails = [];
  const files = readdirSync(dir).filter((f) => f.endsWith(".png"));
  let sampled = 0;
  let withRegions = 0;
  for (const file of files) {
    const side = join(dir, file.replace(/\.png$/, ".regions.json"));
    const regions = existsSync(side) ? JSON.parse(readFileSync(side, "utf8")) : null;
    if (regions) withRegions++;
    const shot = checkShot(file, decodePng(readFileSync(join(dir, file))), regions);
    fails.push(...shot.fails);
    sampled += shot.sampled;
  }
  return { fails, files: files.length, withRegions, sampled };
}

// ---------- table ----------
/** The ground each token is read against, for the contrast column. */
const AGAINST = {
  "--af-text": "--af-surface-raised",
  "--af-text-2": "--af-surface-raised",
  "--af-text-3": "--af-surface-ground",
  "--af-text-on-inverse": "--af-surface-inverse",
  "--af-text-on-present": "--af-surface-present",
  "--af-text-on-present-2": "--af-surface-present",
  "--af-text-on-accent": "--af-accent",
  "--af-text-on-strong": "--af-strong",
  "--af-text-on-success": "--af-success",
  "--af-text-on-sending": "--af-sending",
  "--af-text-on-warning": "--af-warning",
  "--af-text-on-danger": "--af-danger",
  "--af-accent": "--af-surface-raised",
  "--af-accent-text": "--af-surface-raised",
  "--af-accent-on-inverse": "--af-surface-inverse",
  "--af-strong": "--af-surface-raised",
  "--af-line-strong": "--af-surface-ground",
  "--af-line": "--af-surface-raised",
  "--af-success-text": "--af-surface-raised",
  "--af-sending-text": "--af-surface-raised",
  "--af-warning-text": "--af-surface-raised",
  "--af-warning-edge": "--af-surface-raised",
  "--af-danger-text": "--af-surface-raised",
  "--af-focus": "--af-surface-raised",
  "--af-stage-text": "--af-surface-stage",
  "--af-surface-raised": "--af-surface-ground",
  "--af-surface-wall": "--af-surface-ground",
  "--af-frame-black": "--af-surface-wall",
  "--af-frame-walnut": "--af-surface-wall",
};
/** Text that also sits on the frames wall, the darkest surface text is set on. */
const ON_WALL = ["--af-text", "--af-text-2", "--af-text-3", "--af-accent-text", "--af-sending-text", "--af-success-text", "--af-warning-text", "--af-danger-text"];
function table() {
  for (const [theme, vars] of Object.entries(themes())) {
    console.log(`\n${theme}\n| token | value | OKLCH L / C / h | contrast |\n|---|---|---|---|`);
    for (const [name, value] of vars) {
      const c = parse(value, vars);
      if (!c || c[3] < 1 || name === "--af-mask") continue;
      const o = oklch(c);
      const g = AGAINST[name] && parse(vars.get(AGAINST[name]), vars);
      const k = g ? `${contrast(c, g).toFixed(2)}:1 on ${AGAINST[name].replace("--af-", "")}` : "";
      console.log(`| \`${name}\` | ${hex(c)} | ${o.L.toFixed(3)} / ${o.C.toFixed(3)} / ${o.C < 0.002 ? "none" : o.H.toFixed(0)} | ${k} |`);
    }
    const wall = parse(vars.get("--af-surface-wall"), vars);
    console.log(`\n${theme}, text on the wall ${hex(wall)}\n| token | contrast |\n|---|---|`);
    for (const name of ON_WALL) console.log(`| \`${name}\` | ${contrast(parse(vars.get(name), vars), wall).toFixed(2)}:1 |`);
  }
}

/**
 * Runs every lab/gates/*.mjs (`export default { name, run(page, ctx) }` or the same as named exports) in name order.
 * `run` returns a list of failure strings (or nothing). A throwing gate is a failure, not a crash.
 * Resolves to [{ gate, fails }] so the caller prints and counts.
 */
export async function runGates(page, ctx, dir = join(here, "gates")) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith(".mjs"))
    .sort()) {
    const mod = await import(/* @vite-ignore */ pathToFileURL(join(dir, file)).href);
    const gate = mod.default ?? mod;
    if (typeof gate.name !== "string" || typeof gate.run !== "function") {
      out.push({ gate: file, fails: [`${file}: must export { name, run(page, ctx) }`] });
      continue;
    }
    try {
      out.push({ gate: gate.name, fails: (await gate.run(page, ctx)) ?? [] });
    } catch (e) {
      out.push({ gate: gate.name, fails: [`${gate.name}: threw ${e instanceof Error ? e.message : e}`] });
    }
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (args.table) table();
  const tokens = checkTokens();
  console.log(`tokens: ${tokens.checked} colours checked in light and dark, ${tokens.fails.length} cream, blue or tinted`);
  for (const f of tokens.fails) console.log(`  FAIL ${f}`);
  let failed = tokens.fails.length > 0;
  const rings = checkPictureRings(sourceFiles());
  const owner = (f) => Object.entries(PENDING).find(([path]) => f.startsWith(`${path}:`))?.[1];
  const ringFails = rings.filter((f) => !owner(f));
  console.log(`pictures: ${ringFails.length} accent outlines, borders or rings next to a picture`);
  for (const f of ringFails) console.log(`  FAIL ${f}`);
  for (const f of rings.filter(owner)) console.log(`  pending (${owner(f)}) ${f}`);
  for (const path of Object.keys(PENDING).filter((p) => !rings.some((f) => f.startsWith(`${p}:`)))) console.log(`  clean now, drop it from PENDING: ${path}`);
  failed ||= ringFails.length > 0;
  const textures = checkTextures(sourceFiles());
  const pendingTexture = (f) => Object.entries(STRIPES_PENDING).find(([path]) => f.startsWith(`${path}:`))?.[1];
  const textureFails = textures.filter((f) => !pendingTexture(f));
  console.log(`textures: ${textureFails.length} frosted glass or stripe fills`);
  for (const f of textureFails) console.log(`  FAIL ${f}`);
  for (const f of textures.filter(pendingTexture)) console.log(`  pending (${pendingTexture(f)}) ${f}`);
  for (const path of Object.keys(STRIPES_PENDING).filter((p) => !textures.some((f) => f.startsWith(`${p}:`)))) console.log(`  clean now, drop it from STRIPES_PENDING: ${path}`);
  failed ||= textureFails.length > 0;
  if (args.shots) {
    const shots = checkShots(resolve(args.shots));
    console.log(`shots: ${shots.files} screenshots (${shots.withRegions} with picture regions), ${shots.sampled} chrome pixels sampled, ${shots.fails.length} regions over 0.5 % cream or blue`);
    for (const f of shots.fails) console.log(`  FAIL ${f}`);
    failed ||= shots.fails.length > 0;
  }
  // gate files get no browser page here (page is null): they judge source and the shots in ctx.shotsDir
  for (const { gate, fails } of await runGates(null, { shotsDir: args.shots ? resolve(args.shots) : null, srcDir: join(here, "../src") })) {
    console.log(`gate ${gate}: ${fails.length} failures`);
    for (const f of fails) console.log(`  FAIL ${f}`);
    failed ||= fails.length > 0;
  }
  process.exit(failed ? 1 : 0);
}
