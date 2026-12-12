import { css } from "lit";

/** The frame's body: the host box, the selection ring, the mitred moulding of both generations, the wood grain and the joints. */
export const frameMouldingStyles = css`
  /* the drawing numbers live on .frame, not in the host inline style: a parent that binds the
         host style attribute (the detail stage, the wall) would otherwise wipe them on its next render */
  :host {
    position: relative;
    display: block;
    width: var(--af-frame-w, 100%);
  }
  /* drawn to scale: .frame carries its width in px, the host wraps it */
  :host([scaled]) {
    width: fit-content;
  }
  .frame {
    position: relative;
    container-type: inline-size;
    aspect-ratio: var(--_W) / var(--_H);
    background: var(--_face);
    border-radius: var(--af-radius-0);
    /* the ring sits outside the outer edge, never on the face: the frame keeps its real colour. Every
           box-shadow below draws its edge from --_ring, so a swapped frame keeps its outline with a shadow
           or focus on top */
    --_ring: var(--af-frame-ring);
    box-shadow: 0 0 0 var(--af-frame-ring-w, var(--af-line-w)) var(--_ring);
  }
  :host([shadow]) .frame {
    box-shadow:
      0 0 0 var(--af-frame-ring-w, var(--af-line-w)) var(--_ring),
      var(--af-shadow-frame);
  }
  /* the selection ring sits on the plate itself, 4 px out on every side. Selection and focus around
         the picture are the strong neutral, never red; focus adds the neutral halo
         behind its ring so it reads apart from a selected frame */
  :host([selected]) .frame {
    outline: var(--af-rule-w) solid var(--af-picture-select);
    outline-offset: var(--af-space-1);
  }
  :host([interactive]) .frame:focus-visible,
  :host(:focus-visible) .frame {
    outline: var(--af-rule-w) solid var(--af-picture-focus);
    outline-offset: var(--af-space-1);
    box-shadow:
      0 0 0 var(--af-frame-ring-w, var(--af-line-w)) var(--_ring),
      0 0 0 var(--af-space-2) var(--af-picture-focus-halo);
  }
  :host([shadow][interactive]) .frame:focus-visible,
  :host([shadow]:focus-visible) .frame {
    box-shadow:
      0 0 0 var(--af-frame-ring-w, var(--af-line-w)) var(--_ring),
      var(--af-shadow-frame),
      0 0 0 var(--af-space-2) var(--af-picture-focus-halo);
  }
  :host(:focus-visible) {
    outline: none;
    box-shadow: none;
  }
  /* four mitred bars, each as wide as the face: top lit, sides the face colour, bottom in shade */
  .bar {
    position: absolute;
    display: block;
    background: var(--_face);
  }
  .bar.t {
    --_across: to bottom;
    inset: 0 0 auto 0;
    height: var(--_f);
    background: var(--_hi);
    clip-path: polygon(0 0, 100% 0, calc(100% - var(--_f)) 100%, var(--_f) 100%);
  }
  .bar.b {
    --_across: to top;
    inset: auto 0 0 0;
    height: var(--_f);
    background: var(--_lo);
    clip-path: polygon(var(--_f) 0, calc(100% - var(--_f)) 0, 100% 100%, 0 100%);
  }
  .bar.l {
    --_across: to right;
    inset: 0 auto 0 0;
    width: var(--_f);
    clip-path: polygon(0 0, 100% var(--_f), 100% calc(100% - var(--_f)), 0 100%);
  }
  .bar.r {
    --_across: to left;
    inset: 0 0 0 auto;
    width: var(--_f);
    clip-path: polygon(0 var(--_f), 100% 0, 100% 100%, 0 calc(100% - var(--_f)));
  }
  /* the frame on the wall: light falls from the top left, so the shadow goes right and down. Drawn in mm
         of the real frame, behind the bars (.frame is a stacking context); an outer box-shadow is not painted
         under its own box, so only the wall around the frame darkens */
  .cast {
    position: absolute;
    inset: 0;
    z-index: var(--af-z-behind);
    pointer-events: none;
    box-shadow:
      calc(var(--_mm) * 0.4) calc(var(--_mm) * 0.8) calc(var(--_mm) * 1.2) var(--af-frame-cast-contact),
      calc(var(--_mm) * 3) calc(var(--_mm) * 7) calc(var(--_mm) * 16) calc(var(--_mm) * -2) var(--af-frame-cast-drop);
  }
  :host([shadow]) .frame:not(.other) {
    box-shadow: 0 0 0 var(--af-frame-ring-w, var(--af-line-w)) var(--_ring);
  }
  :host([shadow][interactive]) .frame:not(.other):focus-visible,
  :host([shadow]:focus-visible) .frame:not(.other) {
    box-shadow:
      0 0 0 var(--af-frame-ring-w, var(--af-line-w)) var(--_ring),
      0 0 0 var(--af-space-2) var(--af-picture-focus-halo);
  }
  /* Gen 2: a walnut moulding with a stepped profile. One gradient across each
         bar, 0 % the outer edge and 100 % the picture: outer arris, lip, lip edge, a smooth concave cove, a broad
         bevel, a thin inner edge, a soft rabbet. Over it a faint tone per board (four pieces of wood) and, on the
         top bar, the sheen of a satin finish. The grain is one shared raster tile on top (see ::before) */
  .frame.stepped {
    --_ring: var(--af-frame-walnut-ring);
    --af-frame-ring-w: var(--af-line-w);
  }
  .frame.stepped .bar.t,
  .frame.stepped .bar.l {
    --_e0: var(--af-frame-walnut-arris);
    --_lip: var(--af-frame-walnut);
    --_e1: var(--af-frame-walnut-cove-shade);
    --_cove0: var(--af-frame-walnut-cove-shade);
    --_catch: var(--af-frame-walnut-inner-shade);
    --_bev0: var(--af-frame-walnut-hi);
    --_bev1: var(--af-frame-walnut-bevel-shade-end);
    --_inner: var(--af-frame-walnut-inner-shade);
    --_sight: var(--af-frame-walnut-sight-shade);
  }
  .frame.stepped .bar.b,
  .frame.stepped .bar.r {
    --_e0: var(--af-frame-walnut-edge-soft);
    --_lip: var(--af-frame-walnut-lip-shade);
    --_e1: var(--af-frame-walnut-step-soft);
    --_cove0: var(--af-frame-walnut-cove-lit);
    --_catch: var(--af-frame-walnut-sight-lit);
    --_bev0: var(--af-frame-walnut-lo);
    --_bev1: var(--af-frame-walnut-bevel-lit-end);
    --_inner: var(--af-frame-walnut-inner-lit);
    --_sight: var(--af-frame-walnut-sight-lit);
  }
  /* the profile has no hard stripe: every step is a soft ramp, so the lip, the cove and the bevel read as milled
         wood and not as drawn lines */
  .frame.stepped .bar {
    --_sheen: linear-gradient(transparent, transparent);
    --_profile: linear-gradient(
      var(--_across),
      var(--_e0) 0,
      var(--_lip) 3.4% 10.5%,
      var(--_e1) 12.5%,
      var(--_cove0) 14.2%,
      var(--_catch) 18.5%,
      var(--_bev0) 27%,
      var(--_bev1) 94%,
      var(--_sight) 96.2%,
      var(--_inner) 97% 98.2%,
      var(--af-frame-rabbet) 99.7%
    );
    background: linear-gradient(var(--_tone), var(--_tone)), var(--_sheen), var(--_profile);
  }
  .frame.stepped .bar.t {
    --_tone: var(--af-frame-walnut-tone-light);
    --_sheen: linear-gradient(to right, transparent 6%, var(--af-frame-walnut-sheen) 34%, transparent 64%);
  }
  .frame.stepped .bar.l {
    --_tone: var(--af-frame-walnut-tone-light-soft);
    --_sheen: linear-gradient(to bottom, transparent 8%, var(--af-frame-walnut-sheen) 30%, transparent 58%);
  }
  .frame.stepped .bar.r {
    --_tone: var(--af-frame-walnut-tone-dark-soft);
  }
  .frame.stepped .bar.b {
    --_tone: var(--af-frame-walnut-tone-dark);
  }
  /* a swapped frame of unknown colour: drawn as an outline on the outer edge and the window, never in a
         colour nobody measured. --af-frame-other-line is the outline; a wall photo sets it dark */
  .frame.other {
    --_ring: var(--af-frame-other-line);
  }
  /* the wood grain: one raster tile per direction, served from the panel's static materials folder (the URL is
         a token, so the lab and mocks point at the same file) and shared by every frame. 170 x 21 mm of wood per (about one tile pixel per device pixel on a large frame)
         tile, periodic both ways, so it repeats along the bar without a seam. It lies over the solid wood colour:
         a tile that fails to load leaves plain wood. Different offsets per bar. Gone below 160 px, where it would
         only be noise */
  .frame.stepped .bar::before {
    content: "";
    position: absolute;
    inset: 0;
    background: var(--_gi) var(--_gp) / var(--_gz) repeat;
  }
  .frame.stepped .bar.t,
  .frame.stepped .bar.b {
    --_gi: var(--af-frame-walnut-grain-h);
    --_gz: calc(var(--_mm) * 170) calc(var(--_mm) * 21.25);
  }
  .frame.stepped .bar.l,
  .frame.stepped .bar.r {
    --_gi: var(--af-frame-walnut-grain-v);
    --_gz: calc(var(--_mm) * 21.25) calc(var(--_mm) * 170);
  }
  .frame.stepped .bar.t {
    --_gp: 0 0;
  }
  .frame.stepped .bar.b {
    --_gp: calc(var(--_mm) * -131) calc(var(--_mm) * -9);
  }
  .frame.stepped .bar.l {
    --_gp: calc(var(--_mm) * -7) calc(var(--_mm) * -53);
  }
  .frame.stepped .bar.r {
    --_gp: calc(var(--_mm) * -21) calc(var(--_mm) * -197);
  }
  /* the mitre joints: a soft dark seam along each 45 degree join that fades into the wood, each bar drawing
         its half so every corner shows the same joint. The gradient runs across the diagonal (at 50 %), inside
         the bar is past it */
  .frame.stepped .bar::after {
    content: "";
    position: absolute;
    inset: 0;
    --_j: var(--af-frame-walnut-seam) 50%, transparent calc(50% + max(var(--af-line-w), var(--_mm) * 0.5));
  }
  .frame.stepped .bar.t::after {
    background:
      linear-gradient(to top right, var(--_j)) left top / var(--_f) var(--_f) no-repeat,
      linear-gradient(to top left, var(--_j)) right top / var(--_f) var(--_f) no-repeat;
  }
  .frame.stepped .bar.l::after {
    background:
      linear-gradient(to bottom left, var(--_j)) left top / var(--_f) var(--_f) no-repeat,
      linear-gradient(to top left, var(--_j)) left bottom / var(--_f) var(--_f) no-repeat;
  }
  .frame.stepped .bar.b::after {
    background:
      linear-gradient(to bottom right, var(--_j)) left bottom / var(--_f) var(--_f) no-repeat,
      linear-gradient(to bottom left, var(--_j)) right bottom / var(--_f) var(--_f) no-repeat;
  }
  .frame.stepped .bar.r::after {
    background:
      linear-gradient(to bottom right, var(--_j)) right top / var(--_f) var(--_f) no-repeat,
      linear-gradient(to top right, var(--_j)) right bottom / var(--_f) var(--_f) no-repeat;
  }
`;
