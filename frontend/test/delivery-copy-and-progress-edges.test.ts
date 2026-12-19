import { beforeAll, describe, expect, it } from "vitest";
import type { ConfirmStats, DeliveryEntry, DeliveryPhase } from "../src/api/contract";
import {
  arrivalFor,
  failureReason,
  formatSpan,
  nextWakeMs,
  overallProgress,
  phaseLabel,
  phaseText,
  segmentsFor,
  subStepOf,
  waitEndMs,
  waitsForWake,
  isStuck,
  type PhaseContext,
} from "../src/data/delivery";
import { buildFixture } from "../src/data/fixtures";
import { formatClock, setLanguage } from "../src/i18n";

const NOW = Date.parse("2026-12-13T16:49:38Z");
const baseDelivery = buildFixture("default", NOW).bootstrap.deliveries[0]!;
const STATS: ConfirmStats = { median_s: 30, p90_s: 52 };
const iso = (ms: number): string => new Date(ms).toISOString();

/** A delivery in `phase` whose last change was `ageS` seconds before NOW. */
const entry = (phase: DeliveryPhase, ageS = 5, extra: Partial<DeliveryEntry> = {}): DeliveryEntry => ({
  ...baseDelivery,
  phase,
  error: null,
  timings: {},
  wait_until: null,
  work_started_at: iso(NOW - ageS * 1000),
  created_at: iso(NOW - ageS * 1000),
  updated_at: iso(NOW - ageS * 1000),
  ...extra,
});

const ctx = (extra: Partial<PhaseContext> = {}): PhaseContext => ({ frameName: "Küche", frameOnline: true, stats: STATS, nowMs: NOW, clock: formatClock, ...extra });
const sleeper = (wake: Partial<NonNullable<ConfirmStats["wake"]>>): ConfirmStats => ({ ...STATS, wake: { last_at: iso(NOW - 46_000), every_s: 900, cap_s: 7200, ...wake } });

beforeAll(() => setLanguage("de", "24"));

describe("where a failed delivery ended", () => {
  const redAt = (timings: Record<string, number>): number => segmentsFor(entry("failed", 5, { timings }), STATS, NOW).findIndex((s) => s.state === "red");
  it("reads the segment from the timings it recorded", () => {
    expect(redAt({})).toBe(0);
    expect(redAt({ prepare: 1 })).toBe(1);
    expect(redAt({ upload: 1 })).toBe(2);
    expect(redAt({ confirm: 1 })).toBe(2);
  });
  it("marks the segments before it done and the ones after it future", () => {
    expect(segmentsFor(entry("failed", 5, { timings: { prepare: 1 } }), STATS, NOW).map((s) => s.state)).toEqual(["done", "red", "future", "future"]);
  });
});

describe("the confirming bar creeps along the expected range", () => {
  const fill = (ageS: number): number => segmentsFor(entry("confirming", ageS), STATS, NOW)[2]!.fill;
  it("eases out between the median and p90, then holds at 95 percent", () => {
    expect(fill(30)).toBeCloseTo(0.8, 5);
    expect(fill(41)).toBeCloseTo(0.8 + 0.15 * 0.875, 5);
    expect(fill(52)).toBeCloseTo(0.95, 5);
    expect(fill(300)).toBeCloseTo(0.95, 5);
  });
});

describe("the overall progress counts finished columns", () => {
  it("is full for a shown delivery and for a replaced one", () => {
    expect(overallProgress(entry("shown"), STATS, NOW)).toBe(1);
    expect(overallProgress(entry("replaced"), STATS, NOW)).toBe(1);
  });
  it("counts the finished columns before the running one", () => {
    expect(overallProgress(entry("uploading", 0, { timings: { progress: 0 } }), STATS, NOW)).toBe(0.25);
    expect(overallProgress(entry("uploading"), STATS, NOW, true)).toBe(0.375);
  });
});

describe("sub steps and spans", () => {
  it("names the sub step of the preparing column only for backing up and making room", () => {
    expect(subStepOf("backing_up")).toBe("backing_up");
    expect(subStepOf("evicting")).toBe("evicting");
    expect(subStepOf("preparing")).toBeNull();
    expect(subStepOf("uploading")).toBeNull();
  });
  it("switches the unit at exactly one minute and one hour", () => {
    expect(formatSpan(59)).toBe("59\u00a0s");
    expect(formatSpan(60)).toBe("1\u00a0Min.");
    expect(formatSpan(3599)).toBe("59\u00a0Min.");
    expect(formatSpan(3600)).toBe("1\u00a0Std. 0\u00a0Min.");
  });
});

