// The swatch colour per phase, the hairline under a frame, the waiting and upload fills, and the arrival band.
import { describe, expect, it } from "vitest";
import type { ConfirmStats, DeliveryEntry, DeliveryPhase } from "../src/api/contract";
import { arrivalFor, bandProgress, hairlineFor, phaseSwatch, phaseText, segmentsFor, waitsForWake } from "../src/data/delivery";
import { buildFixture } from "../src/data/fixtures";
import { formatClock } from "../src/i18n";

const NOW = Date.parse("2026-12-13T16:49:38Z");
const base = buildFixture("default", NOW).bootstrap.deliveries[0]!;
const stats: ConfirmStats = { median_s: 30, p90_s: 52 };

const entry = (phase: DeliveryPhase, ageS = 0, extra: Partial<DeliveryEntry> = {}): DeliveryEntry => ({
  ...base,
  phase,
  timings: {},
  wait_until: null,
  updated_at: new Date(NOW - ageS * 1000).toISOString(),
  ...extra,
});

const confirmFill = (ageS: number, s: ConfirmStats | null = stats): number => segmentsFor(entry("confirming", ageS), s, NOW).find((x) => x.id === "confirming")!.fill;

describe("the ink swatch of a phase", () => {
  it.each([
    ["uploading", "var(--af-sending)"],
    ["confirming", "var(--af-sending)"],
    ["shown", "var(--af-success)"],
    ["failed", "var(--af-danger)"],
    ["unconfirmed", "var(--af-line-strong)"],
    ["cancelled", "var(--af-line-strong)"],
    ["expired", "var(--af-line-strong)"],
    ["queued", "var(--af-text-3)"],
    ["preparing", "var(--af-text-3)"],
    ["evicting", "var(--af-text-3)"],
  ] as const)("%s is drawn in %s", (phase, color) => {
    expect(phaseSwatch(entry(phase))).toBe(color);
  });
});

describe("the hairline under a frame", () => {
  it("is absent without a delivery and after a final phase", () => {
    expect(hairlineFor(undefined, stats, NOW)).toBeNull();
    for (const p of ["shown", "failed", "cancelled", "expired"] as const) expect(hairlineFor(entry(p), stats, NOW)).toBeNull();
  });

  it("fills an upload from its elapsed seconds when no progress is reported", () => {
    expect(hairlineFor(entry("uploading", 2), stats, NOW)).toEqual({ color: "var(--af-in-flight)", fill: 0.5 });
    expect(hairlineFor(entry("uploading", 100), stats, NOW)).toEqual({ color: "var(--af-in-flight)", fill: 0.9 });
  });

  it("fills a confirming job by the expected time, also without frame figures", () => {
    expect(hairlineFor(entry("confirming", 15), stats, NOW)).toEqual({ color: "var(--af-in-flight)", fill: 0.4 });
    expect(hairlineFor(entry("confirming", 15), null, NOW)).toEqual({ color: "var(--af-in-flight)", fill: 0.4 });
  });

  it("stays empty while a confirming job waits for a sleeping frame", () => {
    const wake = { last_at: new Date(NOW - 46_000).toISOString(), every_s: 900, cap_s: 7200 };
    expect(hairlineFor(entry("confirming", 91), { ...stats, wake }, NOW)).toEqual({ color: "var(--af-in-flight)", fill: 0 });
  });

  it("is a full quiet line for the phases before the upload", () => {
    for (const p of ["queued", "preparing", "backing_up", "evicting"] as const) {
      expect(hairlineFor(entry(p), stats, NOW)).toEqual({ color: "var(--af-text-2)", fill: 1 });
    }
  });
});

describe("the fills", () => {
  it("the confirming column fills 80 % over the median, then creeps toward 95 % at p90", () => {
    expect(confirmFill(0)).toBe(0);
    expect(confirmFill(15)).toBeCloseTo(0.4, 6);
    expect(confirmFill(30)).toBeCloseTo(0.8, 6);
    expect(confirmFill(41)).toBeCloseTo(0.93125, 6);
    expect(confirmFill(52)).toBeCloseTo(0.95, 6);
  });

  it("a median below one second counts as one second", () => {
    expect(confirmFill(0.5, { median_s: 0, p90_s: 52 })).toBeCloseTo(0.4, 6);
  });

  it("a p90 not above the median is stretched to one second past it", () => {
    expect(confirmFill(31, { median_s: 30, p90_s: 10 })).toBeCloseTo(0.95, 6);
    expect(confirmFill(30.5, { median_s: 30, p90_s: 10 })).toBeCloseTo(0.8 + 0.15 * (1 - 0.5 ** 3), 6);
  });

  it("an upload column uses the reported progress, clamped, else the elapsed seconds over four", () => {
    const fill = (d: DeliveryEntry): number => segmentsFor(d, stats, NOW).find((x) => x.id === "uploading")!.fill;
    expect(fill(entry("uploading", 50, { timings: { progress: 0.3 } }))).toBe(0.3);
    expect(fill(entry("uploading", 50, { timings: { progress: 1.5 } }))).toBe(1);
    expect(fill(entry("uploading", 50, { timings: { progress: -1 } }))).toBe(0);
    expect(fill(entry("uploading", 1))).toBe(0.25);
    expect(fill(entry("uploading", 100))).toBe(0.9);
  });
});

describe("waiting for a wake", () => {
  const future = new Date(NOW + 600_000).toISOString();

  it("only a confirming job can wait, whatever wake end it carries", () => {
    expect(waitsForWake(entry("uploading", 100, { wait_until: future }), null, NOW)).toBe(false);
    expect(waitsForWake(entry("confirming", 100, { wait_until: future }), null, NOW)).toBe(true);
  });

  it("a confirming job with neither a wake end nor a rhythm does not wait", () => {
    expect(waitsForWake(entry("confirming", 100), stats, NOW)).toBe(false);
  });
});

describe("the arrival band", () => {
  it("an evicting delivery has the band at 15 %", () => {
    expect(bandProgress(entry("evicting"), stats, NOW)).toBe(0.15);
  });

  it("carries the average colour of the picture, empty when it has none", () => {
    expect(arrivalFor(entry("uploading", 0, { image_avg_color: "#8a7b66" }), stats, NOW)?.avgColor).toBe("#8a7b66");
    expect(arrivalFor(entry("uploading", 0, { image_avg_color: null }), stats, NOW)?.avgColor).toBe("");
  });
});

describe("the sentence of a running phase", () => {
  it.each(["uploading", "evicting"] as const)("%s has its own sentence", (phase) => {
    const text = phaseText(entry(phase), { frameName: "F8", frameOnline: true, stats, nowMs: NOW, clock: formatClock });
    expect(text).toBeTruthy();
    expect(text).not.toContain("phase.");
  });
});
