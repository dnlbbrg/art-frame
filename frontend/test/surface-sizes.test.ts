import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AfDock } from "../src/components/af-dock";
import { AfFrame } from "../src/components/af-frame";
import { AfSheet } from "../src/components/af-sheet";
import { AfTicket } from "../src/components/af-ticket";
import { AfSkeleton } from "../src/components/af-skeleton";
import { AfThemeHint } from "../src/components/af-theme-hint";
import { AfViewSkeleton } from "../src/components/af-view-skeleton";

const cssOf = (styles: unknown): string =>
  [styles]
    .flat(Infinity)
    .map((x) => (x as { cssText: string }).cssText)
    .join("\n");
const tokens = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
const token = (name: string): string => new RegExp(`${name}:\\s*([^;]+);`).exec(tokens)![1]!.trim();

describe("surface sizes keep their rendered values", () => {
  it("the ticket picture, usually sentence and receipt keep their old sizes and do not follow touch controls", () => {
    const css = cssOf(AfTicket.styles);
    expect(css).toContain("height: var(--af-ticket-thumb-h)");
    expect(css).toContain("max-width: var(--af-ticket-usually-max)");
    expect(css).toContain("height: var(--af-receipt-h)");
    expect(token("--af-ticket-thumb-h")).toBe("58px");
    expect(token("--af-ticket-usually-max")).toBe("22ch");
    expect(token("--af-receipt-h")).toBe("var(--af-space-10)");
    expect(css).toContain("width: var(--af-ticket-thumb-w)");
    expect(token("--af-ticket-thumb-w")).toBe("44px");
  });

  it("the narrow dock bar keeps its 52 px row and 28 by 36 picture", () => {
    const css = cssOf(AfDock.styles);
    expect(css).toContain("height: var(--af-dock-bar-narrow-h)");
    expect(css).toContain("width: var(--af-dock-thumb-narrow-w)");
    expect(css).toContain("height: var(--af-dock-thumb-narrow-h)");
    expect(token("--af-dock-bar-narrow-h")).toBe("52px");
    expect(token("--af-dock-thumb-narrow-w")).toBe("28px");
    expect(token("--af-dock-thumb-narrow-h")).toBe("36px");
  });

  it("the sheet scroll fade is a fade token, not a control height that grows on touch", () => {
    const css = cssOf(AfSheet.styles);
    expect(css).toContain("height: var(--af-scroll-fade-h)");
    expect(token("--af-scroll-fade-h")).toBe("28px");
  });

  it("the skeleton title and text lines match the text they stand in for", () => {
    const css = cssOf(AfViewSkeleton.styles);
    expect(css).toContain("--af-skeleton-w: var(--af-skeleton-title-w)");
    expect(css).toContain("--af-skeleton-h: var(--af-skeleton-title-h)");
    expect(css).toContain("--af-skeleton-h: var(--af-skeleton-line)");
    expect(token("--af-skeleton-title-w")).toBe("220px");
    expect(token("--af-skeleton-title-h")).toBe("2.125rem");
    expect(token("--af-skeleton-line")).toBe("1.125rem");
    expect(token("--af-skeleton-line-lg")).toBe("1.375rem");
  });

  it("the frame mixes colours through tokens, so its allowlist stays empty", () => {
    const css = cssOf(AfFrame.styles);
    expect(css).toContain("var(--af-sweep-track-share)");
    expect(css).not.toMatch(/color-mix\([^)]*\d%/);
  });

  it("a length takes the token of its own meaning: a banner, a skeleton line and a button width do not follow a field or a control", () => {
    expect(cssOf(AfThemeHint.styles)).not.toMatch(/min-height:\s*var\(--af-field-h\)/);
    expect(cssOf(AfSkeleton.styles)).toMatch(/:host\(\[line\]\)\s*\{[^}]*height:\s*var\(--af-skeleton-line\)/);
    expect(cssOf(AfDock.styles)).toContain("max-width: var(--af-dialog-sm)");
  });
});