describe("the wake rhythm of a sleeping frame", () => {
  it("is unknown without both figures or without any wake data", () => {
    expect(nextWakeMs(sleeper({ every_s: null }), NOW)).toBeNull();
    expect(nextWakeMs(sleeper({ last_at: null }), NOW)).toBeNull();
    expect(nextWakeMs(STATS, NOW)).toBeNull();
    expect(nextWakeMs(null, NOW)).toBeNull();
  });
  it("ends the wait of a frame without a rhythm at the start", () => {
    expect(waitEndMs(entry("confirming", 60), STATS)).toBe(NOW - 60_000);
    expect(waitEndMs(entry("confirming", 60), null)).toBe(NOW - 60_000);
  });
});

describe("when a job counts as waiting for a wake", () => {
  const parked = (ageS: number, untilMs: number): DeliveryEntry => entry("confirming", ageS, { wait_until: iso(untilMs) });
  it("is not waiting within the range an awake frame needs, also without stats", () => {
    expect(waitsForWake(parked(52, NOW + 60_000), STATS, NOW)).toBe(false);
    expect(waitsForWake(parked(52, NOW + 60_000), null, NOW)).toBe(false);
    expect(waitsForWake(parked(53, NOW + 60_000), null, NOW)).toBe(true);
  });
  it("is still waiting at the very end of the wait, not after it", () => {
    expect(waitsForWake(parked(60, NOW), STATS, NOW)).toBe(true);
    expect(waitsForWake(parked(60, NOW - 1), STATS, NOW)).toBe(false);
  });
});

describe("when a job reads as stuck", () => {
  it("flips one second after p90 plus the grace", () => {
    expect(isStuck(entry("uploading", 67), STATS, NOW)).toBe(false);
    expect(isStuck(entry("uploading", 68), STATS, NOW)).toBe(true);
  });
});

describe("labels of finished deliveries", () => {
  it("calls only a superseded cancel superseded", () => {
    expect(phaseLabel(entry("shown"))).toBe("Angezeigt");
    expect(phaseLabel(entry("cancelled"))).toBe("Abgebrochen");
    expect(phaseLabel(entry("cancelled", 5, { error: "superseded" }))).toBe("Abgelöst");
  });
});

describe("the reason of a failure", () => {
  it("quotes an unknown message as it came and admits when there is none", () => {
    expect(failureReason("cloud said no", "Küche")).toBe("cloud said no");
    expect(failureReason(null, "Küche")).toBe("Grund unbekannt");
  });
});

describe("the sentence about each phase", () => {
  it("says what a queued job waits for, by the frame's reachability", () => {
    expect(phaseText(entry("queued"), ctx({ frameOnline: true }))).toBe("Wartet auf den vorherigen Auftrag an Küche.");
    expect(phaseText(entry("queued"), ctx({ frameOnline: null }))).toBe("Wartet auf den vorherigen Auftrag an Küche.");
    expect(phaseText(entry("queued"), ctx({ frameOnline: false }))).toBe("Wartet auf den vorherigen Auftrag an Küche. Danach erscheint das Bild, sobald sich der Rahmen meldet.");
  });
  it("has its own sentence for shown, preparing and backing up", () => {
    expect(phaseText(entry("shown"), ctx())).toBe(`Küche zeigt das Bild seit ${formatClock(NOW - 5000)}.`);
    expect(phaseText(entry("preparing"), ctx())).toBe("Das Bild wird für die sechs Farben des Rahmens aufbereitet.");
    expect(phaseText(entry("backing_up"), ctx())).toBe("Bilder auf dem Rahmen werden gesichert, bevor Platz geschaffen wird.");
  });
  it("quotes an unknown failure and leaves the special reasons to their own phases", () => {
    expect(phaseText(entry("failed", 5, { error: "cloud said no" }), ctx())).toContain("nicht angenommen: cloud said no.");
    expect(phaseText(entry("cancelled"), ctx())).toBe("Du hast den Auftrag abgebrochen.");
    expect(phaseText(entry("unconfirmed"), ctx())).toBe("Gesendet, aber nicht bestätigt. Vermutlich ist das Bild angekommen. Die Cloud hat es nur noch nicht gemeldet.");
    expect(phaseText(entry("shown", 5, { error: "disk_full" }), ctx())).toContain("zeigt das Bild seit");
  });
  it("says a confirming job takes longer only past p90", () => {
    expect(phaseText(entry("confirming", 52), ctx())).toBe("Der Rahmen wacht auf und holt das Bild.");
    expect(phaseText(entry("confirming", 53), ctx())).toBe("Dauert länger als sonst. Wir prüfen weiter.");
  });
});

describe("the arriving picture", () => {
  it("has an empty average colour when the backend sent none", () => {
    const d = entry("uploading", 5, { image_thumb_url: "/t.png", image_avg_color: null });
    expect(arrivalFor(d, STATS, NOW)?.avgColor).toBe("");
  });
});
