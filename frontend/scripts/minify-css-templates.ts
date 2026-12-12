import type { Plugin } from "vite";

// a comment is matched as a token of its own, so an apostrophe in a comment never opens a "string"
// that would keep the rest of the stylesheet unminified
const TOKEN = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\*[\s\S]*?\*\/)/;

/** Comments out, whitespace runs to one space, no space around braces and semicolons; quoted strings stay as written. */
function squeeze(css: string): string {
  return css
    .split(TOKEN)
    .map((part, i) => (i % 2 ? (part.startsWith("/*") ? " " : part) : part))
    .join("")
    .split(TOKEN)
    .map((part, i) => (i % 2 ? part : part.replace(/\s+/g, " ").replace(/ ?([{};]) ?/g, "$1")))
    .join("");
}

/**
 * Shrinks the text of every css`...` template. esbuild leaves template literals alone, so the
 * indentation and comments of every component stylesheet would ship to the browser. Interpolations
 * (`${...}`) are copied untouched. A template with a nested backtick inside an interpolation is left as written.
 */
export function minifyCssTemplates(code: string): string {
  let out = "";
  let at = 0;
  for (const start of code.matchAll(/\bcss`/g)) {
    if (start.index < at) continue;
    const body = start.index + start[0].length;
    const pieces: string[] = [];
    let seg = "";
    let i = body;
    let ok = false;
    while (i < code.length) {
      const c = code[i];
      if (c === "\\") {
        seg += c + (code[i + 1] ?? "");
        i += 2;
      } else if (c === "`") {
        ok = true;
        break;
      } else if (c === "$" && code[i + 1] === "{") {
        let depth = 1;
        let j = i + 2;
        while (j < code.length && depth > 0 && code[j] !== "`") {
          if (code[j] === "{") depth++;
          else if (code[j] === "}") depth--;
          j++;
        }
        if (depth > 0) break;
        pieces.push(seg, code.slice(i, j));
        seg = "";
        i = j;
      } else {
        seg += c;
        i++;
      }
    }
    if (!ok) continue;
    pieces.push(seg);
    // static parts sit at even positions; the first and the last are trimmed
    const last = pieces.length - 1;
    const squeezed = pieces.map((p, k) => {
      if (k % 2) return p;
      const s = squeeze(p);
      return k === 0 ? s.trimStart() : k === last ? s.trimEnd() : s;
    });
    out += code.slice(at, body) + squeezed.join("");
    at = i;
  }
  return out + code.slice(at);
}

/** Build only: tests and the dev server keep the readable source. */
export function minifyCss(): Plugin {
  return {
    name: "artframe-minify-css-templates",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      if (!id.endsWith(".ts") || id.includes("node_modules") || !code.includes("css`")) return null;
      return { code: minifyCssTemplates(code), map: null };
    },
  };
}
