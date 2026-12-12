/**
 * Frame detail states of the empty states. Every name and figure is invented to show the wording.
 *
 * `detailOffline` the frame "Sofa" stopped reporting. `detailNeverReported` "Flur" is connected but the cloud knows no
 * image on it and it has no job. `detailSlideshow` "Sofa" runs the SwitchBot app's slideshow. `detailEmptyHistory`
 * "Flur" shows an image and has never been sent one. `detailFirstJob` the same, with its first job running.
 * A lagging Gen 1 report is the default "Flur"; an unknown frame is any id the household does not have.
 */
import type { DeliveryEntry, FrameEntry } from "../../api/contract";
import type { MockData } from "../fixtures";

const FLUR = "AA0000000002";
const SOFA = "AA0000000003";

const withFrame = (data: MockData, id: string, patch: (f: FrameEntry) => FrameEntry): MockData => ({
  ...data,
  bootstrap: { ...data.bootstrap, frames: data.bootstrap.frames.map((f) => (f.info.device_id === id ? patch(f) : f)) },
});

const withDeliveries = (data: MockData, deliveries: DeliveryEntry[]): MockData => ({ ...data, bootstrap: { ...data.bootstrap, deliveries } });

/** The jobs of every other frame stay, the jobs of `id` are replaced by `own`. */
const jobsOf = (data: MockData, id: string, own: DeliveryEntry[]): MockData =>
  withDeliveries(data, [...data.bootstrap.deliveries.filter((d) => d.device_id !== id), ...own]);

export const detailOffline = (_nowMs: number, base: () => MockData): MockData =>
  withFrame(base(), SOFA, (f) => ({ ...f, status: f.status ? { ...f.status, online: false } : f.status }));

export const detailNeverReported = (_nowMs: number, base: () => MockData): MockData => {
  const data = withFrame(base(), FLUR, (f) => ({
    ...f,
    current_url: null,
    avg_color: null,
    current_title: null,
    current_image_id: null,
    status: f.status ? { ...f.status, battery: null, reported: null } : f.status,
  }));
  return jobsOf(data, FLUR, []);
};

export const detailSlideshow = (_nowMs: number, base: () => MockData): MockData =>
  withFrame(base(), SOFA, (f) => ({ ...f, status: f.status ? { ...f.status, display_mode: 1 } : f.status }));

export const detailEmptyHistory = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return jobsOf(data, FLUR, []);
};

export const detailFirstJob = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const running = data.bootstrap.deliveries.find((d) => d.device_id !== FLUR && d.phase === "uploading");
  return jobsOf(data, FLUR, running ? [{ ...running, id: "dlv-first", device_id: FLUR }] : []);
};
