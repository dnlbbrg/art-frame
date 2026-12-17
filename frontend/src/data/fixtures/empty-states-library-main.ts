/**
 * Fixtures of the library's empty and error states. Every name here is invented.
 */
import type { Album, ImageEntry } from "../../api/contract";
import type { MockData } from "../fixtures";

const withAlbums = (data: MockData, albums: Album[], images: ImageEntry[]): MockData => ({
  ...data,
  images,
  albums,
  bootstrap: { ...data.bootstrap, albums },
});

/** The album "Urlaub 2026" holds landscape pictures only, so Hochformat in it matches nothing. */
export const filtersnone = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const chosen = data.images
    .filter((i) => !i.trashed_at)
    .slice(0, 3)
    .map((i) => i.id);
  const images = data.images.map((i) => (chosen.includes(i.id) ? { ...i, width: 4000, height: 3000, albums: ["album-urlaub"] } : i));
  const albums = data.albums.map((a) => (a.id === "album-urlaub" ? { ...a, cover_image_id: chosen[0] ?? null, image_ids: chosen } : a));
  return withAlbums(data, albums, images);
};

/** The library has pictures and three albums, none of them filled. */
export const albumsallempty = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const albums = data.albums.slice(0, 3).map((a) => ({ ...a, cover_image_id: null, image_ids: [] }));
  const images = data.images.map((i) => ({ ...i, albums: [] }));
  return withAlbums(data, albums, images);
};

/** An empty library on a disk with 120 MB left. */
export const disklow = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const { system } = data.bootstrap;
  const albums = data.albums.map((a) => ({ ...a, cover_image_id: null, image_ids: [] }));
  const emptied = withAlbums(data, albums, []);
  return {
    ...emptied,
    bootstrap: {
      ...emptied.bootstrap,
      ...(system?.storage && { system: { ...system, storage: { ...system.storage, free: 120_000_000 } } }),
    },
  };
};

/** An empty library to upload into: the lab sends eight files, three of which the server rejects. */
export const uploadrejected = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const albums = data.albums.map((a) => ({ ...a, cover_image_id: null, image_ids: [] }));
  return withAlbums(data, albums, []);
};

/** The library has pictures and no album yet: the rail says so. */
export const noalbums = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  return withAlbums(
    data,
    [],
    data.images.map((i) => ({ ...i, albums: [] })),
  );
};
