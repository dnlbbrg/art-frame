import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Design system 2: views and components use semantic tokens only, and nothing is blue.
 * Scans the CSS of every element (css`` blocks and style attributes) in src/views, src/components
 * and the shell for raw colours, and tokens.css for any blue hue. Device data (the six e-ink inks,
 * contain background values) lives in TypeScript outside CSS and is not styling, so it is not scanned.
 */

const root = join(__dirname, "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return path.endsWith(".ts") ? [path] : [];
  });
}

const SCANNED = [...files(join(root, "src/views")), ...files(join(root, "src/components")), join(root, "src/app-shell.ts")];

/** CSS that an element renders: css`` blocks plus inline style attributes. */
export function cssOf(source: string): string[] {
  const out: string[] = [];
  for (const m of source.matchAll(/css`([\s\S]*?)`/g)) out.push(m[1] ?? "");
  for (const m of source.matchAll(/style="([^"]*)"/g)) out.push(m[1] ?? "");
  return out;
}

const NAMED = "white|black|red|blue|green|yellow|gray|grey|navy|teal|cyan|aqua|purple|orange|pink|silver|maroon|olive|lime|fuchsia|magenta";

/** Raw colour literals in a CSS text, comments removed. */
export function rawColours(text: string): string[] {
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: string[] = [];
  for (const m of clean.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) found.push(m[0]);
  for (const m of clean.matchAll(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/g)) found.push(m[0]);
  for (const m of clean.matchAll(new RegExp(`(?<![-\\w."'\\[$])(?:${NAMED})(?![-\\w"'])`, "g"))) found.push(m[0]);
  return found;
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  let v = hex.slice(1);
  if (v.length === 3 || v.length === 4) v = [...v.slice(0, 3)].map((c) => c + c).join("");
  const [r = 0, g = 0, b = 0] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s, l };
}

/** A colour reads as blue when its hue sits between cyan and violet with real saturation. */
export function isBlue(hex: string): boolean {
  const { h, s } = hexToHsl(hex);
  return s > 0.12 && h >= 180 && h <= 265;
}

describe("no raw colours in views and components", () => {
  it("finds the planted cases in the detector itself", () => {
    expect(rawColours("color: #fff; background: rgb(0 0 0 / .2); border-color: white;")).toEqual(["#fff", "rgb(", "white"]);
    expect(rawColours("white-space: nowrap; .note.red {} [tone=\"yellow\"] var(--af-text)")).toEqual([]);
    expect(isBlue("#1d4f9e")).toBe(true);
    expect(isBlue("#009ac7")).toBe(true);
    expect(isBlue("#8a2430")).toBe(false);
    expect(isBlue("#2a2623")).toBe(false);
  });

  it.each(SCANNED.map((f) => [relative(root, f), f]))("%s uses only semantic tokens", (_name, path) => {
    const hits = cssOf(readFileSync(path, "utf8")).flatMap(rawColours);
    expect(hits).toEqual([]);
  });

  it("no token, class or value names blue anywhere in the frontend source", () => {
    const offenders = [...files(join(root, "src")), join(root, "src/styles/tokens.css")]
      .filter((f) => /--af-[\w-]*blue|--af-[\w-]*\b(?:yellow|green|red)\b/.test(readFileSync(f, "utf8")))
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });

  it("tokens.css holds no blue hue, light or dark", () => {
    const tokens = readFileSync(join(root, "src/styles/tokens.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const hex = [...tokens.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0]);
    const rgb = [...tokens.matchAll(/rgb\((\d+) (\d+) (\d+)/g)].map(
      (m) => `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`,
    );
    expect(hex.length).toBeGreaterThan(40);
    expect([...hex, ...rgb].filter(isBlue)).toEqual([]);
  });

  it("frame colours are physical: the dark theme never redefines them", () => {
    const tokens = readFileSync(join(root, "src/styles/tokens.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const dark = tokens.slice(tokens.indexOf(":host([dark])"));
    expect(dark.length).toBeGreaterThan(100);
    expect(dark.match(/--af-frame-(?:black|walnut(?!-ring)|mat)[\w-]*\s*:/g) ?? []).toEqual([]);
  });
});
