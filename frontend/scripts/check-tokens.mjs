#!/usr/bin/env node
/**
 * Design system lint: the CSS and markup of every file
 * under frontend/src uses tokens, shared components and the `SIZE`, `DUR`, `SHIFT`, `OPACITY`, `SCALE` mirrors,
 * never raw lengths, font values, radii, z-indexes, durations, easings, opacities, transform factors, colour mixes,
 * colours or hand-rolled controls. Every violation is a finding under one rule id (`length`, `breakpoint`,
 * `length-js`, `style-js`, `font`, `radius`, `z`, `duration`, `easing`, `opacity`, `transform`, `mix`, `colour`,
 * `control`, `motion-js`).
 *
 * Zero tolerance: every finding fails the check, with its file, line, rule and the token to use instead.
 *
 * Run: node scripts/check-tokens.mjs   check the tree (part of `npm test`)
 *
 * shortcut: lengths built by string concatenation (`x + "px"`) and keys of object spreads are not followed, and
 * `m.gap` style members of a loop variable are not known as literal constants; extend the tokenizer contexts when
 * such a case that matters.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The only lengths an `@media` or `@container` query may use. */
export const BREAKPOINTS = [480, 600, 640, 900, 1000, 1200];
/** Widths at which one small element changes its own drawing, `@container` only. */
export const ELEMENT_STEPS = [48, 120, 160];

export const RULES = [
  "length",
  "breakpoint",
  "length-js",
  "style-js",
  "font",
  "radius",
  "z",
  "duration",
  "easing",
  "opacity",
  "transform",
  "mix",
  "colour",
  "control",
  "motion-js",
];

/** Token a finding of a rule is mapped to in the report. */
const HINTS = {
  length: "--af-space-*, --af-size-*, --af-line-*, --af-ring-*",
  breakpoint: "BREAKPOINTS in range syntax",
  "length-js": "SIZE.*",
  "style-js": "a data-state attribute and a rule in the element's CSS",
  font: "--af-type-*",
  radius: "--af-radius-*",
  z: "--af-z-*",
  duration: "--af-dur-*",
  easing: "--af-ease-*",
  opacity: "--af-opacity-* or OPACITY.*",
  transform: "--af-*-scale or SCALE.*",
  mix: "a mix token from tokens.css",
  colour: "--af-* colour tokens",
  control: "a component from src/components",
  "motion-js": "DUR.*, SHIFT.*, EASE.*",
};

/**
 * Files that are not scanned: token sources, data (contract types, store, mock, fixtures,
 * frame specs), copy, SVG geometry, picture data, WebGL code and files without styles or markup.
 */
export const NOT_SCANNED = {
  files: [
    "src/styles/tokens.css",
    "src/styles/tokens-features.css",
    "src/styles/motion.ts",
    "src/brand/mark.ts",
    "src/main.ts",
    "src/nav.ts",
    "src/nav-intent.ts",
    "src/define.ts",
    "src/icons.ts",
    "src/editor/recipe.ts",
    "src/editor/mat-boards.ts",
    "src/editor/gl.ts",
  ],
  globs: ["src/api/**", "src/data/**", "src/i18n/**"],
};

/** Names whose values are the token mirrors: constants with these names are never "literal constants". */
const MIRRORS = new Set(["DUR", "SHIFT", "SIZE", "OPACITY", "SCALE", "EASE"]);

/** Rules that apply to `src/styles/sizes.ts` (a mirror file: literals are its job). */
const SIZES_RULES = new Set(["colour", "control"]);

function globToRegExp(glob) {
  const body = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "\u0000")
    .replace(/\*/g, "[^/]*")
    .replace(/\u0000/g, ".*");
  return new RegExp(`^${body}$`);
}

/** Whether a source path is scanned: every file under src/ except NOT_SCANNED. */
export function isScanned(path) {
  return !NOT_SCANNED.files.includes(path) && !NOT_SCANNED.globs.some((g) => globToRegExp(g).test(path));
}

