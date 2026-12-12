/**
 * Fixtures of the activity log's empty states. Every name here is invented.
 */
import type { DeliveryEntry } from "../../api/contract";
import type { MockData } from "../fixtures";

const withDeliveries = (data: MockData, deliveries: DeliveryEntry[]): MockData => ({ ...data, bootstrap: { ...data.bootstrap, deliveries } });

/** The household has frames but nothing was ever sent. */
export const activityNone = (_nowMs: number, base: () => MockData): MockData => withDeliveries(base(), []);

/** Every job arrived: only shown and replaced ones are left, so the period holds no failed, unconfirmed, cancelled or active job. */
export const activityAllArrived = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const arrived = data.bootstrap.deliveries.filter((d) => d.phase === "shown" || d.phase === "replaced");
  return withDeliveries(data, arrived);
};

/** One frame got no job at all, the others keep theirs. */
export const activityQuietFrame = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withDeliveries(
    data,
    data.bootstrap.deliveries.filter((d) => d.device_id !== "AA0000000002"),
  );
};

/** The same household seen by someone without admin rights: the frames show, no send action. */
export const activityNoneNonAdmin = (nowMs: number, base: () => MockData): MockData => {
  const data = activityNone(nowMs, base);
  return { ...data, bootstrap: { ...data.bootstrap, is_admin: false } };
};

/** A household that reports no frame and no job. */
export const activityNoFrames = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return { ...data, bootstrap: { ...data.bootstrap, deliveries: [], frames: [] } };
};
