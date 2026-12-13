import { css } from "lit";

/** What sits inside the moulding: the mat board, the picture window, the digital border, the empty panel, the delivery progress and the arrival band. */
export const frameMatStyles = css`
  /* Gen 1: the white mat board fills the frame, a soft shadow under the frame lip */
  .board {
    position: absolute;
    inset: var(--_f);
    display: block;
    background: var(--af-frame-mat);
    box-shadow: inset 0 var(--af-line-w) var(--af-line-w) var(--af-frame-mat-cut);
  }
  .screen {
    position: absolute;
    left: var(--_wl);
    top: var(--_wt);
    width: var(--_ww);
    height: var(--_wh);
    overflow: hidden;
    background: var(--af-mat);
  }
  /* the cut edge of the mat opening; a swapped frame outlines its window instead, so it comes after */
  .frame.has-board .screen {
    box-shadow: 0 0 0 var(--af-line-w) var(--af-frame-mat-cut);
  }
  /* the outline itself: 2 px right around the picture, so it reads as the edge of a frame on a photo too */
  .frame.other .screen {
    box-shadow: 0 0 0 var(--af-rule-w) var(--af-frame-other-line);
  }
  /* Gen 2: the picture is set in. No outline: the wood throws a soft shadow on the top and left of the picture
         edge and a faint closing line at the bottom and right, the rabbet is the last sliver of the bar */
  .frame.stepped .screen::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    box-shadow:
      inset calc(var(--_mm) * 1) calc(var(--_mm) * 1.4) calc(var(--_mm) * 2) var(--af-frame-recess),
      inset calc(var(--_mm) * -0.2) calc(var(--_mm) * -0.2) calc(var(--_mm) * 0.5) var(--af-frame-recess-soft);
  }
  /* small sizes (the frames list, small frames on the wall): no grain image, no cove. A slim wooden moulding of
         three things: a light lip, a darker brown inner bevel and a thin light inner edge, so it never reads as a
         bevelled plastic mount, and it stays no heavier than a Gen 1 */
  @container (width < 160px) {
    .frame.stepped .bar::before {
      display: none;
    }
    .frame.stepped .bar {
      --_p: calc(var(--af-line-w) * 2);
      --_grain: repeating-linear-gradient(var(--_across), transparent var(--_p), var(--af-frame-walnut-small-grain) var(--_p) calc(var(--_p) * 1.5));
      --_profile: linear-gradient(
        var(--_across),
        var(--af-frame-walnut-small-lip) 0 18%,
        var(--af-frame-walnut-small-bevel) 30%,
        var(--af-frame-walnut-small-bevel-end) calc(100% - var(--af-line-w)),
        var(--_inner) calc(100% - var(--af-line-w))
      );
      background: var(--_grain), var(--_profile);
    }
  }
  /* the digital border ("Weißer Rand") is part of the picture the panel shows: flat panel white with no
         cut edge, so it never reads as the physical mat a Gen 1 holds or a mat a Gen 2 does not have */
  .mat {
    position: absolute;
    inset: 0;
    background: var(--mat-color, var(--af-mat));
  }
  .layer {
    position: absolute;
    inset: 0;
  }
  .mat.has-mat .layer {
    inset: var(--_mat, 0%);
  }
  af-image {
    width: 100%;
    height: 100%;
  }
  :host([state="offline"]) .layer {
    filter: grayscale(0.6) contrast(0.92);
  }
  /* offline: a round mark in the middle of the picture, sized by the screen so it reads on a small
         wall frame and stays quiet on a large one; the picture underneath keeps its grey filter */
  .chip {
    position: absolute;
    left: 50%;
    top: 50%;
    display: grid;
    place-items: center;
    container-type: inline-size;
    width: clamp(var(--af-space-6), 28%, var(--af-space-16));
    aspect-ratio: 1;
    translate: -50% -50%;
    background: var(--af-on-image-scrim);
    border-radius: var(--af-radius-round);
    box-shadow:
      0 0 0 var(--af-line-w) var(--af-on-image-line),
      var(--af-shadow-float);
    color: var(--af-on-image);
    pointer-events: none;
  }
  .chip af-icon {
    --af-icon-px: 48cqi;
  }
  /* a frame without a picture: the panel in white light, in dark the ground of the room with one edge line; no mark */
  .empty {
    position: absolute;
    inset: 0;
    background: var(--af-panel-empty);
    box-shadow: inset 0 0 0 var(--af-line-w) var(--af-panel-edge);
  }
  .skeleton {
    position: absolute;
    inset: 0;
    background: var(--af-surface-sunken);
  }
  /* delivery progress ("delivery in flight"): a bar under the outer frame, never on the
         picture, the mat or the face. It hangs below the host without taking layout room, inside the 8 px gap
         the wall keeps between a frame and its label. The fill is the phase colour on a faint track of the same
         colour: never a white track, which would read as a white rim at the foot of the frame */
  .hairline {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(100% + var(--af-space-1));
    height: var(--af-sweep-w);
    overflow: hidden;
    background: color-mix(in srgb, var(--hairline) var(--af-sweep-track-share), transparent);
  }
  .hairline::before {
    content: "";
    position: absolute;
    inset: 0;
    background: var(--hairline);
    transform-origin: left center;
    transform: scaleX(var(--hairline-fill, 1));
    transition: transform var(--af-dur-base) var(--af-ease-linear);
  }
  /* a delivery in flight (the e-paper repaints in passes): the incoming picture is laid over the current one by
         a band that moves top to bottom with the real progress. Reveal and counter-shift are both transforms, so
         the picture holds still while its window opens. Never takes a click or a drag, never takes layout room */
  .arrival {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    --_p: 0;
  }
  .reveal,
  .edge {
    position: absolute;
    inset: 0;
    transform: translateY(calc((var(--_p) - 1) * 100%));
    transition: transform var(--af-dur-band) var(--af-ease-linear);
  }
  .reveal {
    overflow: hidden;
  }
  .pic {
    position: absolute;
    inset: 0;
    transform: translateY(calc((1 - var(--_p)) * 100%));
    transition: transform var(--af-dur-band) var(--af-ease-linear);
  }
  .arrival.leaving .reveal,
  .arrival.leaving .edge,
  .arrival.leaving .pic {
    transition-duration: var(--af-dur-slow);
    transition-timing-function: var(--af-ease-out);
  }
  /* the soft edge: a shade cast on the old picture below the band, with a faint sheen that runs along it while we wait */
  .edge::before {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    top: 100%;
    height: var(--af-space-5);
    background: linear-gradient(to bottom, var(--af-arrival-shade), transparent);
  }
  .edge::after {
    content: "";
    position: absolute;
    left: 0;
    width: 40%;
    top: 100%;
    height: var(--af-rule-w);
    background: linear-gradient(to right, transparent, var(--af-on-image-line), transparent);
    animation: sheen var(--af-dur-band) var(--af-ease-linear) infinite;
  }
  @keyframes sheen {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(250%);
    }
  }
  /* reduced motion: no moving band. The incoming picture rests over the current one at reduced opacity */
  .arrival.still .reveal {
    transform: none;
    transition: none;
    opacity: var(--af-dim-stale);
  }
  .arrival.still .pic {
    transform: none;
    transition: none;
  }
  .arrival.still .edge {
    display: none;
  }
  .sweep {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: var(--af-sweep-w);
    transform-origin: left center;
    transform: scaleX(0);
    opacity: 0;
    background: var(--af-accent);
    pointer-events: none;
  }
`;
