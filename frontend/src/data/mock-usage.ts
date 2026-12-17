/** The mock transport's answer to `rotation/preview_usage`, split from mock.ts. */
import type { BatteryWhatIf, FrameEntry, Place, Rotation, RotationDraft, RotationPreview, SleepState, Usage } from "../api/contract";
import { intervalProblem, normalizeRotation, PRESET_INTERVALS } from "../views/frames/shows-logic";
import { MAX_RULES } from "../views/schedules/rule-draft";
import { callsPerDay, isRunning, plannedChanges, targetFrameIds, WEEK } from "../views/schedules/logic";
import { planSpansOn } from "../views/schedules/sleep-logic";
import { dayOf, isoOf, weekdayOf } from "./mock-rules";
import { problemOf, wireRotation } from "./mock-rules-serve";
import { ApiError } from "./transport";
import { haToday } from "./store-rules";

/** What the figures need from the mock: the stored state at the moment of the call. */
export interface UsageContext {
  usage: Usage;
  rotations: Rotation[];
  places: Place[];
  sleep: SleepState;
  frames: FrameEntry[];
  battery: Record<string, BatteryWhatIf[]>;
  nowMs: number;
  timeZone?: string;
}

/** The first key under which the backend's `validate` refuses a draft (the ones the editor can reach), or null: what Save would be refused for. */
function refusalOf(draft: RotationDraft, today: string): string | null {
  const problem = intervalProblem(draft.interval_minutes);
  if (problem) return problem === "min" ? "interval_too_short" : "interval_too_long";
  const rules = draft.rules ?? [];
  const found = rules.map(problemOf).find((key) => key);
  if (found) return found;
  const limit = isoOf(dayOf(today) + 365);
  if (rules.some((r) => r.start_date > limit || r.add.some((d) => d > limit))) return "rule_far";
  if (rules.length > MAX_RULES) return "rule_too_many";
  const kinds = (draft.conditions ?? []).map((c) => c.kind);
  return new Set(kinds).size !== kinds.length ? "condition_duplicate" : null;
}

/**
 * The figures of a draft like the backend counts them: every rotation as a stretch of spans, the conditions as always
 * holding (`upper_bound`), and the busiest of the coming seven days named in `peak_day`.
 */
export function previewUsage(rotation: RotationDraft, ctx: UsageContext): RotationPreview {
  // like the backend, a draft that Save would refuse gets no figures
  const refused = refusalOf(rotation, haToday(ctx.timeZone, ctx.nowMs));
  if (refused) throw new ApiError(refused, "service_validation_error", {}, { key: refused });
  const { usage, rotations, places, sleep, frames } = ctx;
  const draft = wireRotation({ ...normalizeRotation(rotation), id: rotation.id ?? "preview" } as Rotation, ctx.nowMs, ctx.timeZone);
  const others = rotations.filter((r) => isRunning(r) && r.id !== rotation.id);
  const base = usage.projected ?? usage.used_today;
  const othersLoad = others.reduce((sum, r) => sum + callsPerDay(r, Math.max(1, targetFrameIds(r, places, rotations).length)), 0);
  const calls = draft.mode === "static" ? 0 : draft.source === "frame" ? 2 : 11;
  const ids = targetFrameIds(
    draft,
    places,
    rotations.filter((r) => r.id !== rotation.id),
  );
  const limit = usage.share - usage.reserve;
  const minutes = [...new Set([...PRESET_INTERVALS, draft.interval_minutes])].sort((x, y) => x - y);
  const per_interval =
    draft.mode === "static"
      ? []
      : minutes.map((m) => {
          const sample = { ...draft, interval_minutes: m, id: "preview" } as Rotation;
          const changes_per_day = Object.fromEntries(
            ids.map((id) => [id, WEEK.reduce<number>((sum, d) => sum + plannedChanges(sample, d, planSpansOn(sleep.plans, id, places, d)).length, 0) / 7] as const),
          );
          const requests_per_day = Math.ceil(Object.values(changes_per_day).reduce((a, b) => a + b, 0)) * calls;
          const projected = base + othersLoad + requests_per_day;
          const dwell_minutes = Object.fromEntries(ids.map((id) => [id, (frames.find((f) => f.info.device_id === id)?.status?.battery ?? 100) < 30 ? 30 : 15] as const));
          return { minutes: m, changes_per_day, requests_per_day, projected, fits: projected <= limit, dwell_minutes };
        });
  const mine = per_interval.find((c) => c.minutes === draft.interval_minutes)?.requests_per_day ?? 0;
  return {
    projected: base + othersLoad + mine,
    base_load: base,
    limit,
    share: usage.share,
    battery: ctx.battery,
    calls_per_change: calls,
    per_interval,
    ...(draft.mode === "static" ? {} : { upper_bound: (draft.conditions?.length ?? 0) > 0, peak_day: peakDay(draft, ctx.nowMs, ctx.timeZone) }),
  };
}

/** The day of the coming seven with the most planned changes (the earliest of equals), as an ISO date. */
function peakDay(draft: Rotation, nowMs: number, timeZone?: string): string {
  const today = dayOf(haToday(timeZone, nowMs));
  let best = today;
  let most = -1;
  for (let day = today; day < today + 7; day++) {
    const count = plannedChanges(draft, weekdayOf(day)).length;
    if (count > most) [best, most] = [day, count];
  }
  return isoOf(best);
}
