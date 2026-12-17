// @vitest-environment happy-dom
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { unsafeCSS } from "lit";
import { afterEach, describe, expect, it } from "vitest";
import { ArtframeStudioPanel } from "../src/app-shell";
import { AfListItem } from "../src/components/af-list-item";
import { tokenStyles } from "../src/styles/base";
import { AfMActions } from "../src/views/mobile/m-actions";

afterEach(() => document.body.replaceChildren());

const cssOf = (styles: unknown): string =>
  [styles]
    .flat(Infinity)
    .map((x) => (x as { cssText?: string }).cssText ?? "")
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");

/**
 * The value a custom property resolves to on an element whose `size` attribute is `size`: every plain
 * `:host` or `:host([size="..."])` rule that matches, later rules winning (all have the same specificity).
 */
function resolveToken(css: string, size: string, name: string): string | undefined {
  let value: string | undefined;
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = (m[1] ?? "").trim();
    if (sel !== ":host" && sel.replace(/"/g, "") !== `:host([size=${size}])`) continue;
    const decl = (m[2] ?? "").match(new RegExp(`${name}:\\s*([^;]+);`));
    if (decl) value = decl[1]?.trim();
  }
  return value;
}

describe("Mehr sheet action rows keep a 44 px touch target on a phone", () => {
  const tokens = cssOf(unsafeCSS(readFileSync(join(__dirname, "../src/styles/tokens.css"), "utf8") + readFileSync(join(__dirname, "../src/styles/tokens-features.css"), "utf8")));
  const rowCss = cssOf(AfListItem.styles);

  async function shellAt(width: number): Promise<ArtframeStudioPanel> {
    const shell = new ArtframeStudioPanel();
    document.body.append(shell);
    (shell as unknown as { updateSize(w: number): void }).updateSize(width);
    await shell.updateComplete;
    return shell;
  }

  it("a 390 px shell sets size=narrow, a 700 px one size=medium", async () => {
    expect((await shellAt(390)).getAttribute("size")).toBe("narrow");
    document.body.replaceChildren();
    expect((await shellAt(700)).getAttribute("size")).toBe("medium");
  });

  it("the shell carries the token stylesheet on its own host", () => {
    expect([ArtframeStudioPanel.styles].flat(Infinity)).toContain(tokenStyles);
  });

  it("the control height the shell gives its children is 44 px narrow and 36 px medium", () => {
    expect(resolveToken(tokens, "narrow", "--af-control-h")).toBe("44px");
    expect(resolveToken(tokens, "medium", "--af-control-h")).toBe("36px");
    expect(resolveToken(tokens, "narrow", "--af-target-min")).toBe("44px");
  });

  it("a compact list row takes its minimum height from that control height", () => {
    expect(rowCss).toMatch(/:host\(\[density="compact"\]\) \.row \{\s*min-height: var\(--af-control-h\);/);
  });

  it("every action row of af-m-actions is a compact af-list-item without a height of its own", async () => {
    const el = document.createElement("af-m-actions") as AfMActions;
    el.items = [
      { id: "a", label: "Alpha", icon: "info" },
      { id: "d", label: "Delete", destructive: true },
    ];
    document.body.append(el);
    await el.updateComplete;
    const rows = [...el.shadowRoot!.querySelectorAll("af-list-item")];
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row.getAttribute("density")).toBe("compact");
    expect(cssOf(AfMActions.styles)).not.toMatch(/af-list-item[^{]*\{[^}]*height/);
  });
});

describe("mobile views use the shared button ranks", () => {
  it("no mobile file names the retired send, danger or danger-quiet button variants", () => {
    const dir = join(__dirname, "../src/views/mobile");
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
    expect(files).toContain("m-actions.ts");
    // Any mention, not only `<af-button ... variant="x">`: an arrow function inside the tag ends a `[^>]*` match early.
    for (const file of files) expect(readFileSync(join(dir, file), "utf8"), file).not.toMatch(/variant=(?:"|\$\{[^}]*)(?:send|danger)/);
  });

  it("the mobile views have no token finding", async () => {
    // @ts-expect-error plain ESM script without types
    const { scanTree } = await import("../scripts/check-tokens.mjs");
    const dir = join(__dirname, "../src/views/mobile");
    const files = readdirSync(dir)
      .filter((f) => f.endsWith(".ts"))
      .map((f) => ({ path: `src/views/mobile/${f}`, source: readFileSync(join(dir, f), "utf8") }));
    expect(scanTree(files).findings).toEqual([]);
  });
});
