/**
 * Helpers the gates in lab/gates share: colour tokens resolved without a browser, the CSS rules of a
 * component source, and a walk through open shadow roots. The files in lab/gates are all run as gates, so
 * shared code lives here.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// shortcut: a small token reader of its own, because look-gate.mjs runs its checks and awaits the gates when it is
// the entry point, so a gate that imports it would wait on itself; upgrade when look-gate.mjs splits its maths out
const here = dirname(fileURLToPath(import.meta.url));
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]) => 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

function block(css, selector) {
  const start = css.indexOf(`${selector} {`);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(css.indexOf("{", start) + 1, i);
  }
  throw new Error(`no ${selector} block`);
}
const declarations = (body) => new Map([...body.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().replace(/\s+/g, " ")]));

/** The tokens of tokens.css per theme: the dark map holds the light values it does not override. */
export function themes(css = readFileSync(join(here, "../src/styles/tokens.css"), "utf8") + readFileSync(join(here, "../src/styles/tokens-features.css"), "utf8")) {
  const light = declarations([...css.matchAll(/^:host \{/gm)].map((m) => block(css.slice(m.index), ":host")).join("\n")); /* tokens.css and tokens-features.css share the light theme */
  return { light, dark: new Map([...light, ...declarations(block(css, ":host([dark])"))]) };
}

/** `#rrggbb` or `rgb()` of a token in one theme, following var() chains; null when it is not a plain colour. */
export function colourOf(name, vars) {
  let value = vars.get(name);
  for (let i = 0; i < 20 && value !== undefined; i++) {
    const ref = /^var\((--[\w-]+)\)$/.exec(value.trim());
    if (!ref) break;
    value = vars.get(ref[1]);
  }
  if (value === undefined) return null;
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
  const rgb = /^rgb\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)\s*\)$/.exec(value.trim());
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

/** The contrast of two tokens in both themes: [{ theme, ratio }]; a token that is not a plain colour throws. */
export function ratios(a, b) {
  return Object.entries(themes()).map(([theme, vars]) => {
    const [x, y] = [colourOf(a, vars), colourOf(b, vars)];
    if (!x || !y) throw new Error(`${theme}: ${a} or ${b} is not a plain colour`);
    return { theme, ratio: contrast(x, y) };
  });
}

/** `[{ selector, body }]` of the CSS inside the css`` templates of a component source, comments removed. */
export function cssRules(file) {
  const src = readFileSync(file, "utf8");
  const css = [...src.matchAll(/css`([\s\S]*?)`/g)]
    .map((m) => m[1])
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, " "), body: m[2].replace(/\s+/g, " ").trim() }));
}

export const componentFile = (ctx, name) => join(ctx?.srcDir ?? join(here, "../src"), "components", `${name}.ts`);

/**
 * Source of the function a gate runs inside the page: every element below `root` including those in open shadow
 * roots. A string, because Playwright serialises the function it is given.
 */
export const DEEP_ALL = `function deepAll(root) {
  const out = [];
  const walk = (node) => {
    for (const el of node.querySelectorAll("*")) {
      out.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(root);
  return out;
}`;
