// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { AfListItem } from "../src/components/af-list-item";
import "../src/components/af-list-item";
import { cssRule, flatCss } from "./support/css-text";

const css = flatCss(
  AfListItem.styles
    .flat()
    .map((s) => ("cssText" in s ? s.cssText : ""))
    .join("\n"),
);

async function row(attrs: Record<string, string> = {}): Promise<AfListItem> {
  const el = document.createElement("af-list-item") as AfListItem;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.textContent = "Jede 2. Woche von Freitag 16:00 bis Sonntag 18:00, ab 19. Dezember 2026";
  document.body.append(el);
  await el.updateComplete;
  return el;
}

describe("af-list-item wrap", () => {
  it("wrap lets the title wrap without ellipsis", async () => {
    const el = await row();
    el.wrap = true;
    await el.updateComplete;
    expect(el.hasAttribute("wrap")).toBe(true);
    const wrapped = cssRule(css, ":host([wrap]) .title");
    expect(wrapped).toContain("white-space: normal");
    expect(wrapped).toContain("overflow: visible");
    expect(wrapped).toContain("text-overflow: clip");
    expect(wrapped).not.toContain("ellipsis");
    // the row grows: it keeps a minimum height and fixes none
    expect(cssRule(css, ".row")).not.toMatch(/(^|[^-])height:/);
    el.wrap = false;
    await el.updateComplete;
    expect(el.hasAttribute("wrap")).toBe(false);
  });

  it("default title stays one line", async () => {
    const el = await row();
    expect(el.wrap).toBe(false);
    expect(el.hasAttribute("wrap")).toBe(false);
    const title = cssRule(css, ".title");
    expect(title).toContain("white-space: nowrap");
    expect(title).toContain("text-overflow: ellipsis");
    expect(title).toContain("overflow: hidden");
  });

  it("wrap reaches the row through the attribute, so a markup `wrap` works too", async () => {
    expect((await row({ wrap: "" })).wrap).toBe(true);
  });
});
