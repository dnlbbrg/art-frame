/**
 * Coverage states of the schedules page . Every name is invented.
 *
 * `schedulesCoverageNonAdmin` the default schedules, no admin rights. `schedulesCoverageShared` two active schedules reach "Büro links": its
 * own one and the one of the place "Büro". `schedulesCoverageSleepNonAdmin` the plans of `sleepnie` (a warning with its fix) and
 * `schedulesCoverageHoldNonAdmin` the open hold of `sleepautomation`, both read without admin rights.
 */
import type { MockData } from "../fixtures";
import { times } from "../fixture-times";
import { sleepautomation, sleepnie } from "./sleep";

export const schedulesCoverageNonAdmin = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return { ...data, bootstrap: { ...data.bootstrap, is_admin: false } };
};

export const schedulesCoverageShared = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const rotations = [
    ...data.bootstrap.rotations.map((r) => (r.id === "rot-2" ? { ...r, enabled: true } : r)),
    {
      id: "rot-buero",
      target_type: "place" as const,
      target_id: "place-buero",
      album_id: "album-natur",
      album_ids: ["album-natur"],
      source: "albums" as const,
      mode: "rotate" as const,
      replaces_place: false,
      interval_minutes: 60,
      ...times(),
      order: "shuffle" as const,
      enabled: true,
      name: "Büro tagsüber",
    },
  ];
  return { ...data, bootstrap: { ...data.bootstrap, rotations } };
};

const reader = (data: MockData): MockData => ({ ...data, bootstrap: { ...data.bootstrap, is_admin: false } });

export const schedulesCoverageSleepNonAdmin = (nowMs: number, base: () => MockData): MockData => reader(sleepnie(nowMs, base));

export const schedulesCoverageHoldNonAdmin = (nowMs: number, base: () => MockData): MockData => reader(sleepautomation(nowMs, base));
