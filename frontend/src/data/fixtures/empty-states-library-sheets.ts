/**
 * Fixtures of the library sheets' empty and error states: the send sheet with every frame offline.
 * The trashed viewer opens an image the default fixture already keeps in the trash; the import states
 * need no household data, the lab hands the sheet its own media browser. Every name here is invented.
 */
import type { MockData } from "../fixtures";

/** Every frame stopped answering a while ago and keeps its last image. */
export const libAllOffline = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const frames = data.bootstrap.frames.map((f, i) => ({
    ...f,
    status: f.status && { ...f.status, online: false, observed_at: new Date(nowMs - (3 + i) * 3_600_000).toISOString() },
  }));
  return { ...data, bootstrap: { ...data.bootstrap, frames } };
};
