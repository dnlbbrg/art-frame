import type { Outside, RotationCondition, TimeRule } from "../api/contract";

/** One weekly window as the migration turns it into a rule: the weekdays (0 Monday to 6 Sunday), from and to as "HH:MM", and the album it narrows to. */
export const window = (days: number[], start: string, end: string, albumId = ""): TimeRule => ({
  id: "w",
  repeat: "weekly",
  every: 1,
  weekdays: [...new Set(days)].sort((a, b) => a - b),
  month_day: null,
  month_week: null,
  month_weekday: null,
  // a Monday in the past, as the backend's migration: with every 1 it only clips before it
  start_date: "2026-01-05",
  end_date: null,
  start,
  end,
  end_day: end < start ? 1 : 0,
  skip: [],
  add: [],
  album_id: albumId,
});

/** The time fields of a rotation: the one place fixtures and tests say when a slideshow runs. No rules means always. */
export const times = (...windows: TimeRule[]): { rules: TimeRule[]; outside: Outside; conditions: RotationCondition[] } => ({
  rules: windows.map((w, i) => ({ ...w, id: `w${i + 1}` })),
  outside: "hold",
  conditions: [],
});
