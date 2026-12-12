import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { setLanguage } from "../../src/i18n";
import "../../src/editor/strings";
import { KEY_GROUPS, keyRowKeys, type KeyRow } from "../../src/editor/engine";

const row = (l: string): KeyRow => {
  const r = KEY_GROUPS.flatMap((g) => g.rows).find((x) => x.l === l);
  if (!r) throw new Error(`no row ${l}`);
  return r;
};
const words = (html: string): string[] => [...html.matchAll(/<span class="ks-or">([^<]*)<\/span>/g)].map((m) => m[1]!);
const caps = (html: string): number => (html.match(/<kbd/g) ?? []).length;

afterEach(() => setLanguage("de"));

describe("editor shortcut overview rows", () => {
  it("puts 'oder' between two single key alternatives so they never read as a chord", () => {
    setLanguage("de");
    const html = keyRowKeys(row("k.original"), "mac");
    expect(caps(html)).toBe(2);
    expect(words(html)).toEqual(["oder"]);
    setLanguage("en");
    expect(words(keyRowKeys(row("k.original"), "pc"))).toEqual(["or"]);
  });

  it("joins an opposite pair without a word", () => {
    expect(words(keyRowKeys(row("k.zoomInOut"), "mac"))).toEqual([]);
    expect(words(keyRowKeys(row("k.straighten"), "pc"))).toEqual([]);
    expect(caps(keyRowKeys(row("k.straighten"), "pc"))).toBe(2);
  });

  it("shows the four arrows as one combo of four caps", () => {
    const html = keyRowKeys(row("k.move"), "mac");
    expect(caps(html)).toBe(4);
    expect(words(html)).toEqual([]);
  });

  it("reads the drag modifier as held", () => {
    setLanguage("de");
    expect(words(keyRowKeys(row("k.alt"), "mac"))).toEqual(["halten"]);
    setLanguage("en");
    expect(words(keyRowKeys(row("k.alt"), "pc"))).toEqual(["hold"]);
  });

  it("keeps a single combo row free of words", () => {
    expect(words(keyRowKeys(row("k.compareCrop"), "mac"))).toEqual([]);
    expect(caps(keyRowKeys(row("k.compareCrop"), "mac"))).toBe(2);
  });
});

describe("editor shortcut overview touch targets", () => {
  // --c-h is 36 px with a mouse, 44 px on touch and narrow (studio.css)
  const css = ["studio.css", "studio-shortcuts.css"].map((f) => readFileSync(join(__dirname, "../../src/editor", f), "utf8")).join("\n");
  const rule = (sel: string): string => css.match(new RegExp(`^${sel.replace(/[.[\]"=]/g, "\\$&")} \\{([^}]*)\\}`, "m"))?.[1] ?? "";

  it("sizes the close button with the console's control height", () => {
    // the close button is the shared icon button; it reads the console height through --af-control-h
    expect(rule("#app af-button, #app af-icon-button, #app af-segmented")).toMatch(/--af-control-h: var\(--c-h\)/);
    // --c-h is the touch height on coarse pointers and on narrow, so the close button keeps its 44 px target
    expect(css).toMatch(/@media \(pointer: coarse\) \{ #app \{ --c-h: var\(--af-control-h-lg\)/);
    expect(css).toMatch(/#app\[data-size="narrow"\] \{ --c-h: var\(--af-control-h-lg\)/);
  });

  it("indents the list like the dialog's title and footer, which af-dialog leaves to its content", () => {
    expect(rule(".ks-body")).toMatch(/padding: var\(--af-space-2\) var\(--af-space-6\) 0/);
  });

  it("keeps the single key switch the shared af-switch, at least one control high on its own", () => {
    expect(css).not.toMatch(/\.ks-switch|\.ks-close\b/);
    expect(readFileSync(join(__dirname, "../../src/editor/engine.ts"), "utf8")).toMatch(/<af-switch id="skRow"/);
  });
});
