/**
 * Battery runtime (`artframe_studio/battery_runtime`): the four battery states on the four default
 * frames. Every figure comes out of the reference model run on synthetic histories (invented drain, not a
 * measurement). Times are days from "now" (negative: before now) so the fixture stays current at any date.
 */
import type { BatteryReply, BatteryRuntime, BatteryWhatIf } from "../../api/contract";
import type { MockData } from "../fixtures";

const DAY_MS = 86_400_000;

type TimeKeys = "charged_at" | "rising_since" | "last_seen" | "bound_from";
type Spec = {
  runtime: Omit<BatteryRuntime, TimeKeys> & Record<TimeKeys, number | null>;
  /** [level, first seen, last seen] with days from now. */
  history: [number, number, number | null][];
  /** The rotation editor's rows: the runtime at each offered interval. */
  whatIf: BatteryWhatIf[];
  /** The frame's own rate, the extra row of the detail; null while no forecast exists. */
  own: BatteryWhatIf | null;
};

const SPECS: Record<string, Spec> = {
  AA0000000001: {
    // range
    runtime: {
      status: "estimate",
      reason: null,
      level: 65,
      days: 68.74,
      low: 66.36,
      high: 71.28,
      capped: false,
      step: 1,
      window_days: 33.2,
      drop_points: 35,
      charged_at: -33.85,
      charge_from: 31,
      charge_to: 100,
      rising_since: null,
      rising_from: null,
      last_seen: null,
      method: "split",
      missing_days: 0,
      missing_points: 0,
      bound_from: null,
    },
    history: [
      [31, -34.0, -33.9],
      [60, -33.85, null],
      [88, -33.8, null],
      [100, -33.75, -33.2],
      [99, -32.908, -32.252],
      [98, -32.242, -31.627],
      [97, -31.617, -30.492],
      [96, -30.481, -29.044],
      [95, -29.033, -28.377],
      [94, -28.367, -27.752],
      [93, -27.742, -26.919],
      [92, -26.908, -25.169],
      [91, -25.158, -24.502],
      [90, -24.492, -23.877],
      [89, -23.867, -23.21],
      [88, -23.2, -21.46],
      [87, -21.45, -20.637],
      [86, -20.627, -20.002],
      [85, -19.992, -19.346],
      [84, -19.335, -17.773],
      [83, -17.762, -16.773],
      [82, -16.762, -16.127],
      [81, -16.117, -15.492],
      [80, -15.481, -14.21],
      [79, -14.2, -12.919],
      [78, -12.908, -12.252],
      [77, -12.242, -11.627],
      [76, -11.617, -10.492],
      [75, -10.481, -9.044],
      [74, -9.033, -8.377],
      [73, -8.367, -7.752],
      [72, -7.742, -6.919],
      [71, -6.908, -5.169],
      [70, -5.158, -4.502],
      [69, -4.492, -3.877],
      [68, -3.867, -3.21],
      [67, -3.2, -1.46],
      [66, -1.45, -0.637],
      [65, -0.627, -0.002],
    ],
    whatIf: [
      { per_day: 96, days_low: 9.66, days_high: 15.81, method: "split", capped: false, current: false },
      { per_day: 24, days_low: 37.25, days_high: 45.6, method: "split", capped: false, current: false },
      { per_day: 12, days_low: 66.36, days_high: 71.28, method: "split", capped: false, current: true },
      { per_day: 1, days_low: 114.47, days_high: null, method: "split", capped: false, current: false },
    ],
    own: { per_day: 12, days_low: 66.36, days_high: 71.28, method: "split", capped: false, current: true },
  },
  AA0000000002: {
    // soon
    runtime: {
      status: "estimate",
      reason: null,
      level: 19,
      days: 3.65,
      low: 3.56,
      high: 3.8,
      capped: false,
      step: 1,
      window_days: 6.0,
      drop_points: 31,
      charged_at: null,
      charge_from: null,
      charge_to: null,
      rising_since: null,
      rising_from: null,
      last_seen: null,
      method: "theil_sen",
      missing_days: 0,
      missing_points: 0,
      bound_from: null,
    },
    history: [
      [50, -6.0, -5.927],
      [49, -5.917, -5.74],
      [48, -5.729, -5.531],
      [47, -5.521, -5.344],
      [46, -5.333, -5.156],
      [45, -5.146, -4.969],
      [44, -4.958, -4.76],
      [43, -4.75, -4.573],
      [42, -4.562, -4.385],
      [41, -4.375, -4.198],
      [40, -4.188, -4.01],
      [39, -4.0, -3.802],
      [38, -3.792, -3.615],
      [37, -3.604, -3.427],
      [36, -3.417, -3.24],
      [35, -3.229, -3.031],
      [34, -3.021, -2.844],
      [33, -2.833, -2.656],
      [32, -2.646, -2.469],
      [31, -2.458, -2.26],
      [30, -2.25, -2.073],
      [29, -2.062, -1.885],
      [28, -1.875, -1.698],
      [27, -1.688, -1.51],
      [26, -1.5, -1.302],
      [25, -1.292, -1.115],
      [24, -1.104, -0.927],
      [23, -0.917, -0.74],
      [22, -0.729, -0.531],
      [21, -0.521, -0.344],
      [20, -0.333, -0.156],
      [19, -0.146, 0.0],
    ],
    whatIf: [
      { per_day: 24, days_low: 3.56, days_high: null, method: "bounds", capped: false, current: false },
      { per_day: 12, days_low: 3.56, days_high: null, method: "bounds", capped: false, current: false },
      { per_day: 1, days_low: 3.56, days_high: null, method: "bounds", capped: false, current: false },
    ],
    own: { per_day: 48, days_low: 3.56, days_high: 3.8, method: "observed", capped: false, current: true },
  },
  AA0000000003: {
    // bound
    runtime: {
      status: "lower_bound",
      reason: "few_points",
      level: 85,
      days: null,
      low: 637.5,
      high: null,
      capped: false,
      step: 1,
      window_days: 15.0,
      drop_points: 1,
      charged_at: null,
      charge_from: null,
      charge_to: null,
      rising_since: null,
      rising_from: null,
      last_seen: null,
      method: null,
      missing_days: 0,
      missing_points: 0,
      bound_from: null,
    },
    history: [
      [86, -15.0, -2.208],
      [85, -2.198, 0.0],
    ],
    whatIf: [
      { per_day: 96, days_low: 7.08, days_high: null, method: "bounds", capped: false, current: false },
      { per_day: 24, days_low: 28.33, days_high: null, method: "bounds", capped: false, current: false },
      { per_day: 12, days_low: 56.67, days_high: null, method: "bounds", capped: false, current: false },
      { per_day: 1, days_low: 637.5, days_high: null, method: "bounds", capped: false, current: true },
    ],
    own: { per_day: 1, days_low: 637.5, days_high: null, method: "bounds", capped: false, current: true },
  },
  AA0000000004: {
    // fresh
    runtime: {
      status: "collecting",
      reason: null,
      level: 100,
      days: null,
      low: null,
      high: null,
      capped: false,
      step: 1,
      window_days: 1.1,
      drop_points: 0,
      charged_at: -1.104,
      charge_from: 24,
      charge_to: 100,
      rising_since: null,
      rising_from: null,
      last_seen: null,
      method: null,
      missing_days: 1.9,
      missing_points: 4,
      bound_from: 12.9,
    },
    history: [
      [30, -20.0, -18.469],
      [29, -18.458, -15.344],
      [28, -15.333, -12.208],
      [27, -12.198, -9.073],
      [26, -9.062, -6.01],
      [25, -6.0, -2.875],
      [24, -2.865, -1.0],
      [34, -1.104, null],
      [44, -1.083, null],
      [54, -1.062, null],
      [64, -1.042, null],
      [74, -1.021, null],
      [84, -1.0, null],
      [94, -0.979, null],
      [100, -0.958, null],
      [100, -0.938, -0.006],
    ],
    whatIf: [],
    own: null,
  },
};

