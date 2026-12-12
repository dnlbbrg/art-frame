import type { Place, Rotation, RotationDraft, Usage } from "../../api/contract";
import { budgetLevel, CALLS_PER_CHANGE, callsPerDay, DAY_MIN, isRunning, type BudgetLevel, minutesOf, MIN_INTERVAL, plannedChanges, targetFrameIds, weekdayOf } from "./logic";

/** Requests planned at a minute of today on top of the observed pace (negative when a change saves requests). */
export interface PlannedLoad {
  at: number;
  calls: number;
}

/**
 * When the share would run out at today's pace (a straight line from midnight) plus the `extra` requests
 * planned later today, or null when it will not run out today or there is nothing to extrapolate yet.
 * shortcut: linear pace, upgrade when the backend sends an hourly curve.
 */
export function runOutTime(used: number, share: number, now: Date, extra: PlannedLoad[] = []): Date | null {
  const elapsed = minutesOf(now);
  if (used <= 0 || elapsed <= 0 || share <= 0) return null;
  if (used >= share) return now;
  const rate = used / elapsed;
  const at = (minute: number): Date => new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, Math.round(minute));
  let level = used;
  let from = elapsed;
  const steps = extra.filter((e) => e.at > elapsed).sort((a, b) => a.at - b.at);
  for (const step of [...steps, { at: DAY_MIN, calls: 0 }]) {
    const reach = from + (share - level) / rate;
    if (reach < step.at) return at(reach);
    level += rate * (step.at - from) + step.calls;
    from = step.at;
    if (level >= share) return from >= DAY_MIN ? null : at(from);
  }
  return null;
}

/** Minutes left until local midnight. */
export function minutesToMidnight(now: Date): number {
  return DAY_MIN - minutesOf(now);
}

export interface Projection {
  /** Where the marker sits on the meter, at most the share. */
  at: number;
  /** Requests expected by midnight. */
  value: number;
  /** The projection passes the share. */
  over: boolean;
  /** When the share runs out at today's pace, when it does. */
  runOut: Date | null;
}

/**
 * The projection marker of the budget meter, or null when there is nothing honest to show: no
 * request yet today (a line through zero says nothing), the share is already spent, or the backend
 * sent no projection. A projection below what is already used is lifted to it. `extra` adds requests a
 * draft plans later today to the run out time.
 */
export function projection(used: number, share: number, projected: number | null, now: Date, extra: PlannedLoad[] = []): Projection | null {
  if (projected === null || used <= 0 || share <= 0 || used >= share) return null;
  const raw = Math.max(projected, used);
  const over = raw > share;
  return { at: Math.min(raw, share), value: roundForecast(raw, share), over, runOut: over ? runOutTime(used, share, now, extra) : null };
}

/**
 * A forecast reads "etwa N", so Settings and the editor round it the same way: to tens, never onto
 * the other side of the share (a forecast just past the share does not read as exactly the share).
 */
export function roundForecast(n: number, share: number): number {
  const r = Math.round(n / 10) * 10;
  return n > share ? Math.max(r, Math.ceil((share + 1) / 10) * 10) : Math.min(r, share);
}

export interface EditorBudgetInput {
  usage: Pick<Usage, "used_today" | "share" | "projected">;
  /** Saved rotations; the one being edited is replaced by the draft. */
  rotations: Rotation[];
  places: Place[];
  draft: RotationDraft;
  /** The saved version of the draft, null for a new schedule. */
  editing: Rotation | null;
  /** The backend's estimate of all schedules per day with the draft (`rotation/preview_usage`), if any. */
  preview?: number | null;
}

export interface EditorBudget {
  used: number;
  share: number;
  /** The one day total: requests expected by midnight with this draft, rounded like every forecast. */
  forecast: number;
  /** The meter's fills, summing to the forecast: used so far, the rest of the day, what this draft adds today. */
  fills: { used: number; others: number; mine: number };
  /** This schedule's own cost on an average day. */
  mine: number;
  level: BudgetLevel;
  /** When the share runs out today, when it does. */
  runOut: Date | null;
  /** Saving is blocked: the draft itself pushes the day past the share. */
  blocked: boolean;
}

/**
 * The request budget of the schedule editor, one day total for figure, meter and level (design
 * system 5.10). With a pace (requests already counted and a backend projection) the forecast is
 * today's pace plus the changes this draft still adds today, the saved version's changes taken out.
 * Without a pace (no request yet today, or the backend sent no projection) it is the plan: what is
 * used plus every schedule's cost of a whole day.
 */
export function editorBudget(input: EditorBudgetInput, now: Date): EditorBudget {
  const { usage, places, draft, editing } = input;
  const used = usage.used_today;
  const share = usage.share;
  const frames = (r: Pick<Rotation, "target_type" | "target_id">): number => Math.max(1, targetFrameIds(r, places, input.rotations).length);
  const mine = callsPerDay(draft as Rotation, frames(draft));
  const today = weekdayOf(now);
  const from = minutesOf(now);
  const restOfToday = (r: Rotation, sign: number): PlannedLoad[] =>
    plannedChanges(r, today)
      .filter((c) => c.at > from)
      .map((c) => ({ at: c.at, calls: sign * frames(r) * CALLS_PER_CHANGE }));
  const extra = [...(isRunning(draft) ? restOfToday(draft as Rotation, 1) : []), ...(editing && isRunning(editing) ? restOfToday(editing, -1) : [])];
  const delta = extra.reduce((sum, e) => sum + e.calls, 0);
  const pace = projection(used, share, usage.projected === null ? null : Math.max(used, usage.projected) + delta, now, extra);
  if (pace) {
    const raw = Math.max(used, Math.max(used, usage.projected ?? 0) + delta);
    const own = Math.max(0, delta);
    const level = budgetLevel(raw, share);
    return {
      used,
      share,
      forecast: pace.value,
      fills: { used, others: Math.max(0, raw - used - own), mine: own },
      mine,
      level,
      runOut: pace.runOut,
      blocked: level === "over" && delta > 0,
    };
  }
  const others = input.rotations.filter((r) => isRunning(r) && r.id !== editing?.id).reduce((sum, r) => sum + callsPerDay(r, frames(r)), 0);
  const own = isRunning(draft) ? mine : 0;
  const raw = Math.max(used + others + own, used + (input.preview ?? 0));
  const level = budgetLevel(raw, share);
  return {
    used,
    share,
    forecast: roundForecast(raw, share),
    fills: { used, others: raw - used - own, mine: own },
    mine,
    level,
    runOut: null,
    blocked: level === "over" && own > 0,
  };
}

/** Smallest interval (steps of 5 min, at least `floor`) at which the draft no longer blocks saving, or null. */
export function fittingIntervalFor(input: EditorBudgetInput, now: Date, floor = MIN_INTERVAL): number | null {
  for (let m = Math.max(floor, MIN_INTERVAL); m <= DAY_MIN; m += 5) {
    if (!editorBudget({ ...input, preview: null, draft: { ...input.draft, interval_minutes: m } }, now).blocked) return m;
  }
  return null;
}
