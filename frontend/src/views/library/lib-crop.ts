import { css, html, type TemplateResult } from "lit";
import type { ImageEntry } from "../../api/contract";
import { containFit, coverCrop, cropStyle } from "./logic";

type Source = Pick<ImageEntry, "thumb_url" | "image_url" | "width" | "height" | "focal" | "avg_color">;

/** Styles for `cropBox`; add to the `static styles` of any element that renders one. */
export const cropStyles = css`
  .crop {
    position: relative;
    display: block;
    overflow: hidden;
    background: var(--af-surface-sunken);
    border-radius: var(--af-radius-xs);
  }
  .crop img {
    position: absolute;
    max-width: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-user-drag: none;
  }
  .crop img.fit {
    inset: 0;
    margin: auto;
  }
`;

/**
 * What a frame of this aspect (width / height) shows of the image: the cover crop around the focal
 * point, or the whole image when fitted. The box fills its parent's width; set `width` on it.
 */
export function cropBox(image: Source, aspect: number, options: { src?: string; focal?: readonly [number, number]; zoom?: number; fit?: "cover" | "contain"; label?: string } = {}): TemplateResult {
  const src = options.src ?? image.thumb_url;
  const style =
    options.fit === "contain"
      ? (() => {
          const f = containFit(image.width, image.height, aspect);
          return `width:${(f.w * 100).toFixed(3)}%;height:${(f.h * 100).toFixed(3)}%`;
        })()
      : cropStyle(coverCrop(image.width, image.height, aspect, options.focal ?? image.focal, options.zoom ?? 1));
  return html`<span class="crop" style="aspect-ratio:${aspect};background:${image.avg_color}" role=${options.label ? "img" : "presentation"} aria-label=${options.label ?? ""}>
    <img class=${options.fit === "contain" ? "fit" : ""} src=${src} alt="" decoding="async" draggable="false" style=${style} />
  </span>`;
}
