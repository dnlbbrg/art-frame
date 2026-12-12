/**
 * The entry chunk stays free of view code: walks the static (non type-only) import graph from
 * src/main.ts and checks which views/** files it reaches. Views load through dynamic import() from the
 * registries, so a static import into a view module pulls that view (and what it imports) into the
 * entry the panel downloads before its first paint.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "../src");

/** View modules the entry needs statically, each with its reason. Anything else under views/ is a leak. */
const ALLOWED: Record<string, string> = {
  "views/registry.ts": "the shell's view table; it reaches the views only through import()",
  "views/mobile/registry.ts": "the phone view table; import() only",
  "views/mobile/chrome.ts": "TOOLBAR_EVENT, the event the shell listens for",
  "views/onboarding/logic.ts": "the shell decides whether the setup shows itself; the store primes its progress",
  "views/wall/geometry.ts": "the store derives wall millimetres (wallMm); pure, imports the contract only",
  "views/frames/ui.ts": "copyText for af-theme-hint in the shell",
  "views/mobile/m-common.ts": "registerStrings for af-ticket, the dock ticket in the shell",
  "views/library/fit-title.ts": "fitTitles for af-ticket",
};

/** Relative imports that load code at runtime: no `import type`, no all-type named imports, no `export type`. */
function runtimeImports(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false);
  const out: string[] = [];
  for (const st of source.statements) {
    let spec: string | null = null;
    if (ts.isImportDeclaration(st)) {
      const clause = st.importClause;
      if (clause?.isTypeOnly) continue;
      const named = clause?.namedBindings;
      if (clause && !clause.name && named && ts.isNamedImports(named) && named.elements.length > 0 && named.elements.every((e) => e.isTypeOnly)) continue;
      spec = (st.moduleSpecifier as ts.StringLiteral).text;
    } else if (ts.isExportDeclaration(st) && st.moduleSpecifier && !st.isTypeOnly) {
      spec = (st.moduleSpecifier as ts.StringLiteral).text;
    }
    if (!spec || !spec.startsWith(".") || spec.includes("?")) continue;
    const base = resolve(dirname(file), spec);
    const hit = [`${base}.ts`, join(base, "index.ts"), base].find((p) => p.endsWith(".ts") && existsSync(p));
    if (hit) out.push(hit);
  }
  return out;
}

/** Every file the entry reaches statically, with the file that first imported it. */
function entryClosure(): Map<string, string | null> {
  const seen = new Map<string, string | null>();
  const queue: [string, string | null][] = [[join(SRC, "main.ts"), null]];
  while (queue.length > 0) {
    const [file, from] = queue.shift()!;
    if (seen.has(file)) continue;
    seen.set(file, from);
    for (const dep of runtimeImports(file)) queue.push([dep, file]);
  }
  return new Map([...seen].map(([f, from]) => [relative(SRC, f), from && relative(SRC, from)]));
}

describe("entry chunk closure", () => {
  const closure = entryClosure();
  const views = [...closure.keys()].filter((f) => f.startsWith("views/")).sort();

  it("walks the real graph (main, the shell and the store are in it)", () => {
    for (const f of ["main.ts", "app-shell.ts", "data/store.ts", "api/contract.ts"]) expect(closure.has(f), f).toBe(true);
  });

  it("reaches no view module outside the allowlist", () => {
    const leaks = views.filter((f) => !(f in ALLOWED)).map((f) => `${f} <- ${closure.get(f)}`);
    expect(leaks).toEqual([]);
  });

  it("has no stale allowlist entry", () => {
    expect(Object.keys(ALLOWED).filter((f) => !views.includes(f))).toEqual([]);
  });

  it("keeps the wall model and the schedule logic out of the entry", () => {
    for (const f of ["views/wall/model.ts", "views/schedules/logic.ts", "views/schedules/sleep-logic.ts"]) expect(closure.has(f), f).toBe(false);
  });
});
