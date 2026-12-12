/**
 * Sleep scenarios of the schedules page that `sleep.ts` does not cover. Every figure is invented to show the wording,
 * none of it is a measurement.
 *
 * `sleepmehrere` three plans: a nightly one, a weekend whole day plan and a switched off one.
 */
import type { SleepPlan } from "../../api/contract";
import type { MockData } from "../fixtures";
import { sleepleer, sleepnacht } from "./sleep";

export const sleepmehrere = (nowMs: number, base: () => MockData): MockData => {
  const data = sleepnacht(nowMs, base);
  const sleep = data.bootstrap.sleep!;
  const weekend: SleepPlan = {
    id: "weekend",
    name: "Wochenende",
    origin_rotation_id: null,
    target_type: "home",
    target_id: null,
    windows: [{ days: [5, 6], start: "00:00", end: "00:00" }],
    enabled: true,
  };
  const off: SleepPlan = {
    id: "midday",
    name: "Mittagsruhe",
    origin_rotation_id: null,
    target_type: "frame",
    target_id: "AA0000000002",
    windows: [{ days: [0, 1, 2, 3, 4], start: "12:00", end: "14:00" }],
    enabled: false,
  };
  return { ...data, bootstrap: { ...data.bootstrap, sleep: { ...sleep, plans: [...sleep.plans, weekend, off] } } };
};

/** The frames of the default fixture with no schedule and no sleep plan: the day line has nothing to draw. */
export const sleepohne = (nowMs: number, base: () => MockData): MockData => {
  const data = sleepleer(nowMs, base);
  return { ...data, bootstrap: { ...data.bootstrap, rotations: [] } };
};
