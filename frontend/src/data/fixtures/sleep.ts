/**
 * Sleep (`sleep` in the bootstrap): the Ruhezeiten scenarios on the four default frames. Every figure
 * is invented to show the wording and the arithmetic (planned and skipped counts are per week, never per day), none of
 * it is a measurement. Times are relative to "now" so the fixture stays current at any date.
 *
 * `sleepleer` no plan, `sleepnacht` one nightly plan, `sleepnie` a plan that leaves a rotation no minute to run,
 * `sleepautomation` an open hold (the Ruhemodus switch), `sleepaway` the whole home away until a return date.
 */
import type { FrameSleep, SleepHold, SleepPlan, SleepState } from "../../api/contract";
import type { MockData } from "../fixtures";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

/** The battery block per frame: the states of the sleep section's table, one on each default frame. */
const BATTERY: Record<string, FrameSleep["battery"]> = {
  AA0000000001: {
    status: "estimate",
    gain: { low_days: 7.95, high_days: null },
    forecast_with: { days: 74, low_days: 49, high_days: 95 },
    missing_days: 0,
    missing_points: 0,
    lower_bound_date: null,
  },
  AA0000000002: { status: "lower_bound", gain: null, forecast_with: null, missing_days: 0, missing_points: 0, lower_bound_date: "2028-09-28T00:00:00+00:00" },
  AA0000000003: { status: "collecting", gain: null, forecast_with: null, missing_days: 1, missing_points: 2, lower_bound_date: null },
  AA0000000004: {
    status: "estimate",
    gain: null,
    forecast_with: { days: 63, low_days: 52, high_days: 80 },
    missing_days: 0,
    missing_points: 0,
    lower_bound_date: null,
  },
};

/** Planned changes a week without sleep per frame: the first has no schedule at all. */
const PLANNED: Record<string, number> = { AA0000000001: 0, AA0000000002: 84, AA0000000003: 84, AA0000000004: 112 };

type Figures = { skipped: number; asleep: boolean; reasons: FrameSleep["reasons"]; until: string | null; plans: string[]; dead: string[] };

function framesOf(data: MockData, figures: (id: string) => Figures, planned: (id: string, skipped: number) => number): FrameSleep[] {
  return data.bootstrap.frames.map((f) => {
    const id = f.info.device_id;
    const fig = figures(id);
    const without = PLANNED[id] ?? 0;
    return {
      device_id: id,
      asleep: fig.asleep,
      reasons: fig.reasons,
      plan_ids: fig.plans,
      until: fig.until,
      skipped_7d: fig.skipped,
      planned_7d: planned(id, fig.skipped),
      planned_7d_without_sleep: without,
      dead_rotation_ids: fig.dead,
      battery: f.status?.battery == null ? null : (BATTERY[id] ?? null),
    };
  });
}

const NIGHT: SleepPlan = {
  id: "night",
  name: "Nachtruhe",
  origin_rotation_id: null,
  target_type: "home",
  target_id: null,
  windows: [{ days: ALL_DAYS, start: "22:00", end: "07:00" }],
  enabled: true,
};

/** Skipped changes a week under the night plan, per frame (21 of 280 on the three frames that have a schedule). */
const NIGHT_SKIPPED: Record<string, number> = { AA0000000001: 0, AA0000000002: 28, AA0000000003: 28, AA0000000004: 28 };

function withSleep(data: MockData, sleep: SleepState): MockData {
  return { ...data, bootstrap: { ...data.bootstrap, sleep } };
}

const awake = (skipped: number, plans: string[] = [], dead: string[] = []): Figures => ({ skipped, asleep: false, reasons: [], until: null, plans, dead });

/** The default fixture's frames with no plan: nothing is skipped, nothing sleeps. */
export const sleepleer = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withSleep(data, {
    plans: [],
    holds: [],
    frames: framesOf(
      data,
      () => awake(0),
      (id, skipped) => (PLANNED[id] ?? 0) - skipped,
    ),
  });
};

/** One nightly plan for the whole home, Friday afternoon: awake now, 84 of 280 planned changes skipped a week. */
export const sleepnacht = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withSleep(data, {
    plans: [NIGHT],
    holds: [],
    frames: framesOf(
      data,
      (id) => awake(NIGHT_SKIPPED[id] ?? 0, ["night"]),
      (id, skipped) => (PLANNED[id] ?? 0) - skipped,
    ),
  });
};

/** A second plan covers every window of "Wohnzimmer": that rotation never changes a picture. */
export const sleepnie = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const dayPlan: SleepPlan = {
    id: "wohnzimmer-tag",
    name: "Wohnzimmer tagsüber",
    origin_rotation_id: null,
    target_type: "place",
    target_id: "place-wohnzimmer",
    windows: [{ days: [0, 1, 2, 3, 4], start: "06:00", end: "23:00" }],
    enabled: true,
  };
  const skipped: Record<string, number> = { AA0000000001: 0, AA0000000002: 84, AA0000000003: 84, AA0000000004: 28 };
  const dead = (id: string): string[] => (id === "AA0000000002" || id === "AA0000000003" ? ["rot-1"] : []);
  return withSleep(data, {
    plans: [NIGHT, dayPlan],
    holds: [],
    frames: framesOf(
      data,
      (id) => awake(skipped[id] ?? 0, id === "AA0000000002" || id === "AA0000000003" ? ["night", dayPlan.id] : ["night"], dead(id)),
      (id, skip) => (dead(id).length > 0 ? 0 : (PLANNED[id] ?? 0) - skip),
    ),
  });
};

/** The open hold of the Ruhemodus switch, set at 9:12 this morning: every frame sleeps until somebody wakes it. */
export const sleepautomation = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const hold: SleepHold = {
    id: "hold-1",
    target_type: "home",
    target_id: null,
    until: null,
    source: "switch",
    created_at: new Date(nowMs - 5 * HOUR_MS).toISOString(),
  };
  return withSleep(data, {
    plans: [NIGHT],
    holds: [hold],
    frames: framesOf(
      data,
      (id) => ({ skipped: id === "AA0000000001" ? 0 : 6, asleep: true, reasons: ["hold"], until: null, plans: [], dead: [] }),
      (id) => PLANNED[id] ?? 0,
    ),
  });
};

/** The whole home away for three weeks: the return date is the wake. */
export const sleepaway = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const back = new Date(nowMs + 17 * DAY_MS);
  back.setHours(0, 0, 0, 0);
  const hold: SleepHold = {
    id: "away-1",
    target_type: "home",
    target_id: null,
    until: back.toISOString(),
    source: "away",
    created_at: new Date(nowMs - 5 * HOUR_MS).toISOString(),
  };
  return withSleep(data, {
    plans: [NIGHT],
    holds: [hold],
    frames: framesOf(
      data,
      (id) => ({ skipped: id === "AA0000000001" ? 0 : 6, asleep: true, reasons: ["away", "plan"], until: back.toISOString(), plans: ["night"], dead: [] }),
      (id) => PLANNED[id] ?? 0,
    ),
  });
};

export const SLEEP = {
  /** The sleep state of a fixture that has none: nothing planned, nothing asleep, every frame counted at zero. */
  empty(deviceIds: readonly string[]): SleepState {
    return {
      plans: [],
      holds: [],
      frames: deviceIds.map((device_id) => ({
        device_id,
        asleep: false,
        reasons: [],
        plan_ids: [],
        until: null,
        skipped_7d: 0,
        planned_7d: 0,
        planned_7d_without_sleep: 0,
        dead_rotation_ids: [],
        battery: null,
      })),
    };
  },
};
