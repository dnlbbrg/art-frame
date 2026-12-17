import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { colorsFor } from "../src/data/frame-specs";

/**
 * Every `var(--af-*)` the panel reads without a fallback is declared somewhere in the source (tokens.css, a host
 * style or a `setProperty`). A token retired by a rename (`--af-ink`, `--af-paper`, `--af-sheet`)
 * would otherwise resolve to nothing and silently drop a colour or a background.
 */

const src = join(__dirname, "../src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|css)$/.test(path) ? [path] : [];
  });
}

export function undeclared(sources: string[]): string[] {
  const text = sources.join("\n");
  const declared = new Set([...text.matchAll(/(--af-[\w-]+)\s*:|["'`](--af-[\w-]+)["'`]/g)].map((m) => m[1] ?? m[2]));
  const used = new Set([...text.matchAll(/var\(\s*(--af-[\w-]+)\s*\)/g)].map((m) => m[1] as string));
  return [...used].filter((u) => !declared.has(u)).sort();
}

describe("token names", () => {
  it("finds a planted retired token", () => {
    expect(undeclared([":host { --af-text: #000; }", "a { color: var(--af-text); background: var(--af-paper); border: var(--af-w, 1px) solid; }"])).toEqual(["--af-paper"]);
  });

  it("every token the panel reads is declared", () => {
    expect(undeclared(files(src).map((f) => readFileSync(f, "utf8")))).toEqual([]);
  });

  it("declares a face, lit and shade token for every frame colour, and the retired --af-bezel is gone", () => {
    // af-frame reads var(--af-frame-${color}), var(--af-frame-${color}-hi) and -lo by name, so the scan above misses them
    const tokens = readFileSync(join(src, "styles/tokens-features.css"), "utf8") + readFileSync(join(src, "styles/tokens.css"), "utf8");
    const colours = [...new Set(([1, 2] as const).flatMap((gen) => colorsFor(gen)))];
    const missing = colours.flatMap((c) => [`--af-frame-${c}`, `--af-frame-${c}-hi`, `--af-frame-${c}-lo`]).filter((name) => !new RegExp(`${name}\\s*:`).test(tokens));
    expect(missing).toEqual([]);
    expect(["--af-frame-mat", "--af-frame-mat-cut"].filter((name) => !new RegExp(`${name}\\s*:`).test(tokens))).toEqual([]);
    expect(files(src).filter((f) => /--af-bezel\s*[:)]/.test(readFileSync(f, "utf8")))).toEqual([]);
  });

  describe("foundation tokens", () => {
    const css = readFileSync(join(src, "styles/tokens-features.css"), "utf8") + readFileSync(join(src, "styles/tokens.css"), "utf8");
    const darkAt = css.indexOf(":host([dark])");
    const narrowAt = css.indexOf(':host([size="narrow"])');
    const light = css.slice(0, darkAt);
    const dark = css.slice(darkAt, narrowAt);
    const narrow = css.slice(narrowAt);
    const declared = (block: string, name: string): boolean => new RegExp(`(^|\\s)${name}\\s*:`).test(block);

    const everywhere = [
      // scales: lines, sizes, radius, z, widths
      "--af-line-w",
      "--af-rule-w",
      "--af-sweep-w",
      "--af-focus-offset",
      "--af-drop-offset",
      "--af-border-dashed",
      "--af-border-drop",
      "--af-border-select",
      "--af-row-h",
      "--af-icon-xs",
      "--af-icon-sm",
      "--af-icon-lg",
      "--af-mark",
      "--af-mark-lg",
      "--af-handle-hit",
      "--af-thumb-xs",
      "--af-thumb-sm",
      "--af-thumb-md",
      "--af-thumb-lg",
      "--af-frame-mini",
      "--af-tile-min",
      "--af-tile-caption",
      "--af-tile-max",
      "--af-gutter-medium",
      "--af-gutter-narrow",
      "--af-section-gap",
      "--af-card-pad",
      "--af-row-pad-y",
      "--af-inset-top",
      "--af-inset-bottom",
      "--af-inset-left",
      "--af-inset-right",
      "--af-fade-edge",
      "--af-dialog-sm",
      "--af-measure",
      "--af-dialog-lg",
      "--af-dialog-xl",
      "--af-popover-min",
      "--af-popover-max",
      "--af-tooltip-max",
      "--af-toast-max",
      "--af-ticket-w",
      "--af-dock-min",
      "--af-dock-max",
      "--af-chart-h",
      "--af-radius-round",
      "--af-z-scrim",
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `--af-z-local-${n}`),
      // type, motion, rings, mixes
      "--af-type-caption",
      "--af-type-display",
      "--af-weight-regular",
      "--af-weight-medium",
      "--af-weight-strong",
      "--af-lh-tight",
      "--af-dur-pulse",
      "--af-dur-band",
      "--af-stagger",
      "--af-shift-menu",
      "--af-shift-toast",
      "--af-select-scale",
      "--af-ghost-scale",
      "--af-lift-scale",
      "--af-pop-scale",
      "--af-ghost-opacity",
      "--af-press-opacity",
      "--af-drop-scale",
      "--af-handle-scale",
      "--af-dialog-scale",
      "--af-pulse-opacity",
      "--af-touch-h-sm",
      "--af-dock-time-w",
      "--af-dock-time-w-bar",
      "--af-inverse-quiet",
      "--af-inverse-danger",
      "--af-inverse-go-hover",
      "--af-inverse-go-pressed",
      "--af-ring-on-image",
      "--af-ring-hairline",
      "--af-ring-strong",
      "--af-ring-select",
      "--af-ring-cutout",
      "--af-rule-under",
      "--af-scrim-soft",
      "--af-line-on-text",
      "--af-toast-line",
      "--af-toast-press",
      "--af-spinner-track",
      "--af-bezel-w",
      "--af-bezel-edge-w",
      // active states
      "--af-rest",
      "--af-place-mark",
      "--af-choice-mark",
      "--af-mark-preview",
      "--af-mark-rail",
      "--af-mark-w",
      "--af-wall-selected",
      "--af-wall-selected-edge",
      "--af-icon-cut",
      // buttons
      "--af-primary",
      "--af-primary-hover",
      "--af-primary-pressed",
      "--af-text-on-primary",
      "--af-primary-divider",
      "--af-destructive",
      "--af-destructive-hover",
      "--af-destructive-pressed",
      "--af-destructive-text",
      "--af-text-on-destructive",
      "--af-icon-rest",
      // wall labels, library, sleep, battery
      ...["ink", "ink-text", "ink-text-2", "ink-danger", "ink-quiet", "paper", "paper-text", "paper-text-2", "paper-danger", "paper-quiet", "shadow", "edge-ink", "edge-paper", "gap", "max"].map(
        (k) => `--af-wall-label-${k}`,
      ),
      "--af-wall-mark",
      "--af-wall-mark-ring",
      "--af-wall-mark-size",
      "--af-tile-hover-mask",
      "--af-tile-pressed-mask",
      "--af-tile-select-inset",
      "--af-tile-action",
      "--af-tile-gap",
      "--af-tile-row-gap",
      "--af-row-target",
      "--af-row-target-medium",
      "--af-row-target-narrow",
      "--af-row-target-pinch",
      "--af-tl-name",
      "--af-tl-fig",
      "--af-tl-row",
      "--af-tl-run",
      "--af-tl-rest",
      "--af-tl-tick",
      "--af-track-h",
      "--af-track-tick-w",
      "--af-track-tick-h",
    ];

    it("declares every new token in the light block, and the dark theme inherits it unless it overrides", () => {
      expect(everywhere.filter((name) => !declared(light, name))).toEqual([]);
    });

    it("overrides in dark the colours that differ from light (the red mark, the primary and the destructive ink)", () => {
      const needed = [
        "--af-place-mark",
        "--af-primary",
        "--af-primary-hover",
        "--af-primary-pressed",
        "--af-text-on-primary",
        "--af-destructive",
        "--af-destructive-hover",
        "--af-destructive-pressed",
        "--af-destructive-text",
        "--af-text-on-destructive",
      ];
      expect(needed.filter((name) => !declared(dark, name))).toEqual([]);
      expect(declared(dark, "--af-selected-rule")).toBe(false);
    });

    it("overrides the size dependent tokens on a narrow panel", () => {
      const needed = ["--af-section-gap", "--af-card-pad", "--af-type-display", "--af-wall-label-gap", "--af-wall-label-max", "--af-wall-mark-size", "--af-tl-row"];
      expect(needed.filter((name) => !declared(narrow, name))).toEqual([]);
    });

    it("keeps the selected rule an alias of the place mark and the mark width the rule width", () => {
      expect(light).toMatch(/--af-selected-rule:\s*var\(--af-place-mark\);/);
      expect(light).toMatch(/--af-mark-w:\s*var\(--af-rule-w\);/);
    });

    it("draws the focus ring as two shadows, a gap and the ink, with no halo", () => {
      const ring = light.match(/--af-focus-ring:\s*([^;]+);/)?.[1] ?? "";
      expect(ring.split(/,\s*(?=0 0)/)).toHaveLength(2);
      expect(ring).not.toMatch(/halo/);
    });
  });
});
