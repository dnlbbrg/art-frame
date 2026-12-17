/**
 * Runs `again` once the fonts that are loading right now have loaded, and says whether it will. Ask it right after a
 * measure that may have started a load (a layout starts the fetch of a font the page needs): the measure used the
 * fallback face. Never ask `document.fonts.ready` without that check: when no font is loading Blink styles and
 * lays out the whole document before the promise answers, so every component that asked made one more forced
 * layout of everything built so far (50 ms of a frame's page at 4x CPU).
 */
export function whenFontsLoad(again: () => void): boolean {
  const fonts = document.fonts;
  if (fonts?.status !== "loading") return false;
  void fonts.ready.then(again);
  return true;
}
