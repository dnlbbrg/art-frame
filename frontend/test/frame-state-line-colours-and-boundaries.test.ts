import { beforeAll, describe, expect, it } from "vitest";
import type { FrameEntry } from "../src/api/contract";
import { buildFixture } from "../src/data/fixtures";
import { EXTERNAL_CHANGE_MS, frameState, isStale } from "../src/data/frame-state";
import { setLanguage } from "../src/i18n";

const NOW = Date.parse("2026-12-10T15:00:00");
const base: FrameEntry = buildFixture("default", NOW).bootstrap.frames.find((f) => f.info.device_id === "AA0000000001")!;

const iso = (ms: number) => new Date(ms).toISOString();
const online = (over: Partial<NonNullable<FrameEntry["status"]>> = {}): FrameEntry => ({
  ...base,
  temporary: null,
  reported_may_lag: false,
  status: { ...base.status!, online: true, observed_at: iso(NOW), ...over },
});
const MUTED = { swatch: "var(--af-text-3)", color: "var(--af-text-2)" };

beforeAll(() => setLanguage("de", "24"));

describe("frame state line", () => {
  it("colours an offline frame in the danger tones", () => {
    const state = frameState({ entry: online({ online: false }), nowMs: NOW });
    expect(state).toMatchObject({ kind: "offline", swatch: "var(--af-danger)", color: "var(--af-danger-text)" });
    expect(state.text).toMatch(/^Offline seit /);
  });

  it("shows a temporary show with a muted swatch, the timer icon and the return time", () => {
    const entry = { ...online(), temporary: { ...base.temporary!, until: "2026-12-10T18:30:00" } };
    expect(frameState({ entry, nowMs: NOW })).toMatchObject({ kind: "temporary", ...MUTED, icon: "timer", text: "Voriges Bild um 18:30" });
  });

  it("marks a change made elsewhere only for six seconds and only when one happened", () => {
    const entry = online();
    const external = frameState({ entry, externalAt: NOW - 1000, nowMs: NOW });
    expect(external).toMatchObject({ kind: "external", swatch: "var(--af-accent)", color: "var(--af-text-2)", text: "Von anderer Stelle geändert" });
    expect(frameState({ entry, externalAt: NOW - EXTERNAL_CHANGE_MS, nowMs: NOW }).kind).not.toBe("external");
    expect(frameState({ entry, externalAt: NOW - EXTERNAL_CHANGE_MS - 1, nowMs: NOW }).kind).not.toBe("external");
    expect(frameState({ entry, nowMs: NOW }).kind).not.toBe("external");
    expect(frameState({ entry, externalAt: 0, nowMs: NOW }).kind).not.toBe("external");
  });

  it("calls a frame stale after three missed polls, not at exactly three, in warning tones", () => {
    const limit = 3 * base.poll_interval_s * 1000;
    expect(isStale(online({ observed_at: iso(NOW - limit) }), NOW)).toBe(false);
    expect(isStale(online({ observed_at: iso(NOW - limit - 1000) }), NOW)).toBe(true);
    expect(frameState({ entry: online({ observed_at: iso(NOW - limit - 1000) }), nowMs: NOW })).toMatchObject({ kind: "stale", swatch: "var(--af-warning)", color: "var(--af-warning-text)" });
  });

  it("is never stale without a status or with an unreadable observation time", () => {
    expect(isStale({ ...base, status: null }, NOW)).toBe(false);
    expect(isStale(online({ observed_at: "not a time" }), NOW)).toBe(false);
  });

  it("keeps the colours of a cloud report, a confirmed picture, a missing status and a frame without a picture", () => {
    const reported = { reported_may_lag: true };
    expect(frameState({ entry: { ...online(), ...reported }, nowMs: NOW })).toMatchObject({ kind: "reported", ...MUTED });
    expect(frameState({ entry: online(), nowMs: NOW })).toMatchObject({ kind: "shown", swatch: "var(--af-success)", color: "var(--af-text-2)" });
    expect(frameState({ entry: { ...online(), status: null }, nowMs: NOW })).toMatchObject({ kind: "unknown", ...MUTED, text: "Lädt" });
    expect(frameState({ entry: online({ reported: null }), nowMs: NOW })).toMatchObject({ kind: "unreported", ...MUTED, text: "Noch ohne Bild" });
  });
});
