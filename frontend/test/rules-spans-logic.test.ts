import { afterEach, describe, expect, it, vi } from "vitest";
import type { Rotation, RotationSpan } from "../src/api/contract";
import { activeSpans, activeSpansOn, nextRun, plannedChanges } from "../src/views/schedules/logic";
import { at, rot } from "./support/schedules-logic-fixtures";
import { times, window } from "./support/rules";

const RULES = times(window([3], "07:00", "09:00")).rules;
const span = (from: Date, to: Date, album = ""): RotationSpan => ({ start: from.toISOString(), end: to.toISOString(), rule_id: "w1", album_id: album });
/** A rotation as the backend sends it: the rules and the spans of 10 to 16 December 2026 (a Thursday is the first day). */
const sent = (patch: Partial<Rotation>): Rotation => ({ ...rot(), rules: RULES, spans_from: "2026-12-10", ...patch });

afterEach(() => vi.useRealTimers());

describe("rules read as spans", () => {
  it("activeSpans reads the spans of the coming weekday", () => {
    const r = sent({
      spans: [
        span(new Date(2026, 11, 10, 7), new Date(2026, 11, 10, 9), "a2"),
        // a stretch over midnight on Saturday to Sunday: each day gets its part
        span(new Date(2026, 11, 12, 22), new Date(2026, 11, 13, 2)),
        // the Thursday after: the first Thursday from spans_from wins
        span(new Date(2026, 11, 17, 8), new Date(2026, 11, 17, 10)),
      ],
    });
    expect(activeSpans(r, 3)).toEqual([{ span: { start: 420, end: 540 }, albumId: "a2" }]);
    expect(activeSpans(r, 5)).toEqual([{ span: { start: 1320, end: 1440 }, albumId: "a1" }]);
    expect(activeSpans(r, 6)).toEqual([{ span: { start: 0, end: 120 }, albumId: "a1" }]);
    expect(activeSpans(r, 0)).toEqual([]);
    expect(activeSpansOn(r, new Date(2026, 11, 17))).toEqual([{ span: { start: 480, end: 600 }, albumId: "a1" }]);
    expect(plannedChanges({ ...r, interval_minutes: 60 }, 3).map((c) => c.at)).toEqual([420, 480]);
    // without spans_from the first date is today
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 14, 12));
    const later = { ...r, spans_from: undefined, spans: [span(new Date(2026, 11, 17, 8), new Date(2026, 11, 17, 10))] };
    expect(activeSpans(later, 3)).toEqual([{ span: { start: 480, end: 600 }, albumId: "a1" }]);
  });

  it("outside source fills the gaps with the source album", () => {
    const r = sent({ outside: "source", spans: [span(new Date(2026, 11, 10, 7), new Date(2026, 11, 10, 9), "a2")] });
    expect(activeSpans(r, 3)).toEqual([
      { span: { start: 0, end: 420 }, albumId: "a1" },
      { span: { start: 420, end: 540 }, albumId: "a2" },
      { span: { start: 540, end: 1440 }, albumId: "a1" },
    ]);
    // a day without a span is the source all day, and holding stays silent outside
    expect(activeSpans(r, 4)).toEqual([{ span: { start: 0, end: 1440 }, albumId: "a1" }]);
    expect(activeSpans({ ...r, outside: "hold" }, 4)).toEqual([]);
  });

  it("a rotation without rules runs all day", () => {
    const r = sent({ rules: [], spans: [] });
    expect(activeSpans(r, 3)).toEqual([{ span: { start: 0, end: 1440 }, albumId: "a1" }]);
    expect(activeSpans({ ...r, outside: "source" }, 6)).toEqual([{ span: { start: 0, end: 1440 }, albumId: "a1" }]);
  });

  it("nextRun finds a change beyond a week from next_start", () => {
    const start = new Date(2026, 11, 26, 8);
    const r = sent({ spans: [], next_start: start.toISOString() });
    expect(nextRun(r, at(10))?.at).toEqual(start);
    // the album of the span that starts there, else the rotation's
    expect(nextRun({ ...r, spans: [span(start, new Date(2026, 11, 26, 10), "a2")] }, at(10))?.albumId).toBe("a2");
    expect(nextRun(r, at(10))?.albumId).toBe("a1");
    expect(nextRun({ ...r, next_start: null }, at(10))).toBeNull();
    expect(nextRun({ ...r, next_start: new Date(2026, 11, 9, 8).toISOString() }, at(10))).toBeNull();
    // a change inside the next 8 dates comes from the spans, not from next_start
    const near = sent({ interval_minutes: 120, spans: [span(new Date(2026, 11, 11, 7), new Date(2026, 11, 11, 9))], next_start: start.toISOString() });
    expect(nextRun(near, at(10))?.at).toEqual(at(7, 0, 11));
  });

  it("a draft with rules but no spans has no span", () => {
    const draft = { ...rot(), rules: RULES, spans: undefined, spans_from: undefined } as Rotation;
    expect(activeSpans(draft, 3)).toEqual([]);
    expect(plannedChanges(draft, 3)).toEqual([]);
    expect(nextRun(draft, at(10))).toBeNull();
  });
});
