/**
 * Fixtures of the frame transition (the e-paper repainting in passes): one frame per phase, and one wall with a
 * single frame in flight. Every name here is invented.
 */
import type { DeliveryEntry, DeliveryPhase } from "../../api/contract";
import type { MockData } from "../fixtures";

const IDS = ["AA0000000001", "AA0000000002", "AA0000000003", "AA0000000004"];

function job(data: MockData, nowMs: number, n: number, phase: DeliveryPhase, image: number, extra: Partial<DeliveryEntry> = {}): DeliveryEntry {
  const img = data.images[image % data.images.length]!;
  return {
    id: `fl-${n}`,
    device_id: IDS[n]!,
    image_id: img.id,
    variant_key: `fl${n}`,
    priority: 10,
    phase,
    created_at: new Date(nowMs - 20_000).toISOString(),
    updated_at: new Date(nowMs - 4_000).toISOString(),
    source: "panel",
    fit: "cover",
    temporary_seconds: null,
    error: null,
    timings: {},
    image_title: img.title,
    image_thumb_url: img.thumb_url,
    image_avg_color: img.avg_color,
    ...extra,
  };
}

const withDeliveries = (data: MockData, deliveries: DeliveryEntry[]): MockData => ({ ...data, bootstrap: { ...data.bootstrap, deliveries } });

/** Four frames, four phases: queued, preparing, uploading (half way), confirming. */
export const inflightPhases = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withDeliveries(data, [
    job(data, nowMs, 0, "queued", 3),
    job(data, nowMs, 1, "preparing", 4),
    job(data, nowMs, 2, "uploading", 5, { timings: { progress: 0.5 } }),
    job(data, nowMs, 3, "confirming", 6),
  ]);
};

/** The wall with one frame in flight: the second frame hangs on the first wall, the one the panel opens. */
export const inflightWall = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withDeliveries(data, [job(data, nowMs, 1, "uploading", 5, { timings: { progress: 0.4 } })]);
};
