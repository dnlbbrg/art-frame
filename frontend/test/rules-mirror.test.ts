import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TimeRule } from "../src/api/contract";

interface Vector {
  name: string;
  rule: TimeRule;
  first: string;
  last: string;
  occurrences: { nominal: string; start: string; end: string; state: string; clipped: boolean }[];
  inert: { skip: string[]; add: string[] };
  first_occurrence: { nominal: string; start: string; end: string; state: string; clipped: boolean } | null;
}

const VECTORS = (JSON.parse(readFileSync(resolve(process.cwd(), "../tests/fixtures/time_rule_vectors.json"), "utf8")) as { cases: Vector[] }).cases;
const SOURCES = ["src/data/mock-rules.ts", "src/data/mock-rules-serve.ts"];
const parts = ({ nominal, start, end, state, clipped }: { nominal: string; start: string; end: string; state: string; clipped: boolean }) => ({ nominal, start, end, state, clipped });

type Mirror = typeof import("../src/data/mock-rules");

/** Every vector through the mirror: occurrences with skipped ones listed, inert exceptions and the first occurrence. */
function check(m: Mirror): void {
  for (const v of VECTORS) {
    const found = m.wallOccurrences(v.rule, m.dayOf(v.first), m.dayOf(v.last), true).map(parts);
    expect(found, v.name).toEqual(v.occurrences);
    const inert = m.inertExceptions(v.rule);
    expect({ skip: inert.skip, add: inert.add }, `${v.name}: inert`).toEqual(v.inert);
    const first = m.firstOccurrence(v.rule);
    expect(first ? parts(first) : null, `${v.name}: first`).toEqual(v.first_occurrence);
  }
}

describe("mock rules mirror", () => {
  const zone = process.env.TZ;
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
    vi.resetModules();
  });

  it("mock rules match the shared vectors", async () => {
    expect(VECTORS.length).toBeGreaterThanOrEqual(30);
    check(await import("../src/data/mock-rules"));
  });

  it("mock rules use no local date getters", () => {
    for (const file of SOURCES) {
      const source = readFileSync(resolve(process.cwd(), file), "utf8");
      for (const banned of ["getDate(", "getDay(", "getMonth(", "getFullYear(", "setDate("]) expect(source.includes(banned), `${file} calls ${banned}`).toBe(false);
    }
  });

  it("mock rules match the vectors with the process zone set to Europe/Berlin", async () => {
    // the vectors run across both 2027 switch weekends: a local date subtraction would be 13.96 or 14.04 days there
    process.env.TZ = "Europe/Berlin";
    vi.resetModules();
    check(await import("../src/data/mock-rules"));
  });
});
