// @vitest-environment happy-dom
// A sleeping frame's open-ended wait is drawn quiet: the cascade, not just the class, decides that.
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { DeliveryEntry } from "../src/api/contract";
import { AfDeliveryProgress } from "../src/components/af-delivery-progress";
import { buildFixture } from "../src/data/fixtures";
import { setLanguage } from "../src/i18n";

const NOW = Date.parse("2026-12-13T16:49:38Z");
const base = buildFixture("default", NOW).bootstrap.deliveries[0]!;
const stats = { median_s: 30, p90_s: 52, wake: { last_at: new Date(NOW - 46_000).toISOString(), every_s: 900, cap_s: 7200 } };

const css = (AfDeliveryProgress.styles as unknown as Array<{ cssText?: string }>)
  .map((s) => s.cssText ?? "")
  .join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, "");

/** The winning declaration of `prop` on `target` (".fill" or ".fill::after") for a cell with these classes: highest specificity, then last. */
function winner(classes: string[], target: string, prop: string): string | null {
  let best: { spec: number; order: number; value: string } | null = null;
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].forEach((m, order) => {
    for (const sel of m[1]!.split(",").map((x) => x.trim())) {
      const parts = sel.split(/\s+/);
      if (parts.pop() !== target || !parts.every((p) => /^(\.[\w-]+)+$/.test(p))) continue;
      const needed = parts.flatMap((p) => p.split(".").filter(Boolean));
      if (!needed.every((c) => classes.includes(c))) continue;
      const decl = new RegExp(`(?:^|;)\\s*${prop.replace(/[-]/g, "\\-")}\\s*:\\s*([^;]+)`).exec(m[2]!);
      if (!decl) continue;
      const spec = needed.length;
      if (!best || spec > best.spec || (spec === best.spec && order > best.order)) best = { spec, order, value: decl[1]!.trim() };
    }
  });
  return best ? (best as { value: string }).value : null;
}

const job = (ageS: number): DeliveryEntry => ({
  ...base,
  phase: "confirming",
  created_at: new Date(Date.now() - (ageS + 2) * 1000).toISOString(),
  updated_at: new Date(Date.now() - ageS * 1000).toISOString(),
});

async function cellClasses(wakeStats: typeof stats | null, ageS: number): Promise<string[]> {
  const el = document.createElement("af-delivery-progress") as AfDeliveryProgress;
  el.delivery = job(ageS);
  el.stats = wakeStats;
  document.body.append(el);
  await el.updateComplete;
  const cell = el.shadowRoot!.querySelector(".seg-confirming")!;
  return [...cell.classList];
}

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.innerHTML = "";
});

describe("the waiting column of a sleeping frame", () => {
  it("is quiet: no solid tone, only a band in the strong line tone, and the active tone does not win", async () => {
    const classes = await cellClasses(stats, 91);
    expect(classes).toEqual(expect.arrayContaining(["waiting", "state-active", "yellow", "live"]));
    expect(winner(classes, ".fill", "--seg")).toBe("transparent");
    expect(winner(classes, ".fill::after", "background")).toContain("var(--af-line-strong)");
  });

  it("an awake frame's confirming column keeps the active tone and the light band", async () => {
    const classes = await cellClasses({ median_s: 30, p90_s: 52 } as typeof stats, 31);
    expect(classes).not.toContain("waiting");
    expect(winner(classes, ".fill", "--seg")).toBe("var(--af-sending)");
    expect(winner(classes, ".fill::after", "background")).toContain("var(--af-on-image-line)");
  });
});
