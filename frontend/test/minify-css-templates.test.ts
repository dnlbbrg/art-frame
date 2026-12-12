import { describe, expect, it } from "vitest";
import { minifyCssTemplates } from "../scripts/minify-css-templates";

describe("minifyCssTemplates", () => {
  it("drops comments and indentation of a css template", () => {
    const src = "const s = css`\n  /* a note */\n  :host {\n    color: red;\n    margin: 0  4px;\n  }\n`;";
    expect(minifyCssTemplates(src)).toBe("const s = css`:host{color: red;margin: 0 4px;}`;");
  });

  it("leaves interpolations and quoted strings as written", () => {
    const src = "css`\n  a { content: \"x   y\"; }\n  ${unsafeCSS(\"  keep   this \")}\n  b { top: 0 }\n`";
    expect(minifyCssTemplates(src)).toBe("css`a{content: \"x   y\";}${unsafeCSS(\"  keep   this \")} b{top: 0}`");
  });

  it("leaves a template with a nested template literal as written", () => {
    const src = "css`\n  a { b: ${`  x `}; }\n`";
    expect(minifyCssTemplates(src)).toBe(src);
  });

  it("does not touch other template literals", () => {
    const src = "const t = html`\n  <p>  hi  </p>\n`;";
    expect(minifyCssTemplates(src)).toBe(src);
  });

  it("minifies past an apostrophe in a comment (the frame's stylesheet stayed readable before)", () => {
    const src = "const s = css`\n  /* the frame's bars */\n  .a {\n    color: red;\n  }\n  .b {\n    content: 'x  y';\n  }\n`;";
    expect(minifyCssTemplates(src)).toBe("const s = css`.a{color: red;}.b{content: 'x  y';}`;");
  });
});
