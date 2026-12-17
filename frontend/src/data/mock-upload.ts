import type { ImageEntry, UploadedEntry } from "../api/contract";
import { imageEntryFromFile } from "./mock-sleep";

/**
 * What the mock backend does with an uploaded file: the same name and size are the same bytes (no second copy), like the real library.
 * A picture of those bytes in the library answers `existing`, one in the trash comes back and answers `restored`; a file named
 * `near-…` is a new picture that looks like the first picture of the library (`near`).
 */
export function mockUpload(
  file: File,
  images: readonly ImageEntry[],
  albumId: string | null | undefined,
  createdAt: string,
  url: string,
): { image: ImageEntry; answer: UploadedEntry; fresh: boolean; filed: boolean } {
  const sha256 = `${file.name}:${file.size}`;
  const held = images.find((i) => i.sha256 === sha256);
  const known = held && !held.trashed_at ? held : undefined;
  const wasInAlbum = !!albumId && !!known?.albums.includes(albumId);
  const near = held ? undefined : images.find((i) => !i.trashed_at && file.name.startsWith("near-"));
  // a near duplicate shows the picture it looks like, so the compare sheet holds two versions of one picture
  const look = near ? { thumb_url: near.thumb_url, image_url: near.image_url, avg_color: near.avg_color } : { thumb_url: url, image_url: url };
  const base = held ?? { ...imageEntryFromFile(file, images.length, createdAt), sha256, ...look };
  const filed = !!albumId && !base.albums.includes(albumId);
  const joined = albumId && filed ? { ...base, albums: [...base.albums, albumId] } : base;
  const image = { ...joined, trashed_at: null };
  const flags: Partial<UploadedEntry> = known ? { existing: true, was_in_album: wasInAlbum } : held ? { restored: true } : near ? { near } : {};
  return { image, answer: { ...image, ...flags }, fresh: !held, filed };
}
