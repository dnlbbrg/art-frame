/**
 * One library entry per picture: a picture sent from the library and reported back by a frame stays its own library
 * tile, linked to the frame by its origins (the backend matches it by its perceptual hash, frame_dedupe.py). Only a
 * picture a frame alone has is a frame copy (source "frame_import"), and only those make the "Von Rahmen" scope.
 */
import type { ImageEntry } from "../api/contract";

/** True for a picture only a frame has, the "Von Rahmen" scope; with `frame`, one found on that frame. */
export function frameOnly(image: ImageEntry, frame?: string | null): boolean {
  return image.source === "frame_import" && (!frame || (image.origins ?? []).some((o) => o.device_id === frame));
}
