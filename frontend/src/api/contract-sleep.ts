/** Battery and sleep wire types, split from contract.ts (re-exported there). */
import type { NobodyHome } from "./contract-conditions";

type BatteryStatus = "estimate" | "lower_bound" | "collecting" | "rising" | "not_draining" | "stale" | "no_history";
type BatteryReason = "few_points" | "wide_range" | "schedule_changed";

/** How long one frame's battery lasts, made locally from the readings Home Assistant holds (no cloud request). Days are fractional. */
export interface BatteryRuntime {
  status: BatteryStatus;
  /** Why only a lower bound is given, null otherwise. */
  reason: BatteryReason | null;
  level: number | null;
  /** Most likely days left, null unless `status` is "estimate". */
  days: number | null;
  /** The cautious end in days, the number the sensor and the trigger use. */
  low: number | null;
  /** The far end in days, null when only the cautious end is honest. */
  high: number | null;
  /** The vendor's own figure limits the runtime. */
  capped: boolean;
  /** The frame's reporting step in percentage points. */
  step: number;
  window_days: number;
  drop_points: number;
  /** ISO times; the last charge seen and the level it went from and to. */
  charged_at: string | null;
  charge_from: number | null;
  charge_to: number | null;
  rising_since: string | null;
  /** The level the current climb started from, null when unknown. */
  rising_from: number | null;
  last_seen: string | null;
  method: string | null;
  /** While collecting: the days and percentage points of use still missing, and the day a first lower bound is possible. */
  missing_days: number;
  missing_points: number;
  bound_from: string | null;
}

/** The runtime at another image change rate. `days_high` is null when only the cautious end is honest. */
export interface BatteryWhatIf {
  per_day: number;
  days_low: number;
  days_high: number | null;
  method: "split" | "bounds" | "observed";
  capped: boolean;
  /** The rate the scheduler runs for this frame now (within rounding). */
  current: boolean;
}

/** Answer of `battery_runtime`: the forecast, the readings behind it (`[level, first seen, last seen]`) and the plan's own rate. */
export interface BatteryReply {
  runtime: BatteryRuntime | null;
  history: [number, string, string | null][];
  what_if: BatteryWhatIf[];
}

/** One weekly sleep window; `start` after `end` crosses midnight, equal times mean the whole day from `start`. */
export interface SleepWindow {
  /** 0 Monday to 6 Sunday. */
  days: number[];
  start: string;
  end: string;
}

export type SleepTargetType = "home" | "place" | "frame";

/** A named list of weekly windows in which the frames it reaches get no scheduled change. */
export interface SleepPlan {
  id: string;
  name: string | null;
  /** The rotation whose old quiet hours this plan came from, null for a plan made in the panel. */
  origin_rotation_id: string | null;
  target_type: SleepTargetType;
  target_id: string | null;
  windows: SleepWindow[];
  enabled: boolean;
}

/** Sleep without a weekly rhythm: away until a return time, or open until woken. */
export interface SleepHold {
  id: string;
  target_type: SleepTargetType;
  target_id: string | null;
  /** ISO time, null for an open hold. */
  until: string | null;
  source: "away" | "switch" | "service";
  created_at: string;
}

/** Days sleep adds to the battery: `high_days` is null when only the cautious end is honest. */
interface SleepGain {
  low_days: number;
  high_days: number | null;
}

/** What sleep means for one frame: whether it sleeps, until when, and what it saves. Counts are per week, never per day. */
export interface FrameSleep {
  device_id: string;
  asleep: boolean;
  reasons: ("plan" | "away" | "hold" | "nobody_home")[];
  plan_ids: string[];
  /** The first time no source holds the frame; null for an open hold or beyond eight days. */
  until: string | null;
  skipped_7d: number;
  planned_7d: number;
  planned_7d_without_sleep: number;
  /** Enabled rotations of this frame that sleep plans leave no minute to run. */
  dead_rotation_ids: string[];
  battery: {
    status: BatteryStatus;
    gain: SleepGain | null;
    forecast_with: { days: number; low_days: number; high_days: number | null } | null;
    missing_days: number;
    missing_points: number;
    lower_bound_date: string | null;
  } | null;
}

export interface SleepState {
  plans: SleepPlan[];
  holds: SleepHold[];
  frames: FrameSleep[];
  /** Which frames pause while nobody is home; optional only for fixtures that predate it, the backend always sends it. */
  nobody_home?: NobodyHome;
}

/** Real entity ids of the sleep entities, read from Home Assistant's entity registry (named in the server's language). */
export interface SleepEntityIds {
  home: string | null;
  /** Plan id to its switch. */
  plans: Record<string, string>;
  /** Device id to the frame's sleep switch and asleep sensor. */
  frames: Record<string, { sleep: string | null; asleep: string | null }>;
}

/** An enabled rotation no awake minute of the next eight days lets run, and the frames it fails on. */
export interface NeverRuns {
  rotation_id: string;
  device_ids: string[];
}
