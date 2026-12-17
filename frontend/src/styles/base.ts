import { css, LitElement, unsafeCSS, type CSSResultGroup } from "lit";
import { LocalizeController } from "../i18n";
import { inSlices } from "./render-slices";
export { FrameRead } from "./frame-read";
import tokens from "./tokens.css?inline";
import features from "./tokens-features.css?inline";

/** Design tokens as a Lit stylesheet; only the panel shell adds it to its own :host. */
export const tokenStyles = unsafeCSS(tokens + features);

/** Reset and shared state styles every component starts from. */
export const baseStyles = css`
  :host {
    box-sizing: border-box;
  }
  *,
  *::before,
  *::after {
    box-sizing: inherit;
  }
  [hidden] {
    display: none !important;
  }
  /* running text never ends on one lonely word */
  p {
    text-wrap: pretty;
  }
  .picture-title {
    font: var(--af-type-picture);
    text-wrap: balance;
  }
  /* a title inside a line of status text keeps the line's height */
  .picture-title.in-text {
    line-height: inherit;
  }
  button,
  input,
  select,
  textarea {
    font: inherit;
    color: inherit;
  }
  a {
    color: inherit;
  }
  /* a long press on a control marks no text on a phone or tablet; Safari knows the prefixed name only */
  button {
    user-select: none;
    -webkit-user-select: none;
  }
  :focus {
    outline: none;
  }
  /* Focus (state layers): a 2 px ring in the neutral ink on a gap in the surface colour.
     The ring is the outline, so a later box-shadow rule can drop the gap but never the ring.
     Clipped clusters move it inside with --af-focus-offset and --af-focus-ring. */
  :focus-visible {
    outline: var(--af-rule-w) solid var(--af-focus);
    outline-offset: var(--af-focus-offset);
    box-shadow: var(--af-focus-ring);
    /* a page with a bar pinned to an edge sets how much of its scroll area the bar covers: Tab never parks focus under it */
    scroll-margin-block: var(--af-scroll-clear-top, 0px) var(--af-scroll-clear-bottom, 0px);
  }
  .sr-only {
    position: absolute;
    width: var(--af-line-w);
    height: var(--af-line-w);
    margin: calc(-1 * var(--af-line-w));
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
    border: 0;
  }
  @media (pointer: coarse) {
    :host {
      --af-control-h-sm: var(--af-touch-h-sm);
    }
  }
`;

/** A link inside a sentence: a grey underline at rest that turns to ink on hover, nothing painted behind it. Class `inline-link`. */
export const linkStyles = css`
  .inline-link {
    color: var(--af-text);
    text-decoration: underline;
    text-decoration-color: var(--af-line-strong);
    text-underline-offset: var(--af-underline-offset);
    transition: var(--af-state-transition);
  }
  @media (hover: hover) {
    .inline-link:hover {
      text-decoration-color: currentColor;
    }
  }
`;

/** Base class: re-renders on language change. */
export class AfElement extends LitElement {
  protected readonly localize = new LocalizeController(this);
  static override styles: CSSResultGroup = baseStyles;

  /** A page that builds in the background renders in short slices (render-slices.ts), so a tap is never held behind it. */
  protected override scheduleUpdate(): void | Promise<unknown> {
    return inSlices(this, () => super.scheduleUpdate());
  }
}

/** Text style helpers shared by components (token based). */
export const textStyles = css`
  .meta {
    font: var(--af-type-meta);
    color: var(--af-text-2);
  }
  .figure {
    font: var(--af-type-figure);
    letter-spacing: var(--af-track-figure);
  }
  /* a number beside a label: the count of a place, a register option, an album. Tabular figures after the font
     shorthand, which resets them; the gap and the baseline are the row's */
  .count {
    font: var(--af-type-meta);
    font-variant-numeric: tabular-nums;
    color: var(--af-text-3);
  }
`;

/**
 * The sections of an info column. `.sec` is a section under a hairline, `.sec-row`
 * a disclosure row standing as a section of its own (its border is the divider). `.sec-head` holds the
 * `.section-heading`; `.sub-group` is a `.sub-heading` with its content. Every space comes from the --af-info-* tokens:
 * a section, its children and the components in it add no margins of their own.
 */
