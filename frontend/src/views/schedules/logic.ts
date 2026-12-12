/**
 * Pure schedule logic: time windows, planned changes, next runs, the budget estimate.
 * Days follow the contract (0 = Monday). Times are minutes since midnight, local.
 */
import type { Place, Rotation, RotationDraft, RotationWindow } from "../../api/contract";
import { formatNumber, UNIT_GAP } from "../../i18n";
import { REAUTH_HREF } from "../../nav";

export const DAY_MIN = 1440;
export const WEEK = [0, 1, 2, 3, 4, 5, 6] as const;
/** One change costs the upload command plus a few confirmation polls (shortcut: fixed estimate, the backend's preview is the exact number). */
export const CALLS_PER_CHANGE = 4;
export const MIN_INTERVAL = 15;

export interface Span {
  start: number;
  end: number;
}

/** "07:30" to 450. NaN when the text is not a clock time. "24:00" counts as the end of the day. */
export function parseClock(text: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return Number.NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59 || h > 24 || (h === 24 && min > 0)) return Number.NaN;
  return h * 60 + min;
}

export function clockText(minutes: number): string {
  const m = Math.max(0, Math.min(DAY_MIN, Math.round(minutes)));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Monday based weekday of a date. */
export function weekdayOf(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function minutesOf(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** A rotation the scheduler acts on: switched on and not static (a static setting is stored, never run). */
export function isRunning(r: Pick<Rotation, "enabled"> & Partial<Pick<Rotation, "mode">>): boolean {
  return r.enabled && r.mode !== "static";
}

/** Spans of one weekday in which a window is active, including the part carried over from the evening before. */
function windowSpansOn(w: RotationWindow, day: number): Span[] {
  const start = parseClock(w.start);
  const end = parseClock(w.end);
  if (Number.isNaN(start) || Number.isNaN(end)) return [];
  const spans: Span[] = [];
  if (w.days.includes(day)) spans.push(...(start < end ? [{ start, end }] : start > end ? [{ start, end: DAY_MIN }] : []));
  if (start > end && w.days.includes((day + 6) % 7)) spans.push({ start: 0, end });
  return spans;
}

/** Spans in which a rotation may change images on a weekday, before sleep. No windows means the whole day. */
export function activeSpans(r: Rotation, day: number): { span: Span; albumId: string }[] {
  if (r.windows.length === 0) return [{ span: { start: 0, end: DAY_MIN }, albumId: r.album_id }];
  return r.windows.flatMap((w) => windowSpansOn(w, day).map((span) => ({ span, albumId: w.album_id || r.album_id })));
}

export function subtractSpans(spans: Span[], cut: Span[]): Span[] {
  let out = spans;
  for (const c of cut) {
    out = out.flatMap((s) => {
      if (c.end <= s.start || c.start >= s.end) return [s];
      const parts: Span[] = [];
      if (c.start > s.start) parts.push({ start: s.start, end: c.start });
      if (c.end < s.end) parts.push({ start: c.end, end: s.end });
      return parts;
    });
  }
  return out;
}

export interface PlannedChange {
  at: number;
  albumId: string;
}

/** Planned image changes on a weekday: every interval from the start of each active stretch (after the `sleep` spans end). */
export function plannedChanges(r: Rotation, day: number, sleep: Span[] = []): PlannedChange[] {
  const interval = Math.max(1, r.interval_minutes);
  const out: PlannedChange[] = [];
  for (const { span, albumId } of activeSpans(r, day)) {
    for (const part of subtractSpans([span], sleep)) {
      for (let at = part.start; at < part.end; at += interval) out.push({ at, albumId });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** The next planned change after `from`, looking up to a week ahead; `sleepOn` gives the spans a weekday sleeps. */
export function nextRun(r: Rotation, from: Date, sleepOn?: (day: number) => Span[]): { at: Date; albumId: string } | null {
  if (!isRunning(r)) return null;
  for (let offset = 0; offset <= 7; offset++) {
    const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset);
    const floor = offset === 0 ? minutesOf(from) : -1;
    const hit = plannedChanges(r, weekdayOf(day), sleepOn?.(weekdayOf(day))).find((c) => c.at > floor);
    if (hit) return { at: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, hit.at), albumId: hit.albumId };
  }
  return null;
}

/** Indices of windows that overlap an earlier window on a shared weekday. */
export function overlappingWindows(windows: RotationWindow[]): Set<number> {
  const bad = new Set<number>();
  windows.forEach((w, i) => {
    for (let j = 0; j < i; j++) {
      const clash = WEEK.some((d) => {
        const a = windowSpansOn(w, d);
        const b = windowSpansOn(windows[j]!, d);
        return a.some((x) => b.some((y) => x.start < y.end && y.start < x.end));
      });
      if (clash) bad.add(i);
    }
  });
  return bad;
}

/** Shortest interval that keeps the request budget for this many frames (design rule R21). */
export function minIntervalMinutes(frameCount: number): number {
  return Math.max(MIN_INTERVAL, Math.ceil((Math.max(1, frameCount) * 7.5) / 5) * 5);
}

/** Average planned changes per day over the week for one frame. */
export function changesPerDay(r: Rotation): number {
  return WEEK.reduce<number>((sum, d) => sum + plannedChanges(r, d).length, 0) / 7;
}

/** Estimated requests per day of one rotation for `frameCount` frames. */
export function callsPerDay(r: Rotation, frameCount: number): number {
  return Math.round(changesPerDay(r) * Math.max(1, frameCount) * CALLS_PER_CHANGE);
}

export type BudgetLevel = "ok" | "tight" | "over";

/** `over` above the share, `tight` from 85 % of it. */
export function budgetLevel(total: number, share: number): BudgetLevel {
  if (share <= 0) return "ok";
  return total > share ? "over" : total >= share * 0.85 ? "tight" : "ok";
}

/** Frames that have an own setting: a frame rotation that replaces its walls', enabled or not. */
export function ownFrameIds(rotations: Pick<Rotation, "target_type" | "target_id" | "replaces_place">[]): Set<string> {
  return new Set(rotations.filter((r) => r.target_type === "frame" && r.replaces_place).map((r) => r.target_id));
}

/**
 * Frames a target reaches: the frame itself, or every frame placed in the place. With `rotations` a place leaves out
 * the frames that have an own setting, like the backend's `_targets`.
 */
export function targetFrameIds(r: Pick<Rotation, "target_type" | "target_id">, places: Place[], rotations: Pick<Rotation, "target_type" | "target_id" | "replaces_place">[] = []): string[] {
  if (r.target_type === "frame") return [r.target_id];
  const place = places.find((p) => p.id === r.target_id);
  if (!place) return [];
  const own = ownFrameIds(rotations);
  return [...new Set(place.placements.map((p) => p.device_id))].filter((id) => !own.has(id));
}

/**
 * Other active schedules that drive a frame of the draft in the same hours: both then change that frame, each at its
 * own interval (the backend runs every rotation of a frame on its own). Sleep is left out: it silences both alike.
 */
export function sharedWith(draft: RotationDraft, rotations: Rotation[], places: Place[], editingId: string | null): { rotation: Rotation; deviceIds: string[] }[] {
  if (!isRunning(draft)) return [];
  const others = rotations.filter((r) => r.id !== editingId);
  const mine = new Set(targetFrameIds(draft, places, others));
  const meets = (r: Rotation, d: number): boolean =>
    activeSpans(draft as Rotation, d).some((a) => activeSpans(r, d).some((b) => a.span.start < b.span.end && b.span.start < a.span.end));
  return rotations
    .filter((r) => isRunning(r) && r.id !== editingId)
    .flatMap((rotation) => {
      const deviceIds = targetFrameIds(rotation, places, others).filter((id) => mine.has(id));
      return deviceIds.length > 0 && WEEK.some((d) => meets(rotation, d)) ? [{ rotation, deviceIds }] : [];
    });
}

export interface Block {
  rotationId: string;
  albumId: string;
  start: number;
  end: number;
}

export interface DayRow {
  blocks: Block[];
  quiet: Span[];
  ticks: { at: number; rotationId: string }[];
}

/** What one frame's track shows on one weekday: blocks of active spans, the `sleep` spans of its plans, change ticks. */
export function dayRow(rotations: Rotation[], places: Place[], deviceId: string, day: number, sleep: Span[] = []): DayRow {
  const row: DayRow = { blocks: [], quiet: [...sleep], ticks: [] };
  for (const r of rotations) {
    if (!isRunning(r) || !targetFrameIds(r, places, rotations).includes(deviceId)) continue;
    for (const { span, albumId } of activeSpans(r, day)) {
      for (const s of subtractSpans([span], sleep)) row.blocks.push({ rotationId: r.id, albumId, start: s.start, end: s.end });
    }
    for (const c of plannedChanges(r, day, sleep)) row.ticks.push({ at: c.at, rotationId: r.id });
  }
  row.blocks.sort((a, b) => a.start - b.start);
  return row;
}

export interface AgendaItem {
  at: Date;
  rotation: Rotation;
  albumId: string;
}

/** Next change of every enabled rotation, soonest first. */
export function agenda(rotations: Rotation[], from: Date): AgendaItem[] {
  return rotations
    .flatMap((rotation) => {
      const next = nextRun(rotation, from);
      return next ? [{ at: next.at, rotation, albumId: next.albumId }] : [];
    })
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** The next `count` changes across every enabled rotation, soonest first (a rotation may come up more than once). */
export function upcoming(rotations: Rotation[], from: Date, count: number): AgendaItem[] {
  const out: AgendaItem[] = [];
  for (const rotation of rotations) {
    let at = from;
    for (let i = 0; i < count; i++) {
      const next = nextRun(rotation, at);
      if (!next) break;
      out.push({ at: next.at, rotation, albumId: next.albumId });
      at = next.at;
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, count);
}

/** Whole days between two dates by calendar (0 today, 1 tomorrow). */
export function dayDistance(date: Date, from: Date): number {
  const a = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const b = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  return Math.round((a - b) / 86_400_000);
}

/** A fresh rotation for the editor. */
export function blankRotation(albumId: string, target?: { type: Rotation["target_type"]; id: string }): Omit<Rotation, "id"> {
  return {
    target_type: target?.type ?? "frame",
    target_id: target?.id ?? "",
    album_id: albumId,
    album_ids: albumId ? [albumId] : [],
    source: "albums",
    mode: "rotate",
    replaces_place: false,
    interval_minutes: 180,
    windows: [],
    order: "shuffle",
    quiet_hours: null,
    enabled: true,
  };
}

/** Why a rotation cannot be saved yet, or null. */
export function validationProblem(r: RotationDraft, floor: number): "target" | "album" | "interval" | "window" | "overlap" | null {
  if (!r.target_id) return "target";
  const needsAlbum = r.mode !== "static" && (r.source ?? "albums") === "albums";
  if (needsAlbum && !r.album_id && !(r.album_ids?.length ?? 0)) return "album";
  if (!(r.interval_minutes >= floor)) return "interval";
  if (r.windows.some((w) => w.days.length === 0 || Number.isNaN(parseClock(w.start)) || Number.isNaN(parseClock(w.end)) || w.start === w.end)) return "window";
  if (overlappingWindows(r.windows).size > 0) return "overlap";
  return null;
}

/** Poll interval in minutes for the current budget tier (design: 5 after activity, 15 calm, 30 tight). */
export function pollTier(fraction: number): "calm" | "tight" {
  return fraction >= 0.7 ? "tight" : "calm";
}

export type { PlannedLoad, Projection, EditorBudgetInput, EditorBudget } from "./forecast";
export { runOutTime, minutesToMidnight, projection, roundForecast, editorBudget, fittingIntervalFor } from "./forecast";

/** How a suggested interval reads: a whole day as one change a day, whole hours in hours, else minutes. */
export function intervalWording(min: number): { unit: "day" | "hours" | "minutes"; value: number } {
  if (min >= DAY_MIN) return { unit: "day", value: 1 };
  if (min >= 60 && min % 60 === 0) return { unit: "hours", value: min / 60 };
  return { unit: "minutes", value: min };
}

/** Size as `2,1 GB` (decimal units, no-break space). */
export function formatBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = Math.max(0, bytes);
  let i = 0;
  while (value >= 1000 && i < units.length - 1) {
    value /= 1000;
    i += 1;
  }
  const digits = i === 0 || value >= 100 ? 0 : 1;
  return `${formatNumber(value, { maximumFractionDigits: digits, minimumFractionDigits: digits })}${UNIT_GAP}${units[i]}`;
}

/** The integration's options page in Home Assistant, where the request share is raised. */
export const OPTIONS_URL = REAUTH_HREF;
