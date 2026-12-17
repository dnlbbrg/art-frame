import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Stylesheet text with its layout removed, so a test matches declarations and not line breaks.
 * Comments are dropped, every run of whitespace becomes one space and each top level rule
 * (an @media block counts as one) starts its own line. `a {\n  b: c;\n}` reads `a { b: c; }`.
 */
export function flatCss(text: string): string {
  const flat = text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .trim();
  let depth = 0;
  let out = "";
  for (const ch of flat) {
    if (ch === "{") depth++;
    out += ch;
    if (ch === "}" && --depth === 0) out += "\n";
  }
  return out.replace(/\n +/g, "\n");
}

/** The flattened text of the given files under `dir`, joined. */
export function readFlatCss(dir: string, ...files: string[]): string {
  return flatCss(files.map((f) => readFileSync(join(dir, f), "utf8")).join("\n"));
}

const ruleMatcher = (selector: string, flags: string): RegExp => {
  const esc = selector
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[{};] ?)${esc} \\{([^}]*)\\}`, flags);
};

/** The declarations of the first rule whose selector list is exactly `selector`, in `flatCss` text. */
export function cssRule(css: string, selector: string): string {
  return ruleMatcher(selector, "m").exec(css)?.[1]?.trim() ?? "";
}

/** The declarations of every rule whose selector list is exactly `selector`, in source order, joined. */
export function cssRules(css: string, selector: string): string {
  return [...css.matchAll(ruleMatcher(selector, "gm"))].map((m) => m[1]!.trim()).join(" ");
}

/** Source text with its layout removed: every run of whitespace becomes one space. */
export function flatSource(text: string): string {
  return text.replace(/\s+/g, " ");
}

/** The flattened text of every .ts file in `dir`, so a check survives code moving between sibling modules. */
export function readAreaSource(dir: string): string {
  return flatSource(
    readdirSync(dir)
      .filter((f) => f.endsWith(".ts"))
      .sort()
      .map((f) => readFileSync(join(dir, f), "utf8"))
      .join("\n"),
  );
}