export const sectionStyles = css`
  .sec,
  .sec-row {
    display: block;
    margin-top: var(--af-info-gap);
  }
  .sec {
    padding-top: var(--af-info-gap);
    border-top: var(--af-border);
  }
  .sec > *,
  .flow > * {
    margin-block: 0;
  }
  .sec > * + *,
  .flow > * + * {
    margin-top: var(--af-info-flow);
  }
  .sec-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--af-space-3);
    margin-bottom: var(--af-info-head-gap);
  }
  .sec > .sec-head + *,
  .flow > .sec-head + * {
    margin-top: 0;
  }
  .section-heading {
    display: flex;
    align-items: baseline;
    gap: var(--af-space-2);
    margin: 0;
    font: var(--af-type-section);
    color: var(--af-text);
    text-wrap: balance;
  }
  .sub-group {
    display: flex;
    flex-direction: column;
    gap: var(--af-info-sub-gap);
  }
  .sub-heading {
    margin: 0;
    font: var(--af-type-sub);
    color: var(--af-text);
  }
  /* a notice or an empty state in a section is spaced by the flow like any block, not by a padding of its own:
     an empty section says its one line right under the heading */
  .sec af-notice,
  .flow af-notice,
  .sec af-empty[tier="section"],
  .flow af-empty[tier="section"] {
    padding-block: 0;
  }
`;

/**
 * Loading shimmer: a travelling highlight on `.shimmer`, or on the host when it carries the
 * attribute `shimmer`. The element is a positioned box with `overflow: hidden`. Under reduced motion the band
 * becomes a slow opacity pulse, and none at all under reduced transparency.
 */
export const shimmerStyles = css`
  .shimmer,
  :host([shimmer]) {
    position: relative;
    overflow: hidden;
  }
  .shimmer::after,
  :host([shimmer])::after {
    content: "";
    position: absolute;
    inset: 0 auto 0 0;
    width: 40%;
    background: linear-gradient(90deg, transparent, var(--af-pressed), transparent);
    animation: af-shimmer var(--af-dur-shimmer) var(--af-ease-linear) infinite;
  }
  @keyframes af-shimmer {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(250%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .shimmer::after,
    :host([shimmer])::after {
      width: 100%;
      background: var(--af-pressed);
      opacity: 0;
      animation: af-pulse var(--af-dur-pulse) var(--af-ease-linear) infinite;
    }
  }
  @media (prefers-reduced-motion: reduce) and (prefers-reduced-transparency: reduce) {
    .shimmer::after,
    :host([shimmer])::after {
      animation: none;
    }
  }
  @keyframes af-pulse {
    50% {
      opacity: var(--af-pulse-opacity);
    }
  }
`;

/**
 * Horizontal scroller: `.no-scrollbar` hides the bar, `.fade-x` fades an edge that has more to
 * scroll to. The component toggles `fade-start` and `fade-end` from the scroll position. The fade is one width,
 * `--af-fade-edge`. Where a chevron covers the edge, `--_cover-start` and `--_cover-end` are its width: the fade ends
 * where the chevron starts, so no letter is cut by it.
 */
export const scrollerStyles = css`
  .no-scrollbar {
    scrollbar-width: none;
  }
  .no-scrollbar::-webkit-scrollbar {
    display: none;
  }
  .fade-x.fade-end {
    -webkit-mask-image: linear-gradient(to right, var(--af-mask) calc(100% - var(--af-fade-edge) - var(--_cover-end, 0px)), transparent calc(100% - var(--_cover-end, 0px)));
    mask-image: linear-gradient(to right, var(--af-mask) calc(100% - var(--af-fade-edge) - var(--_cover-end, 0px)), transparent calc(100% - var(--_cover-end, 0px)));
  }
  .fade-x.fade-start {
    -webkit-mask-image: linear-gradient(to left, var(--af-mask) calc(100% - var(--af-fade-edge) - var(--_cover-start, 0px)), transparent calc(100% - var(--_cover-start, 0px)));
    mask-image: linear-gradient(to left, var(--af-mask) calc(100% - var(--af-fade-edge) - var(--_cover-start, 0px)), transparent calc(100% - var(--_cover-start, 0px)));
  }
  .fade-x.fade-start.fade-end {
    -webkit-mask-image: linear-gradient(
      to right,
      transparent var(--_cover-start, 0px),
      var(--af-mask) calc(var(--_cover-start, 0px) + var(--af-fade-edge)),
      var(--af-mask) calc(100% - var(--af-fade-edge) - var(--_cover-end, 0px)),
      transparent calc(100% - var(--_cover-end, 0px))
    );
    mask-image: linear-gradient(
      to right,
      transparent var(--_cover-start, 0px),
      var(--af-mask) calc(var(--_cover-start, 0px) + var(--af-fade-edge)),
      var(--af-mask) calc(100% - var(--af-fade-edge) - var(--_cover-end, 0px)),
      transparent calc(100% - var(--_cover-end, 0px))
    );
  }
`;

/** Ink swatch: a `--af-mark` square, state colour via `--swatch`. */
export const swatchStyles = css`
  .swatch {
    display: inline-block;
    flex: none;
    width: var(--af-mark);
    height: var(--af-mark);
    background: var(--swatch, var(--af-text-3));
    vertical-align: baseline;
  }
`;

/** Fire a composed, bubbling custom event from an element. */
export function emit<T>(el: Element, name: string, detail?: T): boolean {
  return el.dispatchEvent(new CustomEvent<T>(name, { detail, bubbles: true, composed: true }));
}
