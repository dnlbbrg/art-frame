/**
 * A library of 80 pictures for the paging: the 60 newest are frame copies, the 20 older ones are uploaded panoramas, so
 * the first page holds no upload, and the 71st picture lies beyond it.
 */
import type { ImageEntry } from "../../api/contract";
import { makeArt } from "../art";
import type { MockData } from "../fixtures";

const PAGE = 60;
const TOTAL = 80;
const HOURS_36 = 36 * 3_600_000;

export const libraryBeyondFirstPage = (nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const images = Array.from({ length: TOTAL }, (_, i): ImageEntry => {
    const from = data.images[i % data.images.length]!;
    const copy = i < PAGE;
    const art = copy ? makeArt(i, 300, 400) : makeArt(i, 600, 200);
    return {
      ...from,
      id: `img-${String(i + 1).padStart(4, "0")}`,
      sha256: i.toString(16).padStart(8, "0").repeat(8),
      title: `${from.title ?? "Bild"} ${i + 1}`,
      albums: [],
      origins: [],
      source: copy ? "frame_import" : "upload",
      protected: copy,
      width: copy ? 3000 : 6000,
      height: copy ? 4000 : 2000,
      created_at: new Date(nowMs - (i + 1) * HOURS_36).toISOString(),
      trashed_at: null,
      thumb_url: art.url,
      image_url: art.full,
      avg_color: art.avg,
    };
  });
  return { ...data, images };
};
