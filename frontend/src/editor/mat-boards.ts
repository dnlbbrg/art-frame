import type { MatColor } from "./recipe";

/**
 * Mat board colours exactly as the server renders them into the picture (imaging_recipe.MAT_RGB):
 * picture content, not theme styling, so they live here as data and not as tokens (tokens.css stays free of hue names and of blue).
 * Weiß is the panel's white ink, a true neutral like
 * --af-mat; the coloured boards keep their printed board tones, which the panel dithers.
 */
export const MAT_RGB: Readonly<Record<MatColor, readonly [number, number, number]>> = {
  white: [255, 255, 255],
  black: [27, 28, 30],
  red: [143, 42, 42],
  yellow: [226, 199, 102],
  blue: [47, 74, 120],
  green: [60, 94, 72],
};

/** CSS colour of a mat board swatch and of the preview mat. */
export const matCss = (c: MatColor): string => `rgb(${MAT_RGB[c].join(" ")})`;
