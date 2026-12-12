import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { customElement } from "../src/define";

const SRC = new URL("../src/", import.meta.url).pathname;
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith(".ts") ? [join(dir, f)] : []));

describe("tolerant custom element definition", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("defines a tag once and ignores a second copy of the bundle", () => {
    const defined = new Map<string, unknown>();
    vi.stubGlobal("customElements", {
      get: (n: string) => defined.get(n),
      define: (n: string, c: unknown) => {
        if (defined.has(n)) throw new Error(`the name "${n}" has already been used with this registry`);
        defined.set(n, c);
      },
    });
    class First {}
    class Second {}
    customElement("af-x")(First as unknown as CustomElementConstructor);
    expect(() => customElement("af-x")(Second as unknown as CustomElementConstructor)).not.toThrow();
    expect(defined.get("af-x")).toBe(First);
  });

  it("no source file takes customElement from Lit", () => {
    const offenders = files(SRC).filter((f) => /import\s*\{[^}]*\bcustomElement\b[^}]*\}\s*from\s*"lit\/decorators\.js"/.test(readFileSync(f, "utf8")));
    expect(offenders.map((f) => f.slice(SRC.length))).toEqual([]);
  });
});
