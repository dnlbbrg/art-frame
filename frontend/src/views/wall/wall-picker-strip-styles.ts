/** The picture strip of af-wall-picker (wide and medium tray): its scroller, the edge fades and the hidden scrollbar, appended after its own styles. */
import { css } from "lit";

export const wallPickerStripStyles = css`
  .strip-wrap {
    position: relative;
    min-width: 0;
    height: 100%;
    display: flex;
    align-items: center;
  }
  .strip {
    display: flex;
    gap: var(--af-space-2);
    width: 100%;
    padding: var(--af-space-1) 0;
    overflow-x: auto;
    overflow-y: hidden;
    scroll-snap-type: x proximity;
    /* a tile reached by Tab comes to rest clear of the fade at either edge */
    scroll-padding-inline: var(--af-fade-edge);
    scrollbar-width: none;
    -webkit-mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);
    mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);
  }
  .strip.at-start {
    -webkit-mask-image: linear-gradient(to right, var(--af-mask) 0, var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);
    mask-image: linear-gradient(to right, var(--af-mask) 0, var(--af-mask) calc(100% - var(--af-fade-edge)), transparent 100%);
  }
  .strip.at-end {
    -webkit-mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) 100%);
    mask-image: linear-gradient(to right, transparent 0, var(--af-mask) var(--af-fade-edge), var(--af-mask) 100%);
  }
  .strip.at-start.at-end {
    -webkit-mask-image: none;
    mask-image: none;
  }
  .strip::-webkit-scrollbar {
    display: none;
  }
`;
