import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isScanned,
  report,
  scanFile,
  scanTree,
  // @ts-expect-error plain ESM script without types
} from "../scripts/check-tokens.mjs";

type Finding = { path: string; line: number; rule: string; value: string };

const VIEW = "src/views/wall/x.ts";
const rulesOf = (source: string, path = VIEW): string[] => (scanFile(path, source) as Finding[]).map((f) => f.rule);
const css = (body: string): string => `const s = css\`${body}\`;`;
const html = (body: string): string => `render() { return html\`${body}\`; }`;

describe("check-tokens: every rule rejects its sample", () => {
  const rejected: [string, string, string][] = [
    ["length", css("padding: 6px;"), "length"],
    ["breakpoint (container, off by one)", css("@container (max-width: 599px) { a { color: red2; } }"), "breakpoint"],
    ["breakpoint (min/max-width instead of range syntax)", css("@media (max-width: 600px) { a { gap: 0; } }"), "breakpoint"],
    ["length-js (literal constant)", "const SELBAR_H = 56;\n" + html("<div style=${`height:${SELBAR_H}px`}></div>"), "length-js"],
    ["length-js (arithmetic)", css("left: ${x - 28}px;"), "length-js"],
    ["length-js (style binding)", html("<i style=${`--_w:${w * 0.65}px`}></i>"), "length-js"],
    ["style-js (zIndex)", "el.style.zIndex = String(z);", "style-js"],
    ["style-js (setProperty z-index)", 'el.style.setProperty("z-index", "3");', "style-js"],
    ["style-js (scale)", 'el.style.transform = "scale(0.9)";', "style-js"],
    ["font", css("font-weight: 600;"), "font"],
    ["radius", css("border-radius: 10px;"), "radius"],
    ["z", css("z-index: 3;"), "z"],
    ["duration", css("transition: opacity 150ms var(--af-ease-out);"), "duration"],
    ["easing", css("transition: opacity var(--af-dur-fast) linear;"), "easing"],
    ["opacity", css("opacity: 0.85;"), "opacity"],
    ["opacity (keyframes)", "animate(el, [{ opacity: 0.85 }], { duration: DUR.fast });", "opacity"],
    ["transform (scale)", css("transform: scale(1.03);"), "transform"],
    ["transform (rotate)", css("transform: rotate(28deg);"), "transform"],
    ["mix", css("background: color-mix(in srgb, var(--af-text) 12%, transparent);"), "mix"],
    ["colour (css)", css("color: #fff;"), "colour"],
    ["control (html block)", html("<button>Ok</button>"), "control"],
    ["control (plain string)", 'function bar() { return "<button class=x>Ok</button>"; }', "control"],
    ["control (insertAdjacentHTML)", 'host.insertAdjacentHTML("afterbegin", "<button>");', "control"],
    ["control (createElement)", 'const t = document.createElement("textarea");', "control"],
    ["control (role on a div)", html('<div role="tab">A</div>'), "control"],
    ["motion-js (literal duration)", "animate(el, kf, { duration: 140 });", "motion-js"],
    ["motion-js (literal constant)", "const THROUGH_IN = { page: 140 };\nanimate(el, kf, { duration: THROUGH_IN.page });", "motion-js"],
    ["motion-js (px in keyframes)", 'animate(el, [{ transform: "translateY(8px)" }], { duration: DUR.fast });', "motion-js"],
  ];
  it.each(rejected)("%s", (_name, source, rule) => {
    expect(rulesOf(source)).toContain(rule);
  });

  it("colour is found in studio.css", () => {
    const hits = scanFile("src/editor/studio.css", ".a { color: #fff; }") as Finding[];
    expect(hits.map((f) => f.rule)).toEqual(["colour"]);
  });

  it("finds raw lengths in studio.css with a line number", () => {
    const hits = scanFile("src/editor/studio.css", ".a {\n  gap: 4px;\n}\n.b {\n  gap: 8px;\n}") as Finding[];
    expect(hits.map((f) => f.line)).toEqual([2, 5]);
  });
});

