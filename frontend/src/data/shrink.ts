/**
 * Scale and re-encode a picture in the browser before it is sent.
 * Pure logic plus injected browser calls, so the rules are testable without a canvas.
 */
import { ApiError } from "./transport";

/** Bytes per file, decimal, the same number as `MAX_UPLOAD_BYTES` in the backend `const.py`. */
export const MAX_UPLOAD_BYTES = 40_000_000;
/** Pixels per picture, the same number as `MAX_UPLOAD_PIXELS` in the backend `const.py`. */
export const MAX_UPLOAD_PIXELS = 80_000_000;
/**
 * Pixels of a scaled copy: below the WebKit canvas area limit of 16,777,216 (Lab L4 checks iOS).
 * @public read by lab/size-limits.mjs through a generated esbuild entry knip cannot follow.
 */
export const SHRINK_MAX_PIXELS = 16_000_000;
const QUALITIES = [0.92, 0.8] as const;
const HEIC_EXT = /\.(heic|heif)$/i;

type FileLike = { name: string; type: string; size: number };

function isHeic(file: Pick<FileLike, "name" | "type">): boolean {
  return file.type === "image/heic" || file.type === "image/heif" || HEIC_EXT.test(file.name);
}

/** True when the server would refuse the file as it is: over the byte limit, or HEIC. */
export function needsShrink(file: FileLike): boolean {
  return file.size > MAX_UPLOAD_BYTES || isHeic(file);
}

/** Largest size with the same aspect and at most `maxPixels`; never larger than the source. */
export function targetSize(width: number, height: number, maxPixels = SHRINK_MAX_PIXELS): [number, number] {
  if (width * height <= maxPixels) return [width, height];
  const scale = Math.sqrt(maxPixels / (width * height));
  return [Math.max(1, Math.floor(width * scale)), Math.max(1, Math.floor(height * scale))];
}

export interface Decoded {
  width: number;
  height: number;
  close?: () => void;
}

export interface ShrinkDeps<T extends Decoded = Decoded> {
  /** Decode with the EXIF orientation applied. */
  decode: (file: Blob) => Promise<T>;
  /** Draw at `size` and encode as JPEG. */
  encode: (image: T, size: [number, number], quality: number) => Promise<Blob>;
}

async function encodeOnCanvas(image: ImageBitmap, [w, h]: [number, number], quality: number): Promise<Blob> {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(w, h);
    canvas.getContext("2d")!.drawImage(image, 0, 0, w, h);
    return canvas.convertToBlob({ type: "image/jpeg", quality });
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(image, 0, 0, w, h);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", quality));
}

export const browserDeps: ShrinkDeps<ImageBitmap> = {
  decode: (file) => createImageBitmap(file, { imageOrientation: "from-image" }),
  encode: encodeOnCanvas,
};

/**
 * A JPEG copy of at most SHRINK_MAX_PIXELS and MAX_UPLOAD_BYTES; `size` is set only when the copy has fewer
 * pixels than the picture (a small HEIC is converted, not scaled down). Rejects with `ApiError` code
 * `heic` (this browser cannot read HEIC), `invalid_image` (cannot read the file) or `size`
 * (still too large at the lower quality).
 */
export async function shrink<T extends Decoded>(file: File, deps: ShrinkDeps<T>): Promise<{ file: File; size?: [number, number] }> {
  let image: T;
  try {
    image = await deps.decode(file);
  } catch {
    throw isHeic(file) ? new ApiError("This browser cannot convert HEIC", "heic") : new ApiError("Cannot read the picture", "invalid_image");
  }
  try {
    const size = targetSize(image.width, image.height);
    for (const quality of QUALITIES) {
      const blob = await deps.encode(image, size, quality);
      if (blob.size <= MAX_UPLOAD_BYTES) {
        const name = `${file.name.replace(/\.[^.]+$/, "") || "image"}.jpg`;
        const copy = new File([blob], name, { type: "image/jpeg" });
        return size[0] < image.width || size[1] < image.height ? { file: copy, size } : { file: copy };
      }
    }
    throw new ApiError("Still larger than 40 MB after scaling", "size");
  } finally {
    image.close?.();
  }
}
