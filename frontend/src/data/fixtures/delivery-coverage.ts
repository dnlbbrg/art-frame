/**
 * Fixtures of the delivery coverage states: every way a job ends, with the reasons the backend
 * really records (delivery.py `_process_once`), live jobs past their range, an offline frame and
 * a used up budget. Every name here is invented.
 */
import type { DeliveryEntry, DeliveryPhase } from "../../api/contract";
import type { MockData } from "../fixtures";

const IDS = ["AA0000000001", "AA0000000002", "AA0000000003", "AA0000000004"];

/** One job on frame `dev` with picture `img`, started `age` seconds ago and last changed `changed` seconds ago. */
function job(data: MockData, nowMs: number, n: number, dev: number, img: number, phase: DeliveryPhase, age: number, extra: Partial<DeliveryEntry> = {}): DeliveryEntry {
  const image = data.images[img % data.images.length]!;
  return {
    id: `coverage-${n}`,
    device_id: IDS[dev]!,
    image_id: image.id,
    variant_key: `qa${n}`,
    priority: 10,
    phase,
    created_at: new Date(nowMs - age * 1000).toISOString(),
    updated_at: new Date(nowMs - Math.max(0, age - 40) * 1000).toISOString(),
    source: "panel",
    fit: "cover",
    temporary_seconds: null,
    error: null,
    timings: {},
    image_title: image.title,
    image_thumb_url: image.thumb_url,
    image_avg_color: image.avg_color,
    ...extra,
  };
}

/** Every final result with its real reason, all of the last half hour so the dock holds them too. */
function endings(data: MockData, nowMs: number): DeliveryEntry[] {
  // a refused upload records no upload time (delivery.py `_upload`), so these end in the upload column
  const refused = { prepare: 1.1 };
  return [
    job(data, nowMs, 1, 0, 0, "failed", 300, { error: "frame_full", timings: refused }),
    job(data, nowMs, 2, 1, 1, "failed", 420, { error: "budget: daily share of 5000 requests used (5000)", timings: { prepare: 1 } }),
    job(data, nowMs, 3, 2, 2, "failed", 540, { error: "auth: Credentials were rejected", timings: { prepare: 1 } }),
    job(data, nowMs, 4, 3, 3, "failed", 660, { error: "variant_too_large" }),
    job(data, nowMs, 5, 0, 4, "failed", 780, { error: "disk_full", timings: { prepare: 1, backup: 2 } }),
    job(data, nowMs, 6, 1, 5, "failed", 900, { error: "190: image is invalid", timings: refused }),
    job(data, nowMs, 7, 2, 6, "cancelled", 1020, { error: "asleep", source: "schedule" }),
    job(data, nowMs, 8, 3, 7, "cancelled", 1140, { error: "cancelled" }),
    job(data, nowMs, 9, 0, 8, "cancelled", 1260, { error: "superseded" }),
    job(data, nowMs, 10, 1, 9, "expired", 1380, { error: "expired" }),
    job(data, nowMs, 11, 2, 10, "unconfirmed", 1500, { timings: { prepare: 1, upload: 3, confirm: 180 } }),
    job(data, nowMs, 12, 3, 11, "replaced", 1620, { timings: { prepare: 1, upload: 3, confirm: 60 } }),
    job(data, nowMs, 13, 0, 12, "shown", 1740, { timings: { prepare: 1.2, upload: 3.4, confirm: 23 } }),
  ];
}

const withDeliveries = (data: MockData, deliveries: DeliveryEntry[]): MockData => ({ ...data, bootstrap: { ...data.bootstrap, deliveries } });

/** Every ending of a job with its real reason, in the activity log and in the dock. */
export const deliveryCoverageEndings = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withDeliveries(data, endings(data, nowMs));
};

/** The same log seen without admin rights. */
export const deliveryCoverageEndingsNonAdmin = (nowMs: number, base: () => MockData): MockData => {
  const data = deliveryCoverageEndings(nowMs, base);
  return { ...data, bootstrap: { ...data.bootstrap, is_admin: false } };
};

