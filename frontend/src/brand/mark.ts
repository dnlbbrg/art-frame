/**
 * The brand mark as one filled path in a 24 unit box: the frame, the mat line and the picture
 * (mountain, river and sun) from the brand icon, without the registration cross and colour strip.
 * Filled with currentColor; holes come from reversed winding because ha-svg-icon uses the nonzero rule.
 */
export const BRAND_MARK_PATH =
  "M2 2H22V22H2ZM4 4V20H20V4Z" +
  "M6 6H18V18H6ZM7 7V17H17V7Z" +
  "M13.25 9.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0Z" +
  "M7 14L10.5 10L12.25 11.75L13.25 11L17 14.25V17H7Z" +
  "M7 15V16Q11.5 15.25 14.25 17H16Q12 14 7 15Z";

/** Icon set prefix and name Home Assistant knows the mark by: `artframe:mark`. */
export const ICON_PREFIX = "artframe";
export const MARK_ICON = "mark";

/**
 * The six ink strip of the coloured brand mark (the toolbar's af-brand-mark), left to right: black, white, red,
 * yellow, blue, green, sampled from brand/icon.png. Content, not interface colour: the strip pictures the E-Ink
 * panel's inks, so it is device data here and never a token (the interface has no blue).
 */
export const BRAND_STRIP = ["#111111", "#ffffff", "#e63838", "#fdd205", "#0b77ff", "#1ba920"] as const;