describe("check-tokens: every exception passes", () => {
  const accepted: [string, string][] = [
    ["zero", css("margin: 0px; gap: 0;")],
    ["percent", css("width: 100%;")],
    ["lh", css("height: 1lh;")],
    ["measured length", css("left: ${rect.width}px;")],
    ["rounded length", css("left: ${Math.round(x)}px;")],
    ["SIZE mirror", css("height: ${SIZE.gap}px;")],
    ["calc over tokens", css("margin: calc(-1 * var(--af-space-2));")],
    ["svg geometry", html('<svg><path stroke-width="1.75" d="M0 0"></path></svg>')],
    ["file input", html('<input type="file" hidden>')],
    ["hidden input", html('<input type="hidden" name="x">')],
    ["media in range syntax", css("@media (width < 600px) { a { gap: var(--af-space-2); } }")],
    ["container in range syntax", css("@container (width < 48px) { a { gap: var(--af-space-2); } }")],
    ["scale one", css("transform: scale(1);")],
    ["quarter turn", css("transform: rotate(180deg);")],
    ["keyframe offset", css("@keyframes k { 50% { opacity: var(--af-opacity-dim); } }")],
    ["DUR mirror", "animate(el, kf, { duration: DUR.fast });"],
    ["timer constant", "const SAVE_DELAY_MS = 600;\nsetTimeout(save, SAVE_DELAY_MS);"],
    ["tokens", css("font-size: var(--af-type-md); border-radius: var(--af-radius-sm); z-index: var(--af-z-local-1);")],
    ["clearing a style", 'el.style.zIndex = "";'],
    ["an af- element with a role", html('<af-menu role="menu"></af-menu>')],
    ["a comment", "// <button> and padding: 6px\n/* z-index: 3 */"],
  ];
  it.each(accepted)("%s", (_name, source) => {
    expect(rulesOf(source)).toEqual([]);
  });

  it("a native element inside src/components is allowed", () => {
    expect(rulesOf(html("<button>Ok</button>"), "src/components/af-button.ts")).toEqual([]);
  });

  it("a raw length in src/data is not scanned", () => {
    expect(isScanned("src/data/x.ts")).toBe(false);
    expect(scanTree([{ path: "src/data/x.ts", source: css("padding: 6px;") }]).findings).toEqual([]);
  });

  it("sizes.ts is a mirror: literals pass, a colour does not", () => {
    const tree = scanTree([{ path: "src/styles/sizes.ts", source: css("padding: 6px; color: #fff;") }]);
    expect(tree.findings.map((f: Finding) => f.rule)).toEqual(["colour"]);
  });
});

describe("check-tokens: nested templates", () => {
  it("finds a length inside a nested css block and the z-index after it", () => {
    const rules = rulesOf(css("${on ? css`gap: 4px` : \"\"} z-index: 3;"));
    expect(rules).toContain("length");
    expect(rules).toContain("z");
  });

  it("finds a button after an html block with a nested html block", () => {
    const rules = rulesOf(html("${items.map((i) => html`<span>${i}</span>`)}<button>x</button>"));
    expect(rules).toEqual(["control"]);
  });

  it("a backtick inside a ${} string does not end the block early", () => {
    const rules = rulesOf(html('${"`"}<button>x</button>'));
    expect(rules).toEqual(["control"]);
  });

  it("a division and a regular expression do not confuse the tokenizer", () => {
    const source = 'const r = a / b; const q = /["\'`]/g; const t = html`<button></button>`;';
    expect(rulesOf(source)).toEqual(["control"]);
  });
});

describe("check-tokens: zero tolerance", () => {
  it("reports every finding with its line and the token to use", () => {
    const tree = scanTree([{ path: "src/views/wall/x.ts", source: css("padding: 6px;\n  z-index: 3;") }]);
    expect(tree.counts).toEqual({ "src/views/wall/x.ts": { length: 1, z: 1 } });
    const problems = report(tree.findings) as string[];
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("src/views/wall/x.ts:1 length 6px");
    expect(problems[0]).toContain("--af-space-*");
    expect(problems[1]).toContain("--af-z-*");
  });

  it("the script fails on one planted finding and passes on a clean tree", () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "check-tokens-")));
    try {
      mkdirSync(join(root, "scripts"));
      mkdirSync(join(root, "src/views/wall"), { recursive: true });
      writeFileSync(join(root, "scripts/check-tokens.mjs"), readFileSync(join(__dirname, "../scripts/check-tokens.mjs")));
      writeFileSync(join(root, "src/views/wall/x.ts"), css("padding: var(--af-space-2);"));
      const run = () => execFileSync("node", [join(root, "scripts/check-tokens.mjs")], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      expect(run()).toContain("0 findings");
      writeFileSync(join(root, "src/views/wall/x.ts"), css("padding: 6px;"));
      expect(run).toThrow(/x\.ts:1 length 6px/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("check-tokens: scope", () => {
  const root = join(__dirname, "..");
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return walk(path);
      return /\.(ts|css)$/.test(name) ? [path] : [];
    });
  const real = walk(join(root, "src")).map((p) => ({ path: relative(root, p).split("\\").join("/"), source: readFileSync(p, "utf8") }));

  it("a new file anywhere in src is scanned unless NOT_SCANNED names it", () => {
    for (const p of ["src/components/af-new.ts", "src/views/wall/new.ts", "src/views/new-top.ts", "src/editor/new.ts", "src/app-shell.ts", "src/styles/sizes.ts"]) expect(isScanned(p), p).toBe(true);
    for (const p of ["src/editor/recipe.ts", "src/editor/mat-boards.ts", "src/editor/gl.ts", "src/api/contract.ts", "src/i18n/index.ts", "src/styles/tokens.css"]) expect(isScanned(p), p).toBe(false);
  });

  it("the real tree has no finding", () => {
    expect(report(scanTree(real).findings)).toEqual([]);
  });
});
