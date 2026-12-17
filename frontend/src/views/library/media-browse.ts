/**
 * Browsing Home Assistant media sources for the import dialog. The real implementation calls the
 * `media_source/browse_media` websocket command through `hass`; mock mode (no `callWS`) serves a
 * small generated tree so the dialog can be built and photographed without Home Assistant.
 */
import type { HassLike } from "../../api/contract";
import { makeArt } from "../../data/art";

export interface BrowseNode {
  title: string;
  media_content_id: string;
  media_class: string;
  can_expand: boolean;
  can_play: boolean;
  thumbnail?: string | null;
  children?: BrowseNode[];
}

export type Browse = (mediaContentId?: string) => Promise<BrowseNode>;

/**
 * Sources that cannot hand over image files. shortcut: a fixed list of known
 * source domains, upgrade when the backend reports per-source support.
 */
const NO_BYTES = ["camera", "tts", "radio_browser"];

export function deliversImages(node: BrowseNode): boolean {
  const m = /^media-source:\/\/([^/]+)/.exec(node.media_content_id);
  return !m || !NO_BYTES.includes(m[1]!);
}

export const isImage = (n: BrowseNode): boolean => n.media_class === "image" || /\.(jpe?g|png|webp|heic|heif)$/i.test(n.title);
export const isFolder = (n: BrowseNode): boolean => n.can_expand && !isImage(n);

export function createBrowse(getHass: () => HassLike | undefined): Browse {
  return async (id) => {
    const hass = getHass();
    if (!hass?.callWS) return mockBrowse(id);
    return hass.callWS<BrowseNode>({ type: "media_source/browse_media", ...(id ? { media_content_id: id } : {}) });
  };
}

/** Sign a relative HA URL so `<img>` can load it; absolute URLs and data URIs pass through. */
export async function signThumb(hass: HassLike | undefined, url: string | null | undefined): Promise<string> {
  if (!url) return "";
  if (!url.startsWith("/") || !hass?.callWS) return url;
  try {
    const res = await hass.callWS<{ path: string }>({ type: "auth/sign_path", path: url, expires: 300 });
    return res.path;
  } catch {
    return url;
  }
}

/* ---------------------------------------------------------------- mock tree */

const folder = (title: string, id: string, thumb = ""): BrowseNode => ({ title, media_content_id: id, media_class: "directory", can_expand: true, can_play: false, thumbnail: thumb || null });
const photo = (title: string, id: string, seed: number): BrowseNode => ({
  title,
  media_content_id: id,
  media_class: "image",
  can_expand: false,
  can_play: true,
  thumbnail: makeArt(seed, 240, 240).url,
});

const NAMES = [
  "Strand",
  "Markt",
  "Gipfel",
  "Hafen",
  "Garten",
  "Bahnhof",
  "Dachterrasse mit Blick über die Altstadt im Abendlicht",
  "Lichtung",
  "Brücke",
  "Kapelle",
  "Wiese",
  "Küste",
  "Allee",
  "Tal",
  "Altstadt",
  "Fähre",
  "Leuchtturm",
  "Weinberg",
];

async function mockBrowse(id?: string): Promise<BrowseNode> {
  await new Promise((r) => setTimeout(r, 120));
  if (!id || id === "media-source://") {
    return {
      title: "Medien",
      media_content_id: "media-source://",
      media_class: "directory",
      can_expand: true,
      can_play: false,
      children: [folder("Meine Medien", "media-source://media_source/local"), folder("Kamera Eingang", "media-source://camera/entrance"), folder("Fotos vom Handy", "media-source://immich/phone")],
    };
  }
  if (id.startsWith("media-source://media_source/local/") || id.startsWith("media-source://immich/")) {
    const n = 18;
    return {
      title: id.split("/").pop() ?? "",
      media_content_id: id,
      media_class: "directory",
      can_expand: true,
      can_play: false,
      children: Array.from({ length: n }, (_, i) => photo(`${NAMES[i % NAMES.length]}.jpg`, `${id}/${NAMES[i % NAMES.length]}-${i}.jpg`, i + 30)),
    };
  }
  return {
    title: "Meine Medien",
    media_content_id: id,
    media_class: "directory",
    can_expand: true,
    can_play: false,
    children: [
      folder("Urlaub 2026", "media-source://media_source/local/urlaub"),
      folder("Familie", "media-source://media_source/local/familie"),
      photo("Titelbild.jpg", "media-source://media_source/local/Titelbild.jpg", 51),
      photo("Skizze.png", "media-source://media_source/local/Skizze.png", 52),
    ],
  };
}