/** The measured Gen 1 series with wake jitter (43, 46, 40, 46 within 48 minutes, no charger): the model reads it as still collecting, never as rising. */
const JITTER: Spec = {
  runtime: {
    status: "collecting",
    reason: null,
    level: 40,
    days: null,
    low: null,
    high: null,
    capped: false,
    step: 3,
    window_days: 0.023,
    drop_points: 6,
    charged_at: null,
    charge_from: null,
    charge_to: null,
    rising_since: null,
    rising_from: null,
    last_seen: null,
    method: null,
    missing_days: 2.98,
    missing_points: 6,
    bound_from: 13.98,
  },
  history: [
    [43, -0.0334, -0.0236],
    [46, -0.0229, -0.0146],
    [40, -0.0125, -0.001],
    [46, -0.0008, null],
  ],
  whatIf: [],
  own: null,
};

/** An early discharge step (90 to 55), a long flat stretch, then a real charge (53 to 61 within four readings): the model reads it as rising. */
const CHARGE: Spec = {
  runtime: {
    status: "rising",
    reason: null,
    level: 61,
    days: null,
    low: null,
    high: null,
    capped: false,
    step: 1,
    window_days: 0.1,
    drop_points: 37,
    charged_at: null,
    charge_from: null,
    charge_to: null,
    rising_since: -0.027,
    rising_from: 53,
    last_seen: null,
    method: null,
    missing_days: 0,
    missing_points: 0,
    bound_from: null,
  },
  history: [
    [90, -0.125, -0.114],
    [55, -0.104, -0.093],
    [54, -0.083, -0.062],
    [53, -0.052, -0.031],
    [54, -0.027, -0.021],
    [57, -0.016, -0.01],
    [61, -0.0057, null],
  ],
  whatIf: [],
  own: null,
};

