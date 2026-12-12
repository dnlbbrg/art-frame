/**
 * QA states of the schedules page . Every name is invented.
 *
 * `qaSchedNonAdmin` the default schedules, no admin rights. `qaSchedShared` two active schedules reach "Büro links": its
 * own one and the one of the place "Büro". `qaSchedSleepNonAdmin` the plans of `sleepnie` (a warning with its fix) and
 * `qaSchedHoldNonAdmin` the open hold of `sleepautomation`, both read without admin rights.
 */
import type { MockData } from "../fixtures";
import { sleepautomation, sleepnie } from "./sleep";

export const qaSchedNonAdmin = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return { ...data, bootstrap: { ...data.bootstrap, is_admin: false } };
};

export const qaSchedShared = (_nowMs: number, base: () => MockData): MockData => {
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
      windows: [],
      order: "shuffle" as const,
      enabled: true,
      name: "Büro tagsüber",
    },
  ];
  return { ...data, bootstrap: { ...data.bootstrap, rotations } };
};

const reader = (data: MockData): MockData => ({ ...data, bootstrap: { ...data.bootstrap, is_admin: false } });

export const qaSchedSleepNonAdmin = (nowMs: number, base: () => MockData): MockData => reader(sleepnie(nowMs, base));

export const qaSchedHoldNonAdmin = (nowMs: number, base: () => MockData): MockData => reader(sleepautomation(nowMs, base));
