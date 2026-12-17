// Schedules: on the phone the row's summary, place and status stay on lines of their own.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "..", "src/views/schedules/schedules-view-styles.ts"), "utf8");

describe("schedules row lines", () => {
  it("the lines are a column everywhere, never inline text that runs the album into the place", () => {
    expect(css).toMatch(/\.main \.lines\s*\{\s*display:\s*flex;\s*flex-direction:\s*column;/);
    expect(css).not.toMatch(/\.lines\s*\{\s*display:\s*(block|inline)/);
  });
});