/** The synthetic series a lab fixture swaps in for the first frame. */
const SERIES = { jitter: JITTER, charge: CHARGE } as const;
export type BatterySeries = keyof typeof SERIES;

/** A frame the model has no reading for yet. */
const NO_HISTORY: BatteryRuntime = {
  status: "no_history",
  reason: null,
  level: null,
  days: null,
  low: null,
  high: null,
  capped: false,
  step: 1,
  window_days: 0,
  drop_points: 0,
  charged_at: null,
  charge_from: null,
  charge_to: null,
  rising_since: null,
  rising_from: null,
  last_seen: null,
  method: null,
  missing_days: 0,
  missing_points: 0,
  bound_from: null,
};

export const BATTERY = {
  /** The answer of `battery_runtime` per frame at `nowMs`; a frame without a spec, or no `nowMs`, reports no history. */
  reply(nowMs: number | null, deviceId: string, series: BatterySeries | null = null): BatteryReply {
    const spec = nowMs === null ? undefined : series && deviceId === "AA0000000001" ? SERIES[series] : SPECS[deviceId];
    const at = (days: number): string => new Date((nowMs ?? 0) + days * DAY_MS).toISOString();
    const maybe = (days: number | null): string | null => (days === null ? null : at(days));
    if (!spec) return { runtime: { ...NO_HISTORY }, history: [], what_if: [] };
    const r = spec.runtime;
    return {
      runtime: { ...r, charged_at: maybe(r.charged_at), rising_since: maybe(r.rising_since), last_seen: maybe(r.last_seen), bound_from: maybe(r.bound_from) },
      history: spec.history.map(([level, first, last]) => [level, at(first), maybe(last)]),
      what_if: spec.own ? [structuredClone(spec.own)] : [],
    };
  },
  /** The rows the rotation editor shows for one frame (`preview_usage`): the runtime at each offered interval. */
  editorRows(nowMs: number | null, deviceId: string): BatteryWhatIf[] {
    return nowMs === null ? [] : structuredClone(SPECS[deviceId]?.whatIf ?? []);
  },
};

/** The default fixture with each frame's level set to the level its forecast was made at. */
export const battery = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const frames = data.bootstrap.frames.map((entry) => {
    const level = SPECS[entry.info.device_id]?.runtime.level;
    return !entry.status || level === null || level === undefined ? entry : { ...entry, status: { ...entry.status, battery: level } };
  });
  return { ...data, bootstrap: { ...data.bootstrap, frames } };
};
