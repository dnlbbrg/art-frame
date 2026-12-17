// @vitest-environment happy-dom
// Every icon name written as a plain string in a view or a component is in the icon set: an unknown name draws nothing,
// and a row whose only trailing part is that icon loses its affordance without a sound.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { hasIcon } from "../src/components/af-icon";

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : f.endsWith(".ts") ? [join(dir, f)] : []));

/** Icon names that appear as `name="..."` on an af-icon, `icon="..."` or `trailing-icon="..."` on a button, or `icon: "..."` in an item list. */
const NAMED = /<af-icon\b[^>]*?\sname="([a-z][a-z0-9-]*)"|\b(?:trailing-)?icon="([a-z][a-z0-9-]*)"|\bicon: "([a-z][a-z0-9-]*)"/g;

describe("icon names in the panel", () => {
  it("resolve in the icon map for every view and component", () => {
    const missing: string[] = [];
    for (const dir of ["src/views", "src/components"]) {
      for (const file of files(dir)) {
        for (const m of readFileSync(file, "utf8").matchAll(NAMED)) {
          const name = m[1] ?? m[2] ?? m[3]!;
          if (!hasIcon(name)) missing.push(`${file}: ${name}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("knows the chevron a row end uses as next, not chevron-right", () => {
    expect(hasIcon("next")).toBe(true);
    expect(hasIcon("chevron-right")).toBe(false);
  });
});