/**
 * Live jobs: one confirming past its range (stuck, no cancel: the upload went out), one making room
 * past its range (stuck, cancel), one uploading, one waiting for its offline frame.
 */
export const deliveryCoverageLive = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const frames = data.bootstrap.frames.map((f) => (f.info.device_id === IDS[3] && f.status ? { ...f, status: { ...f.status, online: false } } : f));
  const live = [
    job(data, nowMs, 21, 0, 0, "confirming", 140, { timings: { prepare: 1, upload: 3 }, updated_at: new Date(nowMs - 130_000).toISOString() }),
    job(data, nowMs, 22, 1, 1, "evicting", 240, { timings: { prepare: 1, backup: 4 }, updated_at: new Date(nowMs - 200_000).toISOString() }),
    job(data, nowMs, 23, 2, 2, "uploading", 6, { updated_at: new Date(nowMs - 2_000).toISOString() }),
    job(data, nowMs, 24, 3, 3, "queued", 90, { updated_at: new Date(nowMs - 90_000).toISOString() }),
  ];
  return { ...data, bootstrap: { ...data.bootstrap, frames, deliveries: [...live, ...endings(data, nowMs).slice(0, 2)] } };
};

/** Today's share is used up: every send surface says so, the log still lists the jobs. */
export const deliveryCoverageBudgetSpent = (nowMs: number, base: () => MockData): MockData => {
  const data = deliveryCoverageEndings(nowMs, base);
  const usage = data.bootstrap.usage;
  return { ...data, bootstrap: { ...data.bootstrap, usage: { ...usage, used_today: usage.share, projected: usage.share } } };
};

/** The lab freezes the page clock at this moment (lab/states/sync-wake.mjs), so the elapsed figures read exactly as drawn here. */
export const SYNC_FROZEN_AT = Date.parse("2026-12-13T17:00:00Z");

/**
 * A sleeping Gen 1 frame waited for `waitedS` seconds with its next wake `nextWakeS` seconds away, and an awake Gen 2
 * frame exactly 31 s into its pick-up (at SYNC_FROZEN_AT); the first frame also has the measured wake-jitter battery readings.
 */
function syncWake(base: () => MockData, waitedS: number, nextWakeS: number): MockData {
  const data = base();
  const at = (agoS: number): string => new Date(SYNC_FROZEN_AT - agoS * 1000).toISOString();
  const frames = data.bootstrap.frames.map((f) => {
    if (f.info.device_id === IDS[0]) return { ...f, confirm_stats: { median_s: 30, p90_s: 52, wake: { last_at: at(900 - nextWakeS), every_s: 900, cap_s: 7200 } } };
    if (f.info.device_id === IDS[2]) return { ...f, confirm_stats: { median_s: 30, p90_s: 52 } };
    return f;
  });
  const live = [
    job(data, SYNC_FROZEN_AT, 31, 0, 0, "confirming", 100, { timings: { prepare: 0.2, upload: 1 }, created_at: at(waitedS), updated_at: at(waitedS) }),
    job(data, SYNC_FROZEN_AT, 32, 2, 1, "confirming", 40, { timings: { prepare: 0.2, upload: 1 }, created_at: at(31), updated_at: at(31) }),
  ];
  return { ...data, bootstrap: { ...data.bootstrap, frames, deliveries: live } };
}

/** Sleeping Gen 1 at 1:31 min with its next wake in 15 minutes. */
export const deliveryCoverageSyncWake = (_nowMs: number, base: () => MockData): MockData => syncWake(() => deliveryCoverageEndings(_nowMs, base), 91, 900);

/** The same delivery at 8 min, past the backend's 300 s window, its next wake 7 minutes away. */
export const deliveryCoverageSyncWakeLate = (_nowMs: number, base: () => MockData): MockData => syncWake(() => deliveryCoverageEndings(_nowMs, base), 480, 420);

/** The wake fixture with a real charge in the Akkus section instead of the jitter series. */
export const deliveryCoverageSyncCharge = deliveryCoverageSyncWake;
