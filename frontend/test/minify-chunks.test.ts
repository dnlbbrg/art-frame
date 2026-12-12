import { describe, expect, it } from "vitest";
import type { Plugin } from "vite";
import config from "../vite.config";
import { minifyChunkWhitespace } from "../scripts/minify-chunks";

type Handler = (code: string, chunk: { fileName: string }) => Promise<{ code: string }>;

describe("minifyChunkWhitespace", () => {
  it("drops indentation and line breaks of a chunk, template text stays as written", async () => {
    const hook = minifyChunkWhitespace().renderChunk as { handler: Handler };
    const src = 'let a = class extends Event {\n  constructor(t) {\n    super("x", { bubbles: !0 });\n  }\n};\nconst s = `<p>\n  hi</p>`;\nexport { a, s };\n';
    const { code } = await hook.handler(src, { fileName: "chunks/x.js" });
    expect(code).toContain("let a=class extends Event{constructor(t){super(");
    expect(code).toContain("`<p>\n  hi</p>`");
    expect(code.length).toBeLessThan(src.length - 20);
  });

  it("runs in the production build", () => {
    const names = (config.plugins as Plugin[]).map((p) => p.name);
    expect(names).toContain("artframe-minify-chunk-whitespace");
  });
});