// ---------------------------------------------------------------------------------------------------------------
// Tokenizer: finds every string and template literal, nested ones included, and the comments to ignore.
// ---------------------------------------------------------------------------------------------------------------

const PLACEHOLDER = "\u0001";

/** Words after which a `/` starts a regular expression and not a division. */
const REGEX_AFTER_WORD = new Set(["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do"]);

function skipRegex(src, i) {
  let j = i + 1;
  let inClass = false;
  while (j < src.length) {
    const c = src[j];
    if (c === "\\") j += 2;
    else if (c === "\n") return i + 1;
    else {
      if (c === "[") inClass = true;
      else if (c === "]") inClass = false;
      else if (c === "/" && !inClass) {
        j++;
        while (/[a-z]/.test(src[j] ?? "")) j++;
        return j;
      }
      j++;
    }
  }
  return i + 1;
}

/**
 * Walks `src` from `from`. With `nested` it stops at the closer that has no opener (the `}` of a `${`) and returns
 * its index; otherwise it returns the end of the source. Pushes every literal and comment into `out`.
 */
function scanCode(src, from, out, nested, stopAtSemicolon = false) {
  let depth = 0;
  let i = from;
  let prev = "";
  while (i < src.length) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      const end = src.indexOf("\n", i);
      const stop = end === -1 ? src.length : end;
      out.comments.push([i, stop]);
      i = stop;
      continue;
    }
    if (c === "/" && d === "*") {
      const end = src.indexOf("*/", i + 2);
      const stop = end === -1 ? src.length : end + 2;
      out.comments.push([i, stop]);
      i = stop;
      continue;
    }
    if (c === '"' || c === "'") {
      i = readString(src, i, out);
      prev = c;
      continue;
    }
    if (c === "`") {
      i = readTemplate(src, i, out);
      prev = "`";
      continue;
    }
    if (c === "/" && (prev === "" || /^[(,=:[!&|?{;+\-*%<>~^]$/.test(prev) || REGEX_AFTER_WORD.has(prev))) {
      const end = skipRegex(src, i);
      if (end > i + 1) {
        i = end;
        prev = "/re";
        continue;
      }
    }
    if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") {
      if (depth === 0 && nested) return i;
      depth--;
    } else if (c === ";" && depth <= 0 && stopAtSemicolon) return i;
    if (/[\w$]/.test(c)) {
      let j = i;
      while (j < src.length && /[\w$]/.test(src[j])) j++;
      prev = src.slice(i, j);
      i = j;
      continue;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return i;
}

function readString(src, i, out) {
  const quote = src[i];
  let j = i + 1;
  while (j < src.length && src[j] !== quote && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
  out.literals.push({ start: i, end: j + 1, quote, tag: "", text: src.slice(i + 1, j), exprs: [], segs: [[i + 1, j]] });
  return j + 1;
}

function readTemplate(src, i, out) {
  let j = i + 1;
  let text = "";
  let segStart = j;
  const exprs = [];
  const segs = [];
  while (j < src.length && src[j] !== "`") {
    if (src[j] === "\\") {
      text += src.slice(j, j + 2);
      j += 2;
    } else if (src[j] === "$" && src[j + 1] === "{") {
      segs.push([segStart, j]);
      const exprStart = j + 2;
      const exprEnd = scanCode(src, exprStart, out, true);
      exprs.push({ start: exprStart, end: exprEnd });
      text += PLACEHOLDER;
      j = exprEnd + 1;
      segStart = j;
    } else {
      text += src[j];
      j++;
    }
  }
  segs.push([segStart, j]);
  const tag = /([A-Za-z_$][\w$.]*)\s*$/.exec(src.slice(Math.max(0, i - 40), i))?.[1] ?? "";
  out.literals.push({ start: i, end: j + 1, quote: "`", tag, text, exprs, segs });
  return j + 1;
}

/** Literals and comments of a TS source, plus the source with comments and literal text blanked (`skeleton`). */
export function tokenize(src) {
  const out = { literals: [], comments: [] };
  scanCode(src, 0, out, false);
  const chars = [...src];
  const blank = (from, to) => {
    for (let k = from; k < to && k < chars.length; k++) if (chars[k] !== "\n") chars[k] = " ";
  };
  for (const [a, b] of out.comments) blank(a, b);
  for (const lit of out.literals) for (const [a, b] of lit.segs) blank(a, b);
  out.skeleton = chars.join("");
  const starts = [0];
  for (let k = 0; k < src.length; k++) if (src[k] === "\n") starts.push(k + 1);
  out.lineAt = (offset) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  out.literals.sort((a, b) => a.start - b.start);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Literal constants: `const NAME = 56` and number members of `const NAME = { … }`.
// ---------------------------------------------------------------------------------------------------------------

export function collectConstants(sources) {
  const names = new Set();
  for (const src of sources) {
    const { skeleton } = tokenize(src);
    const clean = skeleton;
    for (const m of clean.matchAll(/\bconst\s+([A-Z][A-Z0-9_]*)\s*(?::[^=\n]+)?=\s*(-?\d+(?:\.\d+)?)\s*(?:as const)?\s*(?:[;\n]|$)/g)) {
      if (!MIRRORS.has(m[1])) names.add(m[1]);
    }
    for (const m of clean.matchAll(/\bconst\s+([A-Z][A-Z0-9_]*)\s*(?::[^=\n]+)?=\s*\{/g)) {
      if (MIRRORS.has(m[1])) continue;
      const open = m.index + m[0].length - 1;
      const close = balancedEnd(clean, open, "{", "}");
      const body = clean.slice(open, close);
      if (/[\w$"']\s*:\s*-?\d+(?:\.\d+)?\s*[,}\n]/.test(body.replace(/\s+/g, " ") + "\n")) names.add(m[1]);
    }
  }
  return names;
}

function balancedEnd(text, openIdx, open = "(", close = ")") {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    if (text[i] === open) depth++;
    else if (text[i] === close && --depth === 0) return i;
  }
  return text.length;
}

// ---------------------------------------------------------------------------------------------------------------
// Rules on one piece of CSS text. `mode` decides which rule id a finding gets: `css` (css`` blocks, style
// attributes, studio.css), `style` (style.* assignments, cssText, setProperty, styleMap, style=${…}) and `motion`
// (keyframes passed to animate and play).
// ---------------------------------------------------------------------------------------------------------------

const NAMED =
  "white|black|red|blue|green|yellow|gray|grey|navy|teal|cyan|aqua|purple|orange|pink|silver|maroon|olive|lime|fuchsia|magenta";

/** Raw colour literals in a CSS text (the logic of test/no-raw-colour.test.ts, copied: the lint must not import a test). */
export function rawColours(text) {
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, "");
  const found = [];
  for (const m of clean.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) found.push(m[0]);
  for (const m of clean.matchAll(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/g)) found.push(m[0]);
  for (const m of clean.matchAll(new RegExp(`(?<![-\\w."'\\[$])(?:${NAMED})(?![-\\w"'])`, "g"))) found.push(m[0]);
  return found;
}

const blankKeepNewlines = (s) => s.replace(/[^\n]/g, " ");
const isNumber = (s) => /^-?(?:\d+\.?\d*|\.\d+)$/.test(s);

/** Lengths: `12px`, `-0.5em`, not a digit run inside a word, number or hex colour. */
const LENGTH = /(?<![\w.#-])(-?(?:\d+\.?\d*|\.\d+))(px|rem|em|ch|pt)\b/g;

function exprIsLiteral(expr, constants) {
  const bare = expr.replace(/\b(?:SIZE|DUR|SHIFT|OPACITY|SCALE|EASE)\b(?:\.[\w$]+)?/g, " ");
  for (const m of bare.matchAll(/(?<![\w$.])(\d+\.?\d*|\.\d+)(?![\w$])/g)) {
    const n = Number(m[1]);
    if (n !== 0 && n !== 1 && n !== 2) return m[1];
  }
  for (const m of bare.matchAll(/(?<![\w$.])([A-Z][A-Z0-9_]*)\b/g)) if (constants.has(m[1])) return m[1];
  return null;
}

/** Text of a CSS region with at-rule preludes removed, plus the findings the preludes cause. */
function splitPreludes(text, add) {
  let rest = text;
  for (const m of text.matchAll(/@(media|container)\b([^{;]*)\{/g)) {
    const prelude = m[2];
    const kind = m[1];
    const offset = m.index + m[0].indexOf(prelude, `@${kind}`.length);
    rest = rest.slice(0, offset) + blankKeepNewlines(prelude) + rest.slice(offset + prelude.length);
    for (const w of prelude.matchAll(/\b(min|max)-(width|height)\b/g)) add("breakpoint", w[0], offset + w.index);
    const allowed = kind === "container" ? [...BREAKPOINTS, ...ELEMENT_STEPS] : BREAKPOINTS;
    for (const l of prelude.matchAll(LENGTH)) {
      if (Number(l[1]) === 0) continue;
      if (!(l[2] === "px" && allowed.includes(Number(l[1])))) add("breakpoint", l[0], offset + l.index);
    }
  }
  return rest;
}

/**
 * @param {string} text CSS with `\u0001` where a `${…}` was
 * @param {{ mode: "css" | "style" | "motion", exprs: string[], constants: Set<string> }} ctx
 * @returns {{ rule: string, value: string, at: number }[]} offsets into `text`
 */
export function cssFindings(text, ctx) {
  const out = [];
  const mode = ctx.mode;
  const ids = {
    length: mode === "style" ? "length-js" : mode === "motion" ? "motion-js" : "length",
    duration: mode === "style" ? "style-js" : mode === "motion" ? "motion-js" : "duration",
    z: mode === "css" ? "z" : "style-js",
    opacity: mode === "style" ? "style-js" : "opacity",
    transform: mode === "style" ? "style-js" : "transform",
  };
  const add = (rule, value, at) => out.push({ rule, value: String(value).trim().slice(0, 60), at });

  const noComments = text.replace(/\/\*[\s\S]*?\*\//g, blankKeepNewlines);
  for (const c of rawColours(noComments)) add("colour", c, Math.max(0, noComments.indexOf(c)));

  // Strings and url() hold text, not styles.
  const body = splitPreludes(noComments, add)
    .replace(/"[^"\n]*"|'[^'\n]*'/g, blankKeepNewlines)
    .replace(/url\([^)]*\)/g, blankKeepNewlines);

  for (const m of body.matchAll(LENGTH)) if (Number(m[1]) !== 0) add(ids.length, m[0], m.index);

  // `${…}px`: a length built in TypeScript.
  let seen = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== PLACEHOLDER) continue;
    const k = seen++;
    const unit = /^(?:px|rem|em|ch|pt)\b/.exec(body.slice(i + 1));
    const expr = ctx.exprs[k];
    if (unit && expr !== undefined) {
      const lit = exprIsLiteral(expr, ctx.constants);
      if (lit !== null) add(mode === "motion" ? "motion-js" : "length-js", `\${${expr.trim()}}${unit[0]}`, i);
    }
  }

  for (const m of body.matchAll(/(?<![\w.-])(\d+\.?\d*|\.\d+)(ms|s)\b(?![-\w])/g)) if (Number(m[1]) !== 0) add(ids.duration, m[0], m.index);

  for (const m of body.matchAll(/(?<![\w-])(font-size|line-height|font-weight|letter-spacing|font-family|font)\s*:\s*([^;{}]*)/g)) {
    if (!fontValueOk(m[1], m[2])) add("font", `${m[1]}: ${m[2]}`, m.index);
  }
  for (const m of body.matchAll(/(?<![\w-])border(?:-[a-z]+){0,2}-radius\s*:\s*([^;{}]*)/g)) {
    if (hasLiteral(m[1])) add("radius", m[0], m.index);
  }
  for (const m of body.matchAll(/(?<![\w-])z-index\s*:\s*([^;{}]*)/g)) {
    if (/^\s*-?\d+\s*(?:!important)?\s*$/.test(m[1]) || /,\s*-?\d+\s*\)/.test(m[1])) add(ids.z, m[0], m.index);
  }
  for (const m of body.matchAll(/cubic-bezier\(|(?<![\w-])steps\(/g)) add("easing", m[0], m.index);
  for (const m of body.matchAll(/(?<![\w-])(?:animation|transition)(?:-timing-function)?\s*:\s*([^;{}]*)/g)) {
    for (const k of m[1].matchAll(/(?<![\w-])(linear|ease|ease-in|ease-out|ease-in-out)(?![\w-])/g)) add("easing", k[1], m.index);
  }
  for (const m of body.matchAll(/(?<![\w-])opacity\s*:\s*([^;{}]*)/g)) {
    const v = m[1].trim();
    if (/^(?:\d+\.?\d*|\.\d+)%?$/.test(v) && !["0", "1", "0%", "100%"].includes(v.replace(/^0+(?=\.)/, "0"))) add(ids.opacity, m[0], m.index);
  }
  for (const m of body.matchAll(/(?<![\w-])(scale(?:[XYZ]|3d)?)\(/g)) {
    const open = m.index + m[0].length - 1;
    const args = body.slice(open + 1, balancedEnd(body, open)).split(/[\s,]+/).filter(Boolean);
    if (args.some((a) => isNumber(a) && Number(a) !== 0 && Number(a) !== 1)) add(ids.transform, body.slice(m.index, balancedEnd(body, open) + 1), m.index);
  }
  for (const m of body.matchAll(/(?<![\w-])rotate[XYZ]?\(\s*(-?(?:\d+\.?\d*|\.\d+))deg\s*\)/g)) {
    if (Number(m[1]) % 90 !== 0) add(ids.transform, m[0], m.index);
  }
  for (const m of body.matchAll(/(?:linear|conic)-gradient\(\s*(?:from\s+)?(-?(?:\d+\.?\d*|\.\d+))deg/g)) {
    if (Number(m[1]) % 90 !== 0) add(ids.transform, m[0], m.index);
  }
  for (const m of body.matchAll(/color-mix\(/g)) {
    const open = m.index + m[0].length - 1;
    const inner = body.slice(open, balancedEnd(body, open));
    if (/(?:\d+\.?\d*|\.\d+)%/.test(inner)) add("mix", body.slice(m.index, open + inner.length + 1), m.index);
  }
  return out;
}

/** True when a value carries a literal where a token belongs (`var(--af-…)`, `inherit`, 0 and computed values pass). */
function hasLiteral(value) {
  const v = value.replace(/!important/, "");
  if (/calc\(/.test(v) && /var\(--/.test(v)) return false;
  let rest = v;
  for (let at = rest.indexOf("var("); at !== -1; at = rest.indexOf("var(")) {
    rest = rest.slice(0, at) + rest.slice(balancedEnd(rest, at + 3) + 1);
  }
  return rest.replace(new RegExp(`${PLACEHOLDER}|inherit|initial|unset|\\b0\\b|[\\s,/]`, "g"), "") !== "";
}

function fontValueOk(prop, value) {
  const v = value.replace(/!important/, "").trim();
  if (prop === "font") return /^inherit$/.test(v) || /var\(--af-type-/.test(v);
  if (/^\d+\.?\d*lh$/.test(v)) return true;
  if (v === "0") return prop === "font-size" || prop === "line-height";
  return !hasLiteral(v);
}

// ---------------------------------------------------------------------------------------------------------------
// One source file.
// ---------------------------------------------------------------------------------------------------------------

const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const CONTROL_TAGS = /<(button|select|textarea|dialog)\b/g;
const CONTROL_ROLES = /\brole\s*=\s*["']?(?:tab|radio|switch|menu|menuitem|dialog|checkbox)(?=["'\s>]|$)/;

/** Findings of the `control` rule in the text of one literal. */
function controlFindings(text) {
  const out = [];
  const clean = text.replace(/<!--[\s\S]*?-->/g, blankKeepNewlines);
  for (const m of clean.matchAll(CONTROL_TAGS)) out.push({ value: m[0], at: m.index });
  for (const m of clean.matchAll(/<input\b((?:=>|[^>])*)/g)) {
    if (!/\btype\s*=\s*["']?(?:file|hidden)\b/.test(m[1])) out.push({ value: "<input", at: m.index });
  }
  for (const m of clean.matchAll(/<([a-z][\w-]*)\b((?:=>|[^>])*)/g)) {
    // A <button role="tab"> is already one finding for the tag itself.
    if (!m[1].startsWith("af-") && !/^(?:button|input|select|textarea|dialog)$/.test(m[1]) && CONTROL_ROLES.test(m[2])) out.push({ value: `<${m[1]} role=…`, at: m.index });
  }
  return out;
}

/** Ranges of the code that make a literal inside them a style, so its text is read as CSS. */
function styleContexts(skeleton, literals) {
  const ctxs = [];
  const add = (start, end, kind, prop = "", keyed = false) => ctxs.push({ start, end, kind, prop, keyed });
  const rhsEnd = (from) => {
    const o = { literals: [], comments: [] };
    return scanCode(skeleton, from, o, true, true);
  };
  for (const m of skeleton.matchAll(/\.style\.cssText\s*\+?=(?!=)/g)) add(m.index, rhsEnd(m.index + m[0].length), "style");
  for (const m of skeleton.matchAll(/\.style\.([A-Za-z]+)\s*=(?!=)/g)) {
    if (m[1] === "cssText") continue;
    add(m.index, rhsEnd(m.index + m[0].length), "style", kebab(m[1]));
  }
  for (const m of skeleton.matchAll(/\.style\.setProperty\s*\(/g)) {
    const open = m.index + m[0].length - 1;
    const first = literals.find((l) => l.start > open && /^\s*$/.test(skeleton.slice(open + 1, l.start)));
    add(open, balancedEnd(skeleton, open), "style", first ? first.text : "", false);
    ctxs[ctxs.length - 1].skip = first;
    ctxs[ctxs.length - 1].afterName = first ? first.end - open : undefined;
  }
  for (const m of skeleton.matchAll(/(?<![\w$])styleMap\s*\(/g)) {
    const open = m.index + m[0].length - 1;
    add(open, balancedEnd(skeleton, open), "style", "", true);
  }
  for (const m of skeleton.matchAll(/(?<![\w$])(?:animate|play)\s*\(/g)) {
    const open = m.index + m[0].length - 1;
    add(open, balancedEnd(skeleton, open), "motion", "", true);
  }
  return ctxs;
}

/** The property name written before a literal in an object (`{ width: "12px" }`), or "". */
function keyBefore(lit, skeleton, literals) {
  const before = skeleton.slice(Math.max(0, lit.start - 80), lit.start);
  const ident = /(?:^|[{,\s])([A-Za-z_$][\w$]*)\s*:\s*(?:\w+\s*\?\s*)?$/.exec(before);
  if (ident) return kebab(ident[1]);
  const quoted = /["']\s*:\s*$/.exec(before);
  if (quoted) {
    const end = lit.start - (before.length - quoted.index) + 1;
    const key = literals.find((l) => l.end === end);
    if (key && /^[A-Za-z-][\w-]*$/.test(key.text)) return kebab(key.text);
  }
  return "";
}

/**
 * Scans one source file.
 * @param {string} path path relative to `frontend/`
 * @param {string} source file text
 * @param {{ constants?: Set<string>, rules?: Set<string> | null }} [options] `rules`: only these rule ids count
 * @returns {{ path: string, line: number, rule: string, value: string }[]}
 */
export function scanFile(path, source, options = {}) {
  const constants = options.constants ?? collectConstants([source]);
  const found = [];
  const push = (rule, value, line) => {
    if (options.rules && !options.rules.has(rule)) return;
    found.push({ path, line, rule, value });
  };

  if (path.endsWith(".css")) {
    for (const f of cssFindings(source, { mode: "css", exprs: [], constants })) push(f.rule, f.value, lineIn(source, f.at, 1));
    return found;
  }

  const tok = tokenize(source);
  const { literals, skeleton } = tok;
  const ctxs = styleContexts(skeleton, literals);
  const inComponents = path.startsWith("src/components/");

  for (const ctx of ctxs) {
    const inner = skeleton.slice(ctx.start, ctx.end);
    const mode = ctx.kind;
    if (ctx.prop === "z-index" && mode === "style" && !ctx.keyed) {
      const rhs = ctx.afterName === undefined ? inner.replace(/^[^=]*=/, "") : inner.slice(ctx.afterName);
      const clearing = ctx.afterName === undefined ? /^\s*(?:""|'')\s*$/ : /^\s*,\s*(?:""|'')\s*\)$/;
      if (!clearing.test(rhs)) push("style-js", "z-index", tok.lineAt(ctx.start));
    }
    for (const m of inner.matchAll(/(?<![\w$-])(zIndex|z-index)\s*:\s*[^,}\s]+/g)) {
      if (mode === "style" && !/^(zIndex|z-index)\s*:\s*["']{2}$/.test(m[0])) push("style-js", "z-index", tok.lineAt(ctx.start + m.index));
    }
    for (const m of inner.matchAll(/(?<![\w$-])opacity\s*:\s*(\[[^\]]*\]|[^,}\n]*)/g)) {
      const bad = [...m[1].matchAll(/(?<![\w$.])(\d+\.\d+|\.\d+|[2-9]\d*|1\d+)(?![\w$])/g)].some((n) => Number(n[1]) !== 0 && Number(n[1]) !== 1);
      if (bad) push(mode === "motion" ? "opacity" : "style-js", `opacity: ${m[1].trim()}`, tok.lineAt(ctx.start + m.index));
    }
    if (ctx.prop === "opacity" && mode === "style") {
      const rhs = inner.replace(/^[^=]*=/, "").trim();
      if (isNumber(rhs) && Number(rhs) !== 0 && Number(rhs) !== 1) push("style-js", `opacity = ${rhs}`, tok.lineAt(ctx.start));
    }
    if (mode === "motion") {
      for (const m of inner.matchAll(/(?<![\w$-])(duration|delay)\s*:\s*([^,}\n]+)/g)) {
        const v = m[2].trim();
        const bareConst = /^-?[A-Z][A-Z0-9_]*(?:\.[\w$]+)?$/.exec(v);
        const literal = isNumber(v) && Number(v) !== 0;
        const constant = bareConst && constants.has(v.replace(/^-/, "").split(".")[0]);
        if (literal || constant) push("motion-js", `${m[1]}: ${v}`, tok.lineAt(ctx.start + m.index));
      }
    }
  }

  const styleBindingRanges = [];
  literals.forEach((lit) => {
    const baseLine = tok.lineAt(lit.start);
    // Markup: controls in any string or template literal, outside the components that own the native element.
    if (!inComponents) {
      for (const f of controlFindings(lit.text)) push("control", f.value, baseLine + countLines(lit.text, f.at));
      if (/^(?:button|input|select|textarea|dialog)$/.test(lit.text) && /createElement\s*\(\s*$/.test(skeleton.slice(0, lit.start))) {
        push("control", `createElement("${lit.text}")`, baseLine);
      }
    }
    // `style=${…}` bindings make the literals inside the expression styles.
    let k = 0;
    for (let i = 0; i < lit.text.length; i++) {
      if (lit.text[i] !== PLACEHOLDER) continue;
      if (/\bstyle\s*=\s*["']?$/.test(lit.text.slice(0, i))) {
        const e = lit.exprs[k];
        if (e) styleBindingRanges.push({ start: e.start, end: e.end, kind: "style", prop: "", keyed: false });
      }
      k++;
    }
  });

  const allCtx = [...ctxs, ...styleBindingRanges];
  const region = (lit, text, mode, lineBase, startAt = 0) => {
    const before = lit.text.slice(0, startAt);
    const exprOffset = [...before].filter((c) => c === PLACEHOLDER).length;
    const exprs = lit.exprs.map((e) => source.slice(e.start, e.end)).slice(exprOffset);
    for (const f of cssFindings(text, { mode, exprs, constants })) push(f.rule, f.value, lineBase + countLines(text, f.at));
  };

  for (const lit of literals) {
    const baseLine = tok.lineAt(lit.start);
    if (lit.tag === "css") {
      region(lit, lit.text, "css", baseLine);
      continue;
    }
    // Static style attributes and <style> blocks inside any literal.
    for (const m of lit.text.matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      const value = m[1] ?? m[2];
      region(lit, value, "css", baseLine + countLines(lit.text, m.index), m.index + m[0].indexOf(value));
    }
    for (const m of lit.text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)) {
      region(lit, m[1], "css", baseLine + countLines(lit.text, m.index), m.index + m[0].indexOf(m[1]));
    }
    // Literals inside a style context: the innermost range decides.
    const owners = allCtx.filter((c) => lit.start >= c.start && lit.end <= c.end).sort((a, b) => a.end - a.start - (b.end - b.start));
    const owner = owners[0];
    if (!owner || owner.skip === lit) continue;
    const key = owner.keyed ? keyBefore(lit, skeleton, literals) : owner.prop;
    const text = key ? `${key}: ${lit.text}` : lit.text;
    const mode = owner.kind === "motion" ? "motion" : "style";
    const shift = key ? key.length + 2 : 0;
    const exprs = lit.exprs.map((e) => source.slice(e.start, e.end));
    for (const f of cssFindings(text, { mode, exprs, constants })) push(f.rule, f.value, baseLine + countLines(text, Math.max(0, f.at - shift)));
  }
  found.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule));
  return found;
}

function countLines(text, upTo) {
  let n = 0;
  for (let i = 0; i < upTo && i < text.length; i++) if (text[i] === "\n") n++;
  return n;
}

const lineIn = (text, at, base) => base + countLines(text, at);

// ---------------------------------------------------------------------------------------------------------------
// The tree.
// ---------------------------------------------------------------------------------------------------------------

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.(ts|css)$/.test(name) ? [path] : [];
  });
}

/**
 * Scans a set of files.
 * @param {{ path: string, source: string }[]} files every `.ts` and `.css` under `src/`, paths relative to frontend/
 * @returns {{ findings: object[], counts: Record<string, Record<string, number>> }}
 */
export function scanTree(files) {
  const scanned = files.filter((f) => isScanned(f.path));
  const constants = collectConstants(scanned.filter((f) => f.path.endsWith(".ts")).map((f) => f.source));
  const findings = [];
  const counts = {};
  for (const f of scanned) {
    const rules = f.path === "src/styles/sizes.ts" ? SIZES_RULES : null;
    for (const hit of scanFile(f.path, f.source, { constants, rules })) {
      findings.push(hit);
      counts[f.path] ??= {};
      counts[f.path][hit.rule] = (counts[f.path][hit.rule] ?? 0) + 1;
    }
  }
  return { findings, counts };
}

/** One problem per file and rule, with the token to use and every finding's line. */
export function report(findings) {
  const groups = new Map();
  for (const f of findings) {
    const key = `${f.path}\u0000${f.rule}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  return [...groups.values()].map((hits) => {
    const { path, rule } = hits[0];
    const lines = hits.map((f) => `${f.path}:${f.line} ${f.rule} ${f.value}`);
    return `${path}: ${hits.length} ${rule} finding(s) (token: ${HINTS[rule] ?? "see the design system"})\n    ${lines.join("\n    ")}`;
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(fileURLToPath(import.meta.url), "../..");
  const files = walk(join(root, "src")).map((p) => ({ path: relative(root, p).split("\\").join("/"), source: readFileSync(p, "utf8") }));
  const { findings } = scanTree(files);
  const problems = report(findings);
  if (problems.length) {
    console.error(`check-tokens: ${problems.length} problem(s)\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`check-tokens: ok (${files.length} files, 0 findings)`);
}
