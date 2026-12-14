/**
 * Lengths that TypeScript needs as numbers (grid maths, virtual windows), one object so no view carries a literal.
 * Every entry mirrors a token of tokens.css (`DUR` and `SHIFT` in motion.ts do the same for motion);
 * `test/sizes-mirror.test.ts` fails when an entry and its token differ. Change the token first, then the entry.
 */
export const SIZE = {
  /** `--af-tile-caption`: caption band under a wide grid tile. */
  tileCaption: 52,
  /** `--af-space-3`: gap between grid cells. */
  gap: 12,
  /** `--af-space-0`: gap between cells on a phone. */
  gapNarrow: 2,
  /** `--af-toolbar-h`: height of the selection bar. */
  selbarH: 56,
  /** `--af-space-2`: gap between tiles of a strip. */
  stripGap: 8,
  /** `--af-thumb-lg`: large thumbnail edge; a strip tile is three quarters of it tall. */
  thumbLg: 96,
  /** `--af-row-target`: target row height of the justified rows, wide. */
  rowTarget: 216,
  /** `--af-row-target-medium`: the same at 600 to 999 px. */
  rowTargetMedium: 184,
  /** `--af-row-target-narrow`: share of the grid width on a phone. */
  rowTargetNarrow: 0.42,
  /** `--af-row-target-pinch`: the same after a pinch to five columns. */
  rowTargetPinch: 0.26,
  /** `--af-frame-mini`: edge of the mini frame slot of a wall card. */
  frameMini: 128,
  /** `--af-tile-min`: grid column minimum, also the frame slot of the library's empty states. */
  tileMin: 160,
  /** `--af-drag-ghost`: long side of a picture lifted by a drag. */
  dragGhost: 160,
  /** `--af-drag-ghost-narrow`: the same on a phone. */
  dragGhostNarrow: 128,
  /** `--af-drag-finger`: gap between a finger and the picture it drags. */
  dragFinger: 24,
  /** `--af-drag-hover-out`: a picture held over a frame stands this far out of its picture area on every side. */
  dragHoverOut: 8,
  /** `--af-drag-seat-out`: the ring a landed picture sends out spreads this far beyond the picture area. */
  dragSeatOut: 16,
} as const;
