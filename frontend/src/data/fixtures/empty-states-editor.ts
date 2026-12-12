/**
 * Fixtures of the image studio's empty and error states. Every name here is invented.
 */
import type { MockData } from "../fixtures";

/** The first picture's file cannot be opened: it answers with something that is no image. */
export const editorBroken = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const [first, ...rest] = data.images;
  return { ...data, images: first ? [{ ...first, image_url: "/artframe_studio_static/not-an-image.jpg" }, ...rest] : rest };
};
