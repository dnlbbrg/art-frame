import { beforeAll, describe, expect, it } from "vitest";
import type { ConfirmStats, DeliveryEntry, FrameEntry } from "../src/api/contract";
import { deliveryLabel, formatSpan, isStuck, nextWakeMs, overallProgress, phaseText, segmentsFor, waitEndMs } from "../src/data/delivery";
import { frameState } from "../src/data/frame-state";
import { buildFixture } from "../src/data/fixtures";
import { formatClock, setLanguage } from "../src/i18n";
import { stateSummary } from "../src/views/frames/logic";

const NOW = Date.parse("2026-12-13T16:49:38Z");
const fixture = buildFixture("default", NOW);
const base = fixture.bootstrap.frames[0]!;
const baseDelivery = fixture.bootstrap.deliveries[0]!;

/** A Gen 1 frame whose last wake was 46 s ago and wakes every 15 minutes (the measured rhythm). */
const WAKE = { last_at: new Date(NOW - 46_000).toISOString(), every_s: 900, cap_s: 7200 };
const sleeping = (stats: Partial<ConfirmStats> = {}): FrameEntry => ({ ...base, confirm_stats: { median_s: 30, p90_s: 52, wake: WAKE, ...stats } });
const awake: FrameEntry = { ...base, confirm_stats: { median_s: 30, p90_s: 52 } };

const job = (ageS: number): DeliveryEntry => ({
  ...baseDelivery,
  device_id: base.info.device_id,
  phase: "confirming",
  created_at: new Date(NOW - (ageS + 2) * 1000).toISOString(),
  updated_at: new Date(NOW - ageS * 1000).toISOString(),
});

/** What the ticket and dock, the frame list and the page summary each say about one frame mid job. */
function surfaces(entry: FrameEntry, d: DeliveryEntry, nowMs: number): { ticket: boolean; list: boolean; summary: string } {
  const state = frameState({ entry, delivery: d, nowMs });
  const list = { ...entry, info: { ...entry.info, device_id: "x" } };
  return {
    ticket: isStuck(d, entry.confirm_stats, nowMs),
    list: state.stuck === true,
    summary: stateSummary([list], nowMs, () => state),
  };
}

beforeAll(() => setLanguage("de", "24"));

describe("a frame that sleeps is waited for, not called late", () => {
  it("1:31 min into the wait of a sleeping Gen 1 is no false alarm, on every surface", () => {
    const d = job(91);
    const s = surfaces(sleeping(), d, NOW);
    expect(s).toEqual({ ticket: false, list: false, summary: "1 Rahmen, im Wechsel." });
    expect(deliveryLabel(d, sleeping().confirm_stats, NOW)).toBe("Rahmen holt ab");
    const text = phaseText(d, { frameName: "AI Art Frame", frameOnline: true, stats: sleeping().confirm_stats, nowMs: NOW, clock: formatClock });
    expect(text).toBe(`Der Rahmen schläft. Er holt das Bild beim nächsten Aufwachen, etwa um ${formatClock(NOW - 46_000 + 900_000)}.`);
  });

  it("the same wait of a frame that is always awake is stuck, and all three surfaces agree", () => {
    const s = surfaces(awake, job(91), NOW);
    expect(s).toEqual({ ticket: true, list: true, summary: "1 Rahmen, dauert zu lang." });
  });

  it("is stuck only past the expected wake plus one rhythm, again on every surface", () => {
    const wake = NOW - 46_000 + 900_000;
    const d = job(91);
    expect(surfaces(sleeping(), d, wake + 800_000).ticket).toBe(false);
    for (const at of [wake + 901_000]) {
      const s = surfaces(sleeping(), d, at);
      expect(s).toMatchObject({ ticket: true, list: true });
      expect(s.summary).toBe("1 Rahmen, dauert zu lang.");
    }
  });

  it("an awake frame's first minute keeps its range: no wake sentence before p90", () => {
    const d = job(31);
    const text = phaseText(d, { frameName: "F8", frameOnline: true, stats: sleeping().confirm_stats, nowMs: NOW, clock: formatClock });
    expect(text).toBe("Der Rahmen wacht auf und holt das Bild.");
    expect(surfaces(sleeping(), d, NOW).ticket).toBe(false);
  });

  it("keeps waiting past the backend's 300 s window: 8 min in, the next wake 7 min away, no alarm", () => {
    const d = job(480);
    expect(surfaces(sleeping(), d, NOW)).toEqual({ ticket: false, list: false, summary: "1 Rahmen, im Wechsel." });
    expect(segmentsFor(d, sleeping().confirm_stats, NOW).find((s) => s.id === "confirming")).toMatchObject({ waiting: true });
  });

  it("without a measured rhythm the sentence names no time, and a stuck job is flagged after the cap on every surface", () => {
    const entry = sleeping({ wake: { last_at: null, every_s: null, cap_s: 7200 } });
    const d = job(91);
    expect(isStuck(d, entry.confirm_stats, NOW)).toBe(false);
    expect(phaseText(d, { frameName: "x", frameOnline: true, stats: entry.confirm_stats, nowMs: NOW, clock: formatClock })).toBe("Der Rahmen schläft. Er holt das Bild beim nächsten Aufwachen.");
    const end = Date.parse(d.updated_at) + 7200_000;
    expect(surfaces(entry, d, end - 1000).ticket).toBe(false);
    expect(surfaces(entry, d, end + 1000)).toEqual({ ticket: true, list: true, summary: "1 Rahmen, dauert zu lang." });
  });

  it("a rhythm never lifts the wait past the cap", () => {
    const entry = sleeping({ wake: { last_at: new Date(NOW - 46_000).toISOString(), every_s: 5400, cap_s: 7200 } });
    const d = job(91);
    expect(waitEndMs(d, entry.confirm_stats)).toBe(Date.parse(d.updated_at) + 7200_000);
  });

  it("rolls the last wake forward to the first one after a moment", () => {
    expect(nextWakeMs(sleeping().confirm_stats, NOW)).toBe(NOW - 46_000 + 900_000);
    expect(nextWakeMs(sleeping().confirm_stats, NOW + 900_000)).toBe(NOW - 46_000 + 1_800_000);
  });

  it("the bar waits instead of filling while the wake is open, and the awake bar still fills", () => {
    const waiting = segmentsFor(job(91), sleeping().confirm_stats, NOW).find((s) => s.id === "confirming")!;
    expect(waiting).toMatchObject({ state: "active", waiting: true });
    const filling = segmentsFor(job(91), awake.confirm_stats, NOW).find((s) => s.id === "confirming")!;
    expect(filling.waiting).toBeUndefined();
    expect(overallProgress(job(91), sleeping().confirm_stats, NOW)).toBeLessThan(overallProgress(job(91), awake.confirm_stats, NOW));
  });
});

describe("one duration format", () => {
  it("never mixes 1:31 min with 31 s", () => {
    expect(formatSpan(31)).toBe("31 s");
    expect(formatSpan(91)).toBe("1 Min.");
    expect(formatSpan(120)).toBe("2 Min.");
    expect(formatSpan(3900)).toBe("1 Std. 5 Min.");
  });
});
