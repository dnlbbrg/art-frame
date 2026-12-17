// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import "../src/components/af-page-header";
import { AfPageHeader } from "../src/components/af-page-header";

describe("af-page-header help slot", () => {
  it("places the help slot after the actions at the end of the title row", async () => {
    const el = document.createElement("af-page-header") as AfPageHeader;
    el.heading = "Titel";
    el.fact = "Fakt";
    document.body.append(el);
    await el.updateComplete;
    const end = el.shadowRoot!.querySelector(".end")!;
    expect([...end.children].map((c) => (c.querySelector("slot:not([name])") ? "actions" : (c as HTMLElement).getAttribute("name")))).toEqual(["actions", "help"]);
    el.remove();
  });

  it("every view puts its page help into slot help", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["library/library-view", "frames/frames-view", "frames/activity-view", "schedules/schedules-view"]) {
      const src = readFileSync(`src/views/${f}.ts`, "utf8");
      const heads = src.match(/<af-page-header[\s\S]*?<\/af-page-header>/g) ?? [];
      for (const h of heads) for (const m of h.match(/<af-help\b[^>]*>/g) ?? []) expect(m, f).toContain('slot="help"');
    }
  });
});

describe("page header and frames note typography", () => {
  it("balances the fact line and sets it and the frames note body in the regular body type", async () => {
    const { readFileSync } = await import("node:fs");
    const header = readFileSync("src/components/af-page-header.ts", "utf8");
    expect(header).toMatch(/\.fact \{[^}]*font: var\(--af-type-body\);[^}]*text-wrap: balance;/);
    const view = readFileSync("src/views/frames/frames-view.ts", "utf8");
    expect(view).toMatch(/\.note span \{\s*font: var\(--af-type-body\);/);
  });
});

describe("page header row", () => {
  it("puts the title, the actions and the help mark on one baseline in the first grid row, the fact under the title", async () => {
    const { readFileSync } = await import("node:fs");
    const { cssRule, flatCss } = await import("./support/css-text");
    const css = flatCss(readFileSync("src/components/af-page-header.ts", "utf8")).replace("css` :host {", "css`\n:host {");
    expect(cssRule(css, ":host")).toMatch(/display: grid;.*align-items: last baseline;/);
    expect(cssRule(css, ".end")).toMatch(/grid-area: 1 \/ 2;.*align-items: last baseline;/);
    expect(cssRule(css, "h1")).toContain("grid-area: 1 / 1;");
    expect(cssRule(css, ".fact")).toContain("grid-area: 2 / 1;");
  });

  it("keeps the problem fact and the help mark in one row on narrow, where the hidden title leaves row 1", async () => {
    // seen failing: dropping the :host([narrow]) fact, end and host rules puts the fact in row 2 under a lone help mark
    const { readFileSync } = await import("node:fs");
    const { cssRule, flatCss } = await import("./support/css-text");
    const css = flatCss(readFileSync("src/components/af-page-header.ts", "utf8"));
    expect(cssRule(css, ":host([narrow]) h1")).toContain("position: absolute;");
    expect(cssRule(css, ":host([narrow]) .fact")).toContain("grid-area: 1 / 1;");
    expect(cssRule(css, ":host([narrow]) .end")).toContain("margin-block-end: 0;");
    // the host's last baseline holds here too: at the end of the line box the mark stood 6 px under the words
    expect(cssRule(css, ":host([narrow])")).not.toContain("align-items");
  });
});
