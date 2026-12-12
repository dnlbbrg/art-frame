import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, state } from "lit/decorators.js";
import { customElement } from "../../define";
import { repeat } from "lit/directives/repeat.js";
import { FINAL_PHASES, type AlbumEntry, type BatteryReply, type DeliveryEntry, type FrameEntry } from "../../api/contract";
import { arrivalFor, orientationFor } from "../../data/delivery";
import { SizeController } from "../../data/layout";
import { errorMessage, StoreController, type Store } from "../../data/store";
import { TickController } from "../../data/ticker";
import { ApiError } from "../../data/transport";
import { budgetExhaustedText, formatClock, formatNumber, formatPercent, t } from "../../i18n";
import { animate, DUR, EASE, FADE_IN, play, prefersReducedMotion, SCALE, translatePx } from "../../styles/motion";
import { AfElement, baseStyles, emit, scrollerStyles, sectionStyles } from "../../styles/base";
import { batteryIcon } from "../../components/af-icon";
import { batteryLine } from "../schedules/sleep-logic";
import type { MenuItem } from "../../components/af-menu";
import "../../components/af-button";
import "../../components/af-confirm";
import "../../components/af-disclosure";
import "../../components/af-empty";
import "../../components/af-frame";
import "../../components/af-help";
import { deliveryHelp } from "../../data/delivery-help";
import { helpUrl } from "../../data/help";
import "../../components/af-icon";
import "../../components/af-icon-button";
import "../../components/af-image";
import "../../components/af-menu";
import "../../components/af-notice";
import "../../components/af-segmented";
import "../../components/af-ticket";
import "../../components/af-tooltip";
import "./activity-row";
import "./battery-chart";
import { basis, chargeNote, CHARGE_TIME_SOURCE, headline as batteryHeadline, isSoon, vendorSource } from "./battery";
import "./frame-album";
import type { AlbumLoad } from "./frame-album";
import "./frame-picker";
import "./frame-shows";
import "./shows-editor";
import { flipped, orientationOptions } from "./frame-settings";
import { factsStyles, neverReported, statusFacts } from "./frame-facts";
import { frameTokens } from "./frames-styles";
import {
  albumPosition,
  batteryLevel,
  deleteGate,
  historyFor,
  libraryCopyHref,
  namedPlacesOf,
  offers,
  placesOf,
  resolutionFor,
  rotationFor,
  shownImageId,
  showsBattery,
  SLOT_UNITS,
} from "./logic";
import { frameLook, geometryOf, homeLongest, scaleRaised, slotScale } from "../../data/frame-specs";
import { colorLabel, physicalSummary, sizeLabel } from "./frame-physical";
import { studioHref } from "../library/logic";
import { TOOLBAR_BACK_EVENT, TOOLBAR_EVENT, toolbarSignature, type ToolbarBack, type ToolbarSpec } from "../mobile/chrome";
import type { ParsedRoute } from "../../nav";
import { copyText, navClick, scrollHost } from "./ui";
import "./strings";

/** Problems first, then moving jobs, then finished ones (same order as the dock). */
function urgency(d: DeliveryEntry): number {
  if (d.phase === "failed" || d.phase === "unconfirmed") return 3;
  return FINAL_PHASES.has(d.phase) ? 1 : 2;
}

const HISTORY_ROWS = 8;
/** The longest a switch holds the new frame's facts back for its battery forecast (ms). */
const HOLD_MAX = DUR.sweep;
/** The note that the size is a guess, empty when the owner set it. */
/** The assumed size and, when the readable minimum lifts this frame over the home's one scale, that it is drawn larger. */
const sizeNote = (info: FrameEntry["info"], longest: number): string =>
  [info.size_class_set ? "" : t("frames.sizeAssumed"), scaleRaised(frameLook(info), longest) ? t("frames.scaleRaisedOne") : ""].filter(Boolean).join(". ");

/** Container widths: two columns from WIDE, phone layout below NARROW. */
const WIDE = 900;
const NARROW = 600;
/** Largest stage unit in px (a landscape frame is then 636 px wide). */
const STAGE_MAX_UNIT = 19;

/**
 * Frame detail, page at `/frames/:deviceId`. Wide: the frame hangs on the
 * neutral wall on the left (sticky, the full content height) with one control bar for the picture;
 * the device facts sit on the page ground on the right. Narrow: wall on top (switcher, device, frame,
 * caption), then pending or problem, the sticky control bar and the sections. Reading order:
 * frame, current picture, pending or problem, change picture, next change. Everything a frame
 * cannot do is left out, never greyed.
 */
/**
 * The switcher's fade marks the edge that has more frames to scroll to.
 * shortcut: set on scroll and when a frame opens, not on a resize; observe the strip if a resized window shows a stale fade.
 */
export function fadeEdges(strip: HTMLElement): void {
  strip.classList.toggle("fade-start", strip.scrollLeft > 0);
  strip.classList.toggle("fade-end", strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1);
}

/** Scroll the switcher so the open frame's mini is in view, then set the fades. */
export function showCurrent(strip: HTMLElement): void {
  const current = strip.querySelector<HTMLElement>("[aria-current=page]");
  if (current) {
    const s = strip.getBoundingClientRect();
    const c = current.getBoundingClientRect();
    if (c.left < s.left) strip.scrollLeft += c.left - s.left;
    else if (c.right > s.right) strip.scrollLeft += c.right - s.right;
  }
  fadeEdges(strip);
}

@customElement("af-frame-detail")
export class AfFrameDetail extends AfElement {
  static override styles = [
    baseStyles,
    factsStyles,
    sectionStyles,
    scrollerStyles,
    frameTokens,
    css`
      :host {
        display: block;
        min-width: 0;
        container-type: inline-size;
      }
      a {
        color: inherit;
      }
      .detail {
        min-height: var(--_fill, 0px);
      }
      /* ------------------------------------------------------------ wide: wall left, page ground right */
      /* the wall and the page ground run under the shell's dock padding to the bottom edge, so the
         stage column never ends above the dock while the side column runs on (no seam under the dock) */
      .detail.wide {
        display: grid;
        grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
        align-items: start;
        min-height: calc(var(--_fill, 0px) + var(--af-dock-h, 0px));
        margin-bottom: calc(-1 * var(--af-dock-h, 0px));
      }
      .wide .stage-col {
        position: sticky;
        top: 0;
        display: flex;
        flex-direction: column;
        height: var(--_fill, 100vh);
        min-height: var(--af-stage-min-h);
        padding: var(--af-space-6) var(--af-space-8) var(--af-space-6) var(--fr-inline);
      }
      /* a switch to another frame: the facts wait for its battery forecast, then fade in once */
      .holding.wide .side > :not(.nav-row),
      .holding.one > :not(.top):not(.control-dock) {
        opacity: 0;
      }
      .wide .side {
        align-self: stretch;
        min-width: 0;
        padding: var(--af-space-6) var(--fr-inline) calc(var(--af-space-16) + var(--af-dock-h, 0px)) var(--af-space-10);
        background: var(--af-surface-ground);
        box-shadow: calc(-1 * var(--af-line-w)) 0 0 var(--af-line);
      }
      .stage {
        position: relative;
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-height: 0;
      }
      .stage af-frame {
        --af-frame-w: var(--frame-w, 60%);
      }
      .caption {
        text-align: center;
        padding: var(--af-space-3) 0 var(--af-space-4);
      }
      .picture {
        margin: 0;
        font: var(--af-type-picture-lg);
        text-wrap: balance;
      }
      /* an unknown picture is no headline: where it came from is a plain line (the frame's name heads the page) */
      .source {
        margin: 0;
        font: var(--af-type-ui);
        font-weight: var(--af-weight-regular);
        color: var(--af-text-2);
      }
      .meta {
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      .caption .meta {
        margin-top: var(--af-space-1);
      }
      /* "Steht auf dem Kopf? Umdrehen": one tap next to the picture, tapped again it turns back */
      .flip {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0 var(--af-space-1);
        margin-top: var(--af-space-2);
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      .control-dock {
        display: flex;
        justify-content: center;
      }
      .control {
        display: flex;
        align-items: center;
        gap: var(--af-space-1);
        max-width: 100%;
        padding: var(--af-space-1);
        background: var(--af-surface-raised);
        border-radius: var(--af-radius-md);
        box-shadow: var(--af-shadow-float);
      }
      .control .sep {
        flex: none;
        width: var(--af-line-w);
        height: var(--af-icon-lg);
        margin: 0 var(--af-space-1);
        background: var(--af-line);
      }
      /* the position, when the frame's album gives one (Gen 1 frames without a list have none: the
         chevrons then sit together, no hole between them) */
      .pos.pending {
        visibility: hidden;
      }
      .pos {
        min-width: var(--af-counter-w);
        padding: 0 var(--af-space-1);
        text-align: center;
        font: var(--af-type-ui);
        color: var(--af-text-2);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      /* ------------------------------------------------------------ one column */
      .detail.one {
        display: flex;
        flex-direction: column;
      }
      .one .top {
        padding: var(--af-space-4) var(--fr-inline) 0;
      }
      /* one column: the stage is as tall as the frame (sized by stageRoom) plus its caption */
      .one .stage {
        margin-top: var(--af-space-4);
      }
      /* the first section's divider keeps the section gap below the control bar */
      .one .body {
        padding: 0 var(--fr-inline) var(--af-space-12);
      }
      /* a phone: the control is a bar on the page ground, full width with a hairline on top. Pinned to
         the bottom it is chrome the page scrolls under, never a floating card half over the job ticket */
      .one .control-dock {
        position: sticky;
        bottom: 0;
        z-index: var(--af-z-sticky);
        margin-top: var(--af-space-4);
        padding: var(--af-space-2) var(--fr-inline) calc(var(--af-space-2) + var(--af-safe-bottom));
        background: var(--af-surface-ground);
        box-shadow: 0 calc(-1 * var(--af-line-w)) 0 var(--af-line);
      }
      /* sticky makes a stacking context: while the menu sheet is open the bar rises above the dock */
      .one .control-dock:focus-within {
        z-index: var(--af-z-sheet);
      }
      /* on a phone the bar is tight: no gaps, so the position fits between the stepping buttons */
      .one .control {
        width: 100%;
        gap: 0;
        padding: 0;
        background: none;
        box-shadow: none;
      }
      .one .control .pick {
        flex: 0 1 auto;
        min-width: 0;
      }
      /* the position is the fact: it keeps its full width, the gap around it absorbs the rest */
      .one .pos {
        flex: 1 0 auto;
        min-width: max-content;
      }
      /* no position (a Gen 1 frame without its list): the chevrons sit together at the end */
      .one .control:not(:has(.pos)) .pick + .sep {
        margin-left: auto;
      }
      /* ------------------------------------------------------------ header */
      .nav-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--af-space-3);
        min-height: var(--af-target-min);
      }
      .back {
        display: inline-flex;
        align-items: center;
        gap: var(--af-space-1);
        min-height: var(--af-target-min);
        margin-left: calc(-1 * var(--af-space-2));
        padding: 0 var(--af-space-3) 0 var(--af-space-1);
        border-radius: var(--af-radius-sm);
        font: var(--af-type-ui);
        color: var(--af-text-2);
        text-decoration: none;
        transition:
          color var(--af-dur-fast) var(--af-ease-std),
          background-color var(--af-dur-fast) var(--af-ease-std);
      }
      /* one hover cue: the fill, the label keeps its grey */
      @media (hover: hover) {
        .back:hover {
          background: var(--af-hover);
        }
      }
      .back:active {
        background: var(--af-pressed);
      }
      .back af-icon {
        transition: transform var(--af-dur-fast) var(--af-ease-out);
      }
      .back:hover af-icon {
        transform: translateX(calc(-1 * var(--af-space-0)));
      }
      /* a home with more frames than the row holds scrolls the strip in place, never the page (qa frames) */
      .switcher {
        display: flex;
        align-items: center;
        gap: var(--af-space-1);
        min-width: 0;
        margin-left: auto;
        overflow-x: auto;
        overflow-y: hidden;
        --af-focus-offset: calc(-1 * var(--af-rule-w));
      }
      .switcher > af-tooltip {
        flex: none;
      }
      /* one column: the strip starts at the left edge, no empty space before it */
      .one .switcher {
        justify-content: flex-start;
        margin-left: 0;
      }
      .mini {
        position: relative;
        display: grid;
        place-items: center;
        width: var(--af-target-min);
        height: var(--af-target-min);
        border-radius: var(--af-radius-sm);
        transition: background-color var(--af-dur-fast) var(--af-ease-std);
      }
      .mini:hover {
        background: var(--af-hover);
      }
      .mini:active {
        background: var(--af-pressed);
      }
      .mini af-frame {
        pointer-events: none;
      }
      .mini[aria-current="page"]::after {
        content: "";
        position: absolute;
        left: var(--af-space-2);
        right: var(--af-space-2);
        bottom: var(--af-line-w);
        height: var(--af-rule-w);
        background: var(--af-selected-rule);
      }
      .mini .mark {
        position: absolute;
        top: var(--af-space-1);
        right: var(--af-space-0);
        width: var(--af-mark);
        height: var(--af-mark);
        background: var(--swatch);
        box-shadow: 0 0 0 var(--af-rule-w) var(--af-surface-ground);
      }
      .dev {
        padding-top: var(--af-space-4);
      }
      .one .dev {
        padding-top: var(--af-space-2);
      }
      /* the frame's name in the page type on every width (the narrow token is smaller) */
      h1 {
        margin: 0;
        font: var(--af-type-page);
        overflow-wrap: anywhere;
      }
      /* the summary stands above the picture and wraps rather than cut the size; the rest of the description stands under it */
      .one .about {
        margin: var(--af-space-1) 0 0;
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      .one .below {
        margin-top: var(--af-space-3);
        font: var(--af-type-meta);
        color: var(--af-text-2);
      }
      /* one type role for the whole note under the picture */
      .one .below .hangs {
        margin: 0;
        font: inherit;
      }
      .hangs,
      .where {
        margin: var(--af-space-1) 0 0;
        font: var(--af-type-ui);
        font-weight: var(--af-weight-regular);
        color: var(--af-text-2);
      }
      .inline-link {
        color: var(--af-text);
        text-decoration: underline;
        text-decoration-color: var(--af-line-strong);
        text-underline-offset: var(--af-underline-offset);
        transition: var(--af-state-transition);
      }
      /* a link in a sentence: the underline turns to ink on hover, nothing is painted behind it */
      @media (hover: hover) {
        .inline-link:hover {
          text-decoration-color: currentColor;
        }
      }
      /* never reported: the statement sits on the page ground beside the frame, not centred in the whole area */
      .one af-empty.never {
        margin-inline: var(--fr-inline);
      }
      af-empty.never {
        min-height: 0;
        padding: var(--af-space-6) 0 0;
        align-content: start;
        justify-content: start;
      }
      /* ------------------------------------------------------------ notices and tickets */
      /* the notices close the header block: a flow of their own (sectionStyles), the first one at the flow gap */
      .notices {
        display: flex;
        flex-direction: column;
        margin-top: var(--af-info-flow);
      }
      .notices:empty {
        display: none;
      }
      .one .notices {
        margin: var(--af-info-flow) var(--fr-inline) 0;
      }
      /* a ticket on the page is an in-page card(raised, --af-border, no shadow), not a floating
         layer: the flat ticket drops its float shadow and radius, the host draws the border and the corner; the clip
         keeps the float shadow of the one line receipt form, which flat does not reset, inside the card */
      .notices af-ticket {
        width: 100%;
        border: var(--af-border);
        border-radius: var(--af-radius-md);
        overflow: clip;
      }
      .more-jobs-list {
        padding-block-end: var(--af-space-2);
      }
      /* ------------------------------------------------------------ sections on the page ground */
      /* the rhythm of the sections is sectionStyles; nothing here adds a margin to them */
      /* one column: the battery sits outside .body, so it brings the page gutter itself (as a margin, so its
         hairline runs in the column like the others) */
      .one section.battery {
        margin-inline: var(--fr-inline);
      }
      .bat-figure {
        display: flex;
        flex-direction: column;
        gap: var(--af-info-sub-gap);
        max-width: var(--af-measure);
      }
      .bat-pct {
        display: inline-flex;
        align-items: center;
        gap: var(--af-space-2);
        font: var(--af-type-figure);
        font-variant-numeric: tabular-nums;
      }
      .bat-pct.warn {
        color: var(--af-warning-text);
      }
      .bat-pct.low {
        color: var(--af-danger-text);
      }
      .bat-head {
        display: flex;
        align-items: baseline;
        gap: var(--af-space-2);
        margin: 0;
        font: var(--af-type-body);
        text-wrap: pretty;
      }
      .bat-small {
        margin: 0;
        font: var(--af-type-meta);
        color: var(--af-text-2);
        text-wrap: pretty;
      }
      .bat-small a {
        color: var(--af-accent-text);
      }
      .bat-more {
        display: flex;
        flex-direction: column;
        gap: var(--af-info-sub-gap);
        max-width: var(--af-measure);
      }
      .sq.soon {
        --swatch: var(--af-warning);
        outline: var(--af-line-w) solid var(--af-warning-edge);
        align-self: center;
      }
      .row-chev {
        color: var(--af-text-2);
      }
      /* a text action under its text: a block of its own width, its label on the
         text's left edge (a link has no padding or border), the text action gap above it */
      p + .more-link,
      dl + .more-link {
        display: flex;
        width: fit-content;
        margin-top: var(--af-text-action-gap);
      }
      .rows {
        display: block;
      }
      .orient-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--af-space-3) var(--af-space-5);
      }
      .orient-row af-segmented {
        flex: 0 0 auto;
        min-width: var(--af-toolbar-field-w);
      }
      .orient-help {
        flex: 1 1 var(--af-wrap-basis);
        margin: 0;
        font: var(--af-type-meta);
        color: var(--af-text-2);
        text-wrap: pretty;
      }
      dl {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: var(--af-space-2) var(--af-space-6);
        margin: var(--af-info-head-gap) 0 0;
        font: var(--af-type-ui);
        font-weight: var(--af-weight-regular);
      }
      dt {
        color: var(--af-text-2);
      }
      dd {
        display: flex;
        align-items: center;
        gap: var(--af-space-2);
        margin: 0;
        min-width: 0;
        overflow-wrap: anywhere;
        font-variant-numeric: tabular-nums;
      }
      dd.id {
        font: var(--af-type-code);
      }
      .doomed {
        display: flex;
        align-items: center;
        gap: var(--af-space-3);
        margin-top: var(--af-space-4);
        padding: var(--af-space-3);
        background: var(--af-surface-sunken);
        border-radius: var(--af-radius-sm);
      }
      .doomed af-image {
        flex: none;
        width: var(--af-thumb-short);
        height: var(--af-thumb-long);
        border-radius: var(--af-radius-xs);
      }
      .doomed-text {
        min-width: 0;
      }
      .doomed-title {
        font: var(--af-type-picture);
        overflow-wrap: anywhere;
      }
      .doomed-saved {
        display: flex;
        align-items: center;
        gap: var(--af-space-1);
        margin-top: var(--af-space-1);
        color: var(--af-success-text);
        font: var(--af-type-meta);
      }
      @media (prefers-reduced-motion: reduce) {
        .back af-icon {
          transition: none;
        }
      }
    `,
  ];

  @property({ attribute: "device-id" }) deviceId = "";
  @property({ attribute: "base-path" }) basePath = "";
  @state() private album: AlbumLoad = { status: "loading" };
  /** The battery forecast and its readings (`battery_runtime`, no cloud request) and the time it was read at. */
  @state() private battery: BatteryReply | null = null;
  @state() private batteryAt = 0;
  private batteryKey = "";
  /** The key of the last forecast that was answered (or failed). */
  private batteryDone = "";
  /**
   * A switch to another frame in the switcher happens in place: the stage morphs from where it stood
   * (`morphFrom`) and the facts are held (`holding`) until the frame's forecast is in, so nothing pops in.
   */
  private morphFrom: Map<Element, DOMRect> | null = null;
  @state() private holding = false;
  /** The frame the stage showed at the last render: a turn or a flip plays only for that same frame. */
  private shownDevice = "";
  @state() private pickerOpen = false;
  @state() private showsOpen = false;
  /** The route, for the `?shows=edit` deep link. */
  @property({ attribute: false }) route?: ParsedRoute;
  @state() private pickerTemporary = false;
  @state() private settingsOpen = false;
  @state() private deleteOpen = false;
  @state() private deleting = false;
  @state() private busy: "" | "next" | "previous" | "restore" | "resume_schedule" | "recheck" = "";
  @state() private previewMat: number | null = null;
  @state() private turning = false;
  /** The reason why a lagging cloud report may be stale is spelled out. */
  /**
   * The first frame of the page shows the shell (picture, name, control bar) from the store; the
   * sections below the fold (next change, album, history, orientation, device data) follow after it,
   * so the push from the list is not held up by work nobody sees yet.
   */
  @state() private settled = false;
  private settleFor = "";
  /** The "Umdrehen" write is on its way. */
  @state() private flipping = false;
  /** Container width: decides between the two-column page and the single column. */
  @state() private width = 0;
  /** Width of the frame on the stage in px. */
  @state() private frameWidth = 0;
  private readonly resize = new ResizeObserver(([e]) => {
    const w = e?.contentRect.width ?? 0;
    if (w !== this.width) this.width = w;
  });
  private stageObserver?: ResizeObserver;
  private mainObserver?: ResizeObserver;
  private observedStage?: Element;
  private readonly store = new StoreController(this);
  private readonly tick = new TickController(this);
  private readonly size = new SizeController(this);
  private albumKey = "";
  /** The store's `signedAt` the album thumbnails were signed with. */
  private albumSignedAt = 0;
  private shownOrientation = "";
  private shownMounting = -1;
  /** The mounting the preview already turned to on a tap, so the store's echo does not turn it twice. */
  private flipShown = -1;
  private toolbarSig = "";
  /** The title this page announced to the narrow toolbar together with the way back. */
  private announced = "";

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("keydown", this.onKey);
    this.resize.observe(this);
    // the page fills the content area: the wall reaches the bottom edge and the stage stays in view
    const main = scrollHost(this);
    if (main) {
      this.mainObserver = new ResizeObserver(() => {
        const pad = parseFloat(getComputedStyle(main).paddingBottom) || 0;
        this.style.setProperty("--_fill", `${Math.max(0, main.clientHeight - pad)}px`);
      });
      this.mainObserver.observe(main);
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("keydown", this.onKey);
    this.announceBack("");
    this.resize.disconnect();
    this.stageObserver?.disconnect();
    this.mainObserver?.disconnect();
  }

  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("route") && this.route?.query.shows === "edit" && this.store.value.state.isAdmin) this.showsOpen = true;
    if (changed.has("deviceId") && this.deviceId !== this.settleFor && this.settled && this.hasUpdated) {
      // a switch from the switcher: the sections stay, the stage morphs, the facts fade in once they are complete
      this.settleFor = this.deviceId;
      this.morphFrom = this.stageBoxes();
      this.holding = true;
      const id = this.deviceId;
      setTimeout(() => {
        if (this.deviceId === id) this.holding = false;
      }, HOLD_MAX);
    } else if (changed.has("deviceId") && this.deviceId !== this.settleFor) {
      this.settleFor = this.deviceId;
      this.settled = false;
      const id = this.deviceId;
      // after the first frame is painted: rAF runs before that paint, the timeout after it
      requestAnimationFrame(() =>
        setTimeout(() => {
          if (this.deviceId === id) this.settled = true;
        }),
      );
    }
  }

  /** Read the forecast once a day and whenever the level or the frame changes. */
  private loadBattery(entry: FrameEntry): void {
    if (!showsBattery(entry)) return;
    const id = this.deviceId;
    const key = `${id}|${entry.status?.battery}|${new Date().toDateString()}`;
    if (key === this.batteryKey) return;
    if (!this.batteryKey.startsWith(`${id}|`)) this.battery = null;
    this.batteryKey = key;
    this.store.value.actions.batteryRuntime(id).then(
      (reply) => {
        if (key !== this.batteryKey) return;
        this.batteryDone = key;
        this.battery = reply;
        this.batteryAt = Date.now();
      },
      // a frame without a forecast simply shows no battery block
      () => {
        if (key !== this.batteryKey) return;
        this.batteryDone = key;
        this.battery = null;
        this.requestUpdate();
      },
    );
  }

  protected override updated(changed: PropertyValues<this>): void {
    const entry = this.store.value.frame(this.deviceId);
    if (!entry) return;
    this.loadBattery(entry);
    if (this.holding && (!showsBattery(entry) || this.batteryDone === this.batteryKey)) this.holding = false;
    const was = changed as Map<PropertyKey, unknown>;
    if (was.has("holding") && was.get("holding") && !this.holding) this.fadeFacts();
    const key = `${this.deviceId}|${entry.status?.reported?.object_key ?? ""}|${this.store.value.state.appAuthFailed}`;
    const signedAt = this.store.value.state.signedAt;
    if (key !== this.albumKey) {
      if (!key.startsWith(`${this.albumKey.split("|")[0]}|`)) this.album = { status: "loading" };
      this.albumKey = key;
      this.albumSignedAt = signedAt;
      void this.loadAlbum(entry);
    } else if (signedAt !== this.albumSignedAt) {
      // The store signed its links anew: the thumbnail links held here expire too.
      this.albumSignedAt = signedAt;
      if (this.album.status === "ready") void this.loadAlbum(entry, false);
    }
    const stage = this.renderRoot.querySelector(".stage");
    if (stage && stage !== this.observedStage) {
      this.observedStage = stage;
      this.stageObserver?.disconnect();
      this.stageObserver = new ResizeObserver(() => this.fitFrame());
      this.stageObserver.observe(stage);
    }
    this.fitFrame();
    // the open frame's mini comes into view once per frame; later renders leave the user's own scroll alone
    for (const strip of this.renderRoot.querySelectorAll<HTMLElement>(".switcher")) {
      if (strip.dataset.shown === this.deviceId) continue;
      strip.dataset.shown = this.deviceId;
      showCurrent(strip);
    }
    // the morph starts once the stage has its final size (fitFrame may have asked for one more render)
    if (this.morphFrom && !this.isUpdatePending) {
      this.morph(this.morphFrom);
      this.morphFrom = null;
    }
    const orientation = orientationFor(entry.info.mounting);
    const same = this.shownDevice === this.deviceId;
    this.shownDevice = this.deviceId;
    if (same && this.shownOrientation && orientation !== this.shownOrientation) void this.playTurn(orientation);
    else if (same && this.shownMounting >= 0 && entry.info.mounting !== this.shownMounting && entry.info.mounting !== this.flipShown) void this.playFlip();
    this.shownOrientation = orientation;
    // The turn already played on the tap is used up only when the store reaches its mounting, not on the redraw
    // the tap itself causes (that one comes before the server answers).
    if (entry.info.mounting === this.flipShown) this.flipShown = -1;
    this.shownMounting = entry.info.mounting;
    this.syncToolbar(entry);
  }

  /**
   * Narrow: the toolbar names the frame and swaps the menu button for a back chevron to the list
   * (the page's own back link is left out then). Wide: the shell's own title.
   */
  private syncToolbar(entry: FrameEntry): void {
    const narrow = this.size.value === "narrow";
    const spec: ToolbarSpec | null = narrow ? { title: entry.info.name, actions: [] } : null;
    const sig = toolbarSignature(spec);
    if (sig !== this.toolbarSig) {
      this.toolbarSig = sig;
      emit(this, TOOLBAR_EVENT, spec);
    }
    this.announceBack(narrow ? entry.info.name : "");
  }

  private announceBack(title: string): void {
    if (title === this.announced) return;
    const send = (detail: ToolbarBack): boolean => window.dispatchEvent(new CustomEvent<ToolbarBack>(TOOLBAR_BACK_EVENT, { detail }));
    if (this.announced) send({ title: this.announced, href: null });
    this.announced = title;
    if (title) send({ title, href: `${this.basePath}/frames`, label: t("frames.missing.back") });
  }

  /** This page is the one in front: connected and not in a kept-alive layer the shell made inert. */
  private inFront(): boolean {
    let node: Node | null = this;
    while (node) {
      if (node instanceof HTMLElement && node.inert) return false;
      node = node.parentNode ?? (node instanceof ShadowRoot ? node.host : null);
    }
    return this.isConnected;
  }

  /** Escape goes back to the list, unless a sheet, menu or field has it. */
  private onKey = (e: KeyboardEvent): void => {
    if (e.key !== "Escape" || e.defaultPrevented || this.pickerOpen || this.settingsOpen || this.deleteOpen) return;
    const path = e.composedPath();
    if (path.some((n) => n instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName) || n.tagName === "AF-MENU" || n.getAttribute("role") === "dialog"))) return;
    if (!this.inFront() || !this.store.value.frame(this.deviceId)) return;
    emit(this, "af-navigate", `${this.basePath}/frames`);
  };

  /** The frame turns half way round in place: the same orientation, hung the other way. */
  private async playFlip(): Promise<void> {
    const frame = this.renderRoot.querySelector(".stage af-frame");
    if (!frame) return;
    if (prefersReducedMotion()) {
      await animate(frame, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base, easing: EASE.std });
      return;
    }
    await animate(frame, [{ transform: `rotate(-180deg) scale(${SCALE.select})` }, { transform: "none" }], { duration: DUR.sweep, easing: EASE.out });
  }

  /** "Umdrehen": mounting plus 180. The preview turns at once; a failed write turns it back. Tapped again, it undoes. */
  private async flip(): Promise<void> {
    const store = this.store.value;
    const entry = store.frame(this.deviceId);
    if (!entry || this.flipping) return;
    const to = flipped(entry.info.mounting);
    this.flipping = true;
    this.flipShown = to;
    void this.playFlip();
    try {
      await store.actions.updateFrame(this.deviceId, { mounting: to });
    } catch (err) {
      this.flipShown = -1;
      void this.playFlip();
      store.toast(t("frames.settings.failed", { reason: errorMessage(err) }), { tone: "red" });
    } finally {
      this.flipping = false;
    }
  }

  /**
   * Height in px the frame may take in the one-column layout: 45 % of the screen (at most 380 px) on a
   * phone, 32 % (at most 260 px) while a job ticket also needs the first screen, 52 % (at most 440 px)
   * on a medium width. A portrait frame on a 390 x 844 phone is then about 270 px wide.
   */
  private stageRoom(): number {
    const vh = globalThis.innerHeight || 800;
    const narrow = this.width > 0 && this.width < NARROW;
    if (!narrow) return Math.min(vh * 0.52, 440);
    const ticketOpen = this.store.value.dockDeliveries().some((d) => d.device_id === this.deviceId);
    return ticketOpen ? Math.min(vh * 0.32, 260) : Math.min(vh * 0.45, 380);
  }

  /**
   * The page scale: a square of the home's longest frame fills the stage, never above STAGE_MAX_UNIT
   * per slot unit; this frame is then drawn at its own outer width on that scale (one scale for every frame),
   * its long side never under the readable minimum share of that square (MIN_SLOT_SHARE).
   */
  private fitFrame(): void {
    const stage = this.observedStage as HTMLElement | undefined;
    const store = this.store.value;
    const entry = store.frame(this.deviceId);
    if (!stage || !entry) return;
    const longest = homeLongest(store.state.frames);
    const one = this.width < WIDE;
    const caption = (stage.querySelector(".caption") as HTMLElement | null)?.offsetHeight ?? 0;
    // one column: the frame gets a share of the screen's height, whatever the caption under it needs
    // (a Gen 1 caption with its report and recheck squeezed a portrait frame to 100 px wide)
    const room = one ? this.stageRoom() : Math.max(0, stage.clientHeight - caption);
    const fit = Math.min(stage.clientWidth * (one ? 0.86 : 0.84), room * (one ? 0.94 : 0.88), STAGE_MAX_UNIT * SLOT_UNITS);
    // the one scale, but a small frame next to a 31.5 in never shrinks under the readable minimum of the stage
    const perMm = slotScale(frameLook(entry.info), fit, longest);
    const w = Math.max(0, Math.floor(geometryOf(frameLook(entry.info)).w * perMm));
    if (w && Math.abs(w - this.frameWidth) >= 1) this.frameWidth = w;
  }

  /**
   * The drawn frame, its caption, the blocks after the stage in its column and the control bar: what moves when
   * the stage takes another frame. The held facts are left out, they fade in where they end up.
   */
  private stageBoxes(): Map<Element, DOMRect> {
    const stage = this.renderRoot.querySelector(".stage");
    const els = new Set([stage?.querySelector("af-frame"), stage?.querySelector(".caption"), this.renderRoot.querySelector(".control-dock")]);
    for (let n = stage?.nextElementSibling; n; n = n.nextElementSibling) els.add(n);
    return new Map([...els].filter((el): el is Element => !!el).map((el) => [el, el.getBoundingClientRect()]));
  }

  /**
   * The switch to another frame: the drawn frame grows or shrinks from its old box into the new one, the blocks
   * around it glide from where they stood (FLIP, transform only). Reduced motion: the new frame shows at once.
   */
  private morph(before: Map<Element, DOMRect>): void {
    if (prefersReducedMotion()) return;
    for (const [el, was] of before) {
      if (!el.isConnected) continue;
      const now = el.getBoundingClientRect();
      if (now.width < 1 || now.height < 1) continue;
      const frame = el.localName === "af-frame";
      const sx = frame ? was.width / now.width : 1;
      const sy = frame ? was.height / now.height : 1;
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) continue;
      const from = `${translatePx(dx, dy)} scale(${sx}, ${sy})`;
      play(el, [{ transform: from, transformOrigin: "0 0" }, { transform: "none", transformOrigin: "0 0" }], { duration: DUR.slow, easing: EASE.out });
    }
  }

  /** The held facts of the new frame fade in together. Reduced motion: they show at once. */
  private fadeFacts(): void {
    if (prefersReducedMotion()) return;
    for (const el of this.renderRoot.querySelectorAll(".wide .side > :not(.nav-row), .detail.one > :not(.top):not(.control-dock)")) {
      play(el, FADE_IN, { duration: DUR.base, easing: EASE.std });
    }
  }

  /** The frame turns into its new orientation: a quarter turn that settles, or a fade with reduced motion. */
  private async playTurn(to: string): Promise<void> {
    const frame = this.renderRoot.querySelector(".stage af-frame");
    if (!frame) return;
    if (prefersReducedMotion()) {
      await animate(frame, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base, easing: EASE.std });
      return;
    }
    const from = to === "landscape" ? -90 : 90;
    await animate(frame, [{ transform: `rotate(${from}deg) scale(${SCALE.select})` }, { transform: "none" }], { duration: DUR.sweep, easing: EASE.out });
  }

  /** Size or frame from af-frame-physical: saved at once, a failure says why. */
  private async savePhysical(patch: Parameters<Store["actions"]["updateFrame"]>[1]): Promise<void> {
    const store = this.store.value;
    try {
      await store.actions.updateFrame(this.deviceId, patch);
    } catch (err) {
      store.toast(t("frames.settings.failed", { reason: errorMessage(err) }), { tone: "red" });
    }
  }

  private async setOrientation(orientation: string): Promise<void> {
    const store = this.store.value;
    this.turning = true;
    try {
      await store.actions.updateFrame(this.deviceId, { orientation: orientation as "portrait" | "landscape" });
    } catch (err) {
      store.toast(t("frames.settings.failed", { reason: errorMessage(err) }), { tone: "red" });
    } finally {
      this.turning = false;
    }
  }

  /** `fresh: false` only signs the thumbnails anew and keeps the shown album on a failure. */
  private async loadAlbum(entry: FrameEntry, fresh = true): Promise<void> {
    const store = this.store.value;
    if (!offers(entry.info, "album_list")) return;
    if (store.state.appAuthFailed) {
      this.album = { status: "error", code: "app_auth_failed" };
      return;
    }
    const device = this.deviceId;
    try {
      const res = await store.actions.frameAlbum(device, fresh);
      if (device === this.deviceId) this.album = { status: "ready", entries: res.entries, capacity: res.capacity };
    } catch (err) {
      if (device === this.deviceId && fresh) this.album = { status: "error", code: err instanceof ApiError ? err.code : "unknown" };
    }
  }

  private retryAlbum(): void {
    const entry = this.store.value.frame(this.deviceId);
    if (!entry) return;
    this.album = { status: "loading" };
    void this.loadAlbum(entry);
  }

  private async command(command: "next" | "previous" | "restore" | "resume_schedule" | "recheck"): Promise<void> {
    this.busy = command;
    try {
      await this.store.value.actions.frameCommand(this.deviceId, command);
    } catch (err) {
      this.store.value.toast(t("frames.commandFailed", { reason: errorMessage(err) }), { tone: "red" });
    } finally {
      this.busy = "";
    }
  }

  private go(href: string): (e: MouseEvent) => void {
    return (e) => navClick(e, this, href);
  }

  private async onMenu(id: string, entry: FrameEntry): Promise<void> {
    const store = this.store.value;
    switch (id) {
      case "help":
        window.open(helpUrl("help.frame.more"), "_blank", "noopener,noreferrer");
        break;
      case "temporary":
        this.pickerTemporary = true;
        this.pickerOpen = true;
        break;
      case "rotation": {
        const rotation = rotationFor(this.deviceId, store.state.places, store.state.rotations);
        if (!rotation) break;
        try {
          await store.actions.setRotationEnabled(rotation.id, !rotation.enabled);
        } catch (err) {
          store.toast(t("frames.commandFailed", { reason: errorMessage(err) }), { tone: "red" });
        }
        break;
      }
      case "download":
        if (entry.current_url) {
          const a = document.createElement("a");
          a.href = entry.current_url;
          a.download = `${entry.current_title ?? entry.info.name}.jpg`;
          a.click();
        }
        break;
      case "crop": {
        const imageId = shownImageId(store.state.deliveries, entry.info.device_id);
        if (imageId) emit(this, "af-navigate", studioHref(this.basePath, imageId, { for: [entry.info.device_id], tool: "crop", return: "frame" }));
        break;
      }
      case "shows":
        this.showsOpen = true;
        break;
      case "settings":
        this.settingsOpen = true;
        break;
      case "delete":
        this.deleteOpen = true;
        break;
      default:
        break;
    }
  }

  /** The image the backend removes first: the lowest index in the frame's album (see ext.ts). */
  private oldestOnFrame(): (AlbumEntry & { proxied_thumb_url: string }) | undefined {
    if (this.album.status !== "ready") return undefined;
    return this.album.entries.reduce<(AlbumEntry & { proxied_thumb_url: string }) | undefined>((a, e) => (!a || e.image_index < a.image_index ? e : a), undefined);
  }

  private async confirmDelete(): Promise<void> {
    const store = this.store.value;
    this.deleting = true;
    try {
      await store.actions.deleteOnFrame(this.deviceId, "oldest");
      this.deleteOpen = false;
      store.toast(t("frames.delete.done"), { tone: "green" });
      this.retryAlbum();
    } catch (err) {
      store.toast(t("frames.delete.failed", { reason: errorMessage(err) }), { tone: "red" });
    } finally {
      this.deleting = false;
    }
  }

  /* ------------------------------------------------------------ pieces */

  /** Room, floor and label names from Home Assistant under the name; nothing without a room or a label. */
  private renderWhere(info: FrameEntry["info"]): TemplateResult | typeof nothing {
    const home = this.store.value.state.home;
    const area = home.areas.find((a) => a.area_id === info.area_id);
    const floor = area?.floor_id ? home.floors.find((f) => f.floor_id === area.floor_id) : undefined;
    const labels = (info.label_ids ?? []).map((id) => home.labels.find((l) => l.label_id === id)?.name).filter(Boolean);
    const where = area ? (floor ? t("frames.detail.where", { room: area.name, floor: floor.name }) : area.name) : "";
    const text = [where, ...labels].filter(Boolean).join(", ");
    return text ? html`<p class="where">${text}</p>` : nothing;
  }

  private renderSwitcher(): TemplateResult | typeof nothing {
    const store = this.store.value;
    const order = store.house().flat;
    if (order.length < 2) return nothing;
    // one scale for the minis: the home's longest frame is 36 px long, none under the readable minimum
    const longest = homeLongest(store.state.frames);
    const look = (f: FrameEntry): ReturnType<typeof frameLook> => frameLook(f.info);
    return html`<nav class="switcher no-scrollbar fade-x" aria-label=${t("frames.switcher")} @scroll=${(e: Event) => fadeEdges(e.currentTarget as HTMLElement)}>
      ${repeat(
        order,
        (f) => f.info.device_id,
        (f) => {
          const id = f.info.device_id;
          const href = `${this.basePath}/frames/${encodeURIComponent(id)}`;
          const orientation = orientationFor(f.info.mounting);
          const offline = f.status?.online === false;
          const moving = store.activeDelivery(id);
          const mark = offline ? "var(--af-danger)" : moving ? "var(--af-sending)" : "";
          return html`<af-tooltip text=${f.info.name}>
            <a class="mini ${orientation}" href=${href} aria-label=${f.info.name} aria-current=${id === this.deviceId ? "page" : "false"} @click=${this.go(href)}>
              <af-frame orientation=${orientation} gen=${look(f).gen} size=${look(f).size} color=${look(f).color} .scale=${slotScale(look(f), 36, longest)} src=${f.current_url ?? ""} avg-color=${f.avg_color ?? ""} state=${!f.status ? "loading" : offline ? "idle" : f.current_url ? "idle" : "empty"} .sweep=${false} .arrival=${arrivalFor(store.lastDelivery(id), f.confirm_stats, this.tick.now)}></af-frame>
              ${mark ? html`<i class="mark" style="--swatch:${mark}" aria-hidden="true"></i>` : nothing}
            </a>
          </af-tooltip>`;
        },
      )}
    </nav>`;
  }

  private renderBack(): TemplateResult {
    const href = `${this.basePath}/frames`;
    return html`<a class="back" href=${href} @click=${this.go(href)}><af-icon name="previous" size="18"></af-icon>${t("nav.frames")}</a>`;
  }

  /** The orientation and the places the frame hangs in, as one sentence (the default place is no Ort of the frame). */
  private hangsOf(info: FrameEntry["info"]): TemplateResult | string {
    const store = this.store.value;
    const places = namedPlacesOf(info.device_id, store.state.places);
    const onDefault = places.length === 0 && placesOf(info.device_id, store.state.places).length > 0;
    const how = t(`frames.orientation.${orientationFor(info.mounting)}`);
    const links = places.map((p, i) => {
      const href = `${this.basePath}/wall/${p.id}`;
      const sep = i === 0 ? "" : i === places.length - 1 ? ` ${t("frames.and")} ` : ", ";
      return html`${sep}<a class="inline-link" href=${href} @click=${this.go(href)}>${p.name}</a>`;
    });
    return places.length ? html`${t("frames.hangs", { how, n: places.length })} ${links}` : onDefault ? how : t("frames.hangs.none", { how });
  }

  /** One column: what does not fit above the picture, the assumed size note and the places, under it. */
  private renderHangs(info: FrameEntry["info"]): TemplateResult {
    // the note is plain text before the places: two inline boxes that share a wrapped line read as an overlap to the lab
    const note = sizeNote(info, homeLongest(this.store.value.state.frames));
    return html`<p class="below">${note ? `${note}. ` : nothing}<span class="hangs">${this.hangsOf(info)}</span></p>`;
  }

  private renderDev(entry: FrameEntry): TemplateResult {
    const store = this.store.value;
    const info = entry.info;
    // one column: two lines of meta above the picture (the status line, the one line summary), the rest under it
    const compact = this.width < WIDE;
    const note = sizeNote(info, homeLongest(store.state.frames));
    // a phone's toolbar names the frame already: the heading stays for screen readers only
    return html`<header class="dev">
      <h1 class=${this.size.value === "narrow" ? "sr-only" : ""}>${store.frameName(info.device_id)}</h1>
      ${this.renderWhere(info)}
      ${compact ? nothing : html`<p class="phys">${physicalSummary(info)}${note ? `. ${note}` : ""}</p>`}
      ${statusFacts(entry, info, this.tick.now)}
      ${compact
        ? html`<p class="about">${physicalSummary(info)} <af-help topic="help.frame.detail"></af-help></p>`
        : html`<p class="hangs">${this.hangsOf(info)} <af-help topic="help.frame.detail"></af-help></p>`}
    </header>`;
  }

  /** What a recheck costs: one request of the day's share and how many are left; used up, why it is disabled. */
  private recheckCost(): string {
    const store = this.store.value;
    const usage = store.state.usage;
    const left = Math.max(0, usage.share - usage.used_today);
    return store.budgetExhausted() ? budgetExhaustedText() : t("frames.recheck.cost", { left: formatNumber(left), share: formatNumber(usage.share) });
  }

  /** "Erneut prüfen" asks the cloud for the frame's status now: a real secondary button, disabled when the day's share is used up. */
  private renderRecheck(): TemplateResult {
    return html`<af-button class="recheck-btn" size="sm" variant="secondary" icon="rotate" ?disabled=${this.store.value.budgetExhausted()} ?loading=${this.busy === "recheck"} @click=${() => void this.command("recheck")}
      >${t("action.recheck")}</af-button
    ><af-help topic="help.frame.recheck" about=${t("action.recheck")}></af-help>`;
  }

  /** The battery block: the percent, what the forecast says, what it rests on, the history and where the figures come from. */
  private renderBattery(entry: FrameEntry): TemplateResult | typeof nothing {
    const info = entry.info;
    const reply = this.battery;
    const runtime = reply?.runtime;
    const battery = entry.status?.battery;
    if (!showsBattery(entry) || typeof battery !== "number" || !runtime || this.batteryKey.split("|")[0] !== this.deviceId) return nothing;
    const now = this.batteryAt;
    const tone = batteryLevel(battery);
    const note = chargeNote(runtime);
    const small = basis(runtime);
    const source = vendorSource(info.generation);
    const fs = this.store.value.state.sleep.frames.find((f) => f.device_id === info.device_id);
    const gain = fs && fs.skipped_7d > 0 ? batteryLine(fs, info.generation, new Date(now)) : null;
    const vendor = info.generation === 1 || info.generation === 2 ? t(`frames.bat.vendor${info.generation}`) : null;
    return html`<section class="sec battery" aria-label=${t("frames.bat.title")} data-number=${runtime.status === "estimate" || runtime.status === "lower_bound" ? "1" : nothing}>
      <div class="sec-head"><h2 class="section-heading">${t("frames.bat.detail")} <af-help topic="help.battery" about=${t("frames.bat.detail")}></af-help></h2></div>
      <div class="bat-figure">
        <span class="bat-pct ${tone === "ok" ? "" : tone}"><af-icon name=${batteryIcon(battery)} size="20"></af-icon>${formatPercent(battery)}</span>
        <p class="bat-head ${isSoon(runtime) ? "soon" : ""}">${isSoon(runtime) ? html`<i class="sq soon"></i>${t("frames.bat.soon")} ` : nothing}${batteryHeadline(runtime, info.generation, now)} <af-help topic="help.battery.states"></af-help></p>
        ${note ? html`<p class="bat-small">${note}</p>` : nothing}
        ${small ? html`<p class="bat-small">${small} <af-help topic="help.battery.source"></af-help></p>` : nothing}
      </div>
      <af-battery-chart .reply=${reply} .now=${now}></af-battery-chart>
      <af-battery-what-if .rows=${reply?.what_if ?? []} name=${info.name}></af-battery-what-if>
      ${gain ? html`<p class="bat-small">${gain}</p>` : nothing}
      <af-disclosure heading=${t("frames.bat.more")}>
        <div class="bat-more">
          ${vendor && source ? html`<p class="bat-small">${vendor} <a class="inline-link" href=${source} target="_blank" rel="noopener">${t("frames.bat.source")}</a> <af-help topic="help.battery.vendor"></af-help></p>` : nothing}
          ${info.generation === 1 ? html`<p class="bat-small">${t("frames.bat.charge1")} <a class="inline-link" href=${CHARGE_TIME_SOURCE} target="_blank" rel="noopener">${t("frames.bat.source")}</a></p>` : nothing}
          <p class="bat-small">${t("frames.bat.trigger")} <af-help topic="help.battery.trigger"></af-help></p>
        </div>
      </af-disclosure>
    </section>`;
  }

  /** the frame has not reported an image yet. The statement and the one primary action sit beside the frame. */
  private renderNever(entry: FrameEntry): TemplateResult | typeof nothing {
    if (!neverReported(entry) || entry.status?.online === false) return nothing;
    const info = entry.info;
    return html`<af-empty class="never" headline=${t("frames.noImage.title")} text=${t("frames.noImage.text", { frame: info.name })}>
      ${offers(info, "upload")
        ? html`<af-button
            variant="primary"
            icon="send"
            ?disabled=${this.store.value.budgetExhausted()}
            disabled-reason=${budgetExhaustedText()}
            @click=${() => {
              this.pickerTemporary = false;
              this.pickerOpen = true;
            }}
            >${t("frames.noImage.action")}</af-button
          >`
        : nothing}
    </af-empty>`;
  }

  private renderNotices(entry: FrameEntry): TemplateResult {
    const store = this.store.value;
    const info = entry.info;
    const status = entry.status;
    const rows: TemplateResult[] = [];
    if (status?.online === false) {
      rows.push(html`<af-notice tone="danger" text=${t("frames.notice.offline", { time: formatClock(status.observed_at) })} detail=${this.recheckCost()}>${this.renderRecheck()}<af-help topic="help.frame.offline"></af-help></af-notice>`);
    } else if (showsBattery(entry) && typeof status?.battery === "number" && batteryLevel(status.battery) !== "ok") {
      rows.push(html`<af-notice class="low-battery" tone=${batteryLevel(status.battery) === "low" ? "danger" : "warning"} text=${t("frames.notice.lowBattery", { name: info.name })}></af-notice>`);
    }
    if (entry.temporary) {
      const back = entry.temporary.restores_title
        ? t("frames.notice.temporary", { time: formatClock(entry.temporary.until), title: entry.temporary.restores_title })
        : t("frames.notice.temporaryNoTitle", { time: formatClock(entry.temporary.until) });
      rows.push(html`<af-notice class="temporary" tone="neutral" text=${back}>
        <af-button size="sm" variant="secondary" ?loading=${this.busy === "restore"} @click=${() => void this.command("restore")}>${t("frames.notice.restore")}</af-button>
        <af-help topic="help.send.temporary" about=${t("term.temporary")}></af-help>
      </af-notice>`);
    }
    if (entry.schedule_paused) {
      rows.push(html`<af-notice class="schedule-paused" tone="neutral" text=${t("frames.notice.schedulePaused", { time: formatClock(entry.schedule_paused.until) })}>
        ${store.state.isAdmin ? html`<af-button size="sm" variant="secondary" ?loading=${this.busy === "resume_schedule"} @click=${() => void this.command("resume_schedule")}>${t("frames.notice.resumeSchedule")}</af-button>` : nothing}
        <af-help topic="help.schedules.paused"></af-help>
      </af-notice>`);
    }
    // a lagging report on a frame that answers (an offline frame has its own notice and recheck)
    if (status?.reported && entry.reported_may_lag && status.online !== false) {
      rows.push(html`<af-notice tone="neutral" text=${t("frame.mayLag.text")} detail=${this.recheckCost()}>${this.renderRecheck()}<af-help topic="help.frame.mayLag"></af-help></af-notice>`);
    }
    const tickets = store.dockDeliveries().filter((d) => d.device_id === info.device_id);
    // the most urgent delivery in full, the rest behind the page's one expand control (af-disclosure)
    const ranked = [...tickets].sort((a, b) => urgency(b) - urgency(a));
    const ticket = (d: DeliveryEntry): TemplateResult => html`<af-ticket flat no-frame .delivery=${d}></af-ticket><af-help text topic=${deliveryHelp(d.phase, d.error)}></af-help>`;
    const rest = ranked.slice(1);
    return html`<div class="notices flow" aria-live="polite">${rows}${ranked[0] ? ticket(ranked[0]) : nothing}${rest.length > 0
        ? html`<af-disclosure class="more-jobs" heading=${t("frames.moreJobs", { n: rest.length })}
            ><div class="more-jobs-list flow">${repeat(rest, (d) => d.id, ticket)}</div></af-disclosure
          >`
        : nothing}</div>`;
  }

  /** Where an untitled picture came from; it links to the picture's protected copy in the library. */
  private renderSource(entry: FrameEntry): TemplateResult | string {
    if (!entry.status?.reported && !entry.current_url) return t("frame.noImage");
    const copy = libraryCopyHref(this.basePath, entry);
    return copy ? html`<a class="inline-link" href=${copy} @click=${this.go(copy)}>${t("frames.appImage")}</a>` : t("frames.appImage");
  }

  private renderStage(entry: FrameEntry, picture: string | null): TemplateResult {
    const store = this.store.value;
    const info = entry.info;
    const status = entry.status;
    const imageState = !status ? "loading" : status.online === false ? "offline" : entry.current_url ? "idle" : "empty";
    // no progress bar under the frame here: the job ticket beside it shows the delivery with its phases
    return html`<div class="stage">
        <af-frame
          shadow
          style=${this.frameWidth ? `--frame-w:${this.frameWidth}px` : ""}
          orientation=${orientationFor(info.mounting)}
          gen=${frameLook(info).gen}
          size=${frameLook(info).size}
          color=${frameLook(info).color}
          src=${entry.current_url ?? ""}
          avg-color=${entry.avg_color ?? ""}
          alt=${picture ?? ""}
          .mat=${this.previewMat ?? info.mat_percent}
          state=${imageState}
          .arrival=${arrivalFor(store.lastDelivery(info.device_id), entry.confirm_stats, this.tick.now)}
        ></af-frame>
      <div class="caption">
        ${picture
          ? html`<p class="picture">${picture}</p>`
          : neverReported(entry) && status?.online !== false
            ? nothing
            : html`<p class="source">${this.renderSource(entry)}</p>`}
        ${status?.reported && entry.reported_may_lag
          ? nothing
          : status?.reported?.shown_since
          ? html`<div class="meta">${t("frame.showingSince", { time: formatClock(status.reported.shown_since) })}</div>`
          : status?.reported
            ? html`<div class="meta">${t("phase.shown.label")}</div>`
            : nothing}
        ${store.state.isAdmin
          ? html`<div class="flip">
              <span>${t("frames.flip.ask")}</span>
              <af-button class="flip-btn" size="sm" variant="quiet" icon="rotate" ?loading=${this.flipping} aria-label=${t("frames.flip.label", { name: info.name })} @click=${() => void this.flip()}
                >${t("frames.flip")}</af-button
              >
            </div>`
          : nothing}
      </div>
      </div>`;
  }

  private renderControl(entry: FrameEntry, items: MenuItem[]): TemplateResult | typeof nothing {
    const info = entry.info;
    const canPick = offers(info, "upload");
    const canStep = offers(info, "next_previous");
    if (!canPick && !canStep && items.length === 0) return nothing;
    const offline = entry.status?.online === false;
    const pos = this.album.status === "ready" ? albumPosition(this.album.entries) : null;
    // while the list loads the position keeps its place, so the bar does not grow under the pointer.
    // shortcut: a list that fails or has no current picture gives the place back (one move), fine while that is rare
    const held = !pos && this.album.status === "loading" && offers(info, "album_list") && !this.store.value.state.appAuthFailed;
    const budget = this.store.value.budgetExhausted();
    const parts: TemplateResult[] = [];
    // the never-reported state carries the one send button beside the frame
    if (canPick && !(neverReported(entry) && !offline)) {
      parts.push(html`<af-button
        class="pick"
        variant="primary"
        icon="library"
        ?disabled=${budget}
        disabled-reason=${budgetExhaustedText()}
        @click=${() => {
          this.pickerTemporary = false;
          this.pickerOpen = true;
        }}
        >${t(this.width > 0 && this.width < NARROW ? "frames.control.pickShort" : "frame.pickImage")}</af-button
      >`);
    }
    if (canStep) {
      const off = offline || this.busy !== "";
      parts.push(html`${parts.length ? html`<span class="sep"></span>` : nothing}
        <af-icon-button icon="previous" label=${t("frames.previous")} ?disabled=${off} @click=${() => void this.command("previous")}></af-icon-button>
        ${pos
          ? html`<span class="pos" aria-live="polite">${t(this.width < NARROW ? "frames.control.positionShort" : "frames.control.position", { n: formatNumber(pos.n), of: formatNumber(pos.of) })}</span>`
          : held
            ? html`<span class="pos pending" aria-hidden="true">${t(this.width < NARROW ? "frames.control.positionShort" : "frames.control.position", { n: formatNumber(1), of: formatNumber(1) })}</span>`
            : nothing}
        <af-icon-button icon="next" label=${t("frames.next")} ?disabled=${off} @click=${() => void this.command("next")}></af-icon-button>
        <af-help topic="help.frame.nextPrevious"></af-help>`);
    }
    if (items.length) {
      parts.push(html`${parts.length ? html`<span class="sep"></span>` : nothing}
        <af-menu .items=${items} label=${t("action.more")} placement="top-end" @af-select=${(e: CustomEvent<{ id: string }>) => void this.onMenu(e.detail.id, entry)}>
          <af-icon-button slot="trigger" icon="more" label=${t("action.more")}></af-icon-button>
        </af-menu>`);
    }
    if (parts.length === 0) return nothing;
    return html`<div class="control-dock"><div class="control" role="toolbar" aria-label=${t("frames.control", { name: info.name })}>${parts}</div></div>`;
  }

  private renderSections(entry: FrameEntry, history: DeliveryEntry[], running: boolean): TemplateResult {
    const store = this.store.value;
    const info = entry.info;
    const isAdmin = store.state.isAdmin;
    const orientation = orientationFor(info.mounting);
    const look = frameLook(info);
    const requests = store.state.usage.by_device?.[info.device_id];
    const status = entry.status;
    const activityHref = `${this.basePath}/activity/${info.device_id}`;
    const never = neverReported(entry);
    // the slot sentence belongs to the album section and says the album is empty, so only when it is
    const albumSlots =
      never && this.album.status === "ready" && this.album.entries.length === 0
        ? html`<af-empty class="slots" tier="section" headline=${t("frames.noImage.slots", { max: formatNumber(this.album.capacity) })}></af-empty>`
        : nothing;
    return html`
      <af-frame-shows device-id=${this.deviceId} base-path=${this.basePath} .frameAlbumCount=${this.album.status === "ready" ? this.album.entries.length : null} @af-edit=${() => (this.showsOpen = true)}></af-frame-shows>
      ${offers(info, "album_list")
        ? html`<section class="sec">
            <af-frame-album
              .load=${this.album}
              orientation=${orientation}
              ?gen1=${info.capabilities.upload_joins_rotation === "unsupported"}
              ?admin=${isAdmin}
              settings-href=${this.basePath}/settings
              @af-retry=${() => this.retryAlbum()}
            ></af-frame-album>
            ${albumSlots}
          </section>`
        : nothing}
      <section class="sec">
        <div class="sec-head">
          <h2 class="section-heading">${t("frames.history")} <af-help topic="help.frame.history" about=${t("frames.history")}></af-help></h2>
          ${history.length || running ? html`<af-button class="more-link" variant="link" href=${activityHref} @click=${this.go(activityHref)}>${t("frames.showAll")}</af-button>` : nothing}
        </div>
        ${history.length
          ? html`<div class="rows">${repeat(history, (d) => d.id, (d) => html`<af-activity-row compact .delivery=${d}></af-activity-row>`)}</div>`
          : html`<af-empty tier="section" headline=${running ? t("frames.history.onTicket") : never ? t("frames.noImage.history", { frame: info.name }) : t("frames.history.empty")}></af-empty>`}
      </section>
      <section class="sec physical">
        <div class="sec-head"><h2 class="section-heading">${t("frames.physical.title")} <af-help topic="help.frame.size" about=${t("frames.physical.title")}></af-help></h2></div>
        <af-frame-physical
          .info=${info}
          ?readonly=${!isAdmin}
          @af-patch=${(e: CustomEvent<Parameters<Store["actions"]["updateFrame"]>[1]>) => void this.savePhysical(e.detail)}
        ></af-frame-physical>
      </section>
      ${isAdmin
        ? html`<section class="sec">
            <div class="sec-head"><h2 class="section-heading">${t("frames.orientation")} <af-help topic="help.frame.orientation" about=${t("frames.orientation")}></af-help></h2></div>
              <div class="orient-row orient">
                <af-segmented
                  label=${t("frames.orientation")}
                  aria-busy=${String(this.turning)}
                  .options=${orientationOptions()}
                  value=${orientation}
                  @af-change=${(e: CustomEvent<string>) => void this.setOrientation(e.detail)}
                ></af-segmented>
                <p class="orient-help">${t("frames.orientation.helper")}</p>
              </div>
          </section>`
        : nothing}
      <!-- the device data is a section of its own: the disclosure's hairline is its divider -->
      <af-disclosure class="sec-row data-disclosure" variant="row" heading=${t("frames.data.title")}>
        <div class="data">
          <dl>
            <dt>${t("frames.data.model")}</dt><dd>${info.model}</dd>
            ${info.generation ? html`<dt>${t("frames.data.generation")}</dt><dd>${info.generation}</dd>` : nothing}
            ${offers(info, "firmware") && (status?.firmware ?? info.firmware) ? html`<dt>${t("frames.data.firmware")}</dt><dd>${status?.firmware ?? info.firmware}</dd>` : nothing}
            <dt>${t("frames.data.resolution")}</dt><dd>${resolutionFor(info.mounting)}</dd>
            <dt>${t("frames.data.mounting")}</dt><dd>${t("frames.data.mountingValue", { orientation: t(`frames.orientation.${orientation}`), degrees: info.mounting })}</dd>
            <dt>${t("frames.size")}</dt><dd>${sizeLabel(look.size)}${info.size_class_set ? "" : `, ${t("frames.sizeAssumedShort")}`}</dd>
            <dt>${t("frames.frame")}</dt><dd>${colorLabel(look.gen, look.color)}</dd>
            <dt>${t("frames.data.mat")}</dt><dd>${formatPercent(info.mat_percent)}</dd>
            ${typeof requests === "number" ? html`<dt>${t("frames.data.requests")}</dt><dd>${formatNumber(requests)}</dd>` : nothing}
            <dt>${t("frames.data.id")}</dt>
            <dd class="id">${info.device_id}
              <af-icon-button size="sm" icon="copy" label=${t("action.copy")} @click=${async () => {
                const ok = await copyText(info.device_id);
                store.toast(ok ? t("frames.data.copied") : t("activity.copyFailed"), { tone: ok ? "green" : "red" });
              }}></af-icon-button>
            </dd>
          </dl>
          <af-button class="more-link" variant="link" trailing-icon="external" href="/config/integrations/integration/artframe_studio" @click=${this.go("/config/integrations/integration/artframe_studio")}
            >${t("frames.data.openHa")}</af-button
          >
          <p class="bat-small"><af-help text topic="help.frame.deviceData" about=${t("frames.data.title")}></af-help> <af-help text topic="help.automation.entities">${t("frames.data.entities")}</af-help></p>
        </div>
      </af-disclosure>`;
  }

  override render(): TemplateResult | typeof nothing {
    const store = this.store.value;
    const entry = store.frame(this.deviceId);
    if (!entry) {
      return html`<af-empty headline=${t("frames.missing.title")} text=${t("frames.missing.text")}>
        <af-button variant="primary" @click=${() => emit(this, "af-navigate", `${this.basePath}/frames`)}>${t("frames.missing.back")}</af-button>
      </af-empty>`;
    }
    const info = entry.info;
    const isAdmin = store.state.isAdmin;
    const rotation = rotationFor(info.device_id, store.state.places, store.state.rotations);
    const running = store.dockDeliveries().some((d) => d.device_id === info.device_id && !FINAL_PHASES.has(d.phase));
    const sections = (): TemplateResult | typeof nothing =>
      this.settled ? this.renderSections(entry, historyFor(store.state.deliveries, info.device_id, HISTORY_ROWS), running) : nothing;
    const gallery = this.album.status === "ready" ? this.album.entries.find((e) => e.on_frame)?.title : null;
    const picture = entry.current_title ?? (offers(info, "gallery_titles") ? gallery : null) ?? null;
    const gate = deleteGate(info, isAdmin, store.state.appAuthFailed);
    const oldest = this.deleteOpen ? this.oldestOnFrame() : undefined;

    const items: MenuItem[] = [];
    if (offers(info, "upload")) items.push({ id: "temporary", label: t("frames.menu.temporary"), icon: "timer" });
    if (rotation) items.push({ id: "rotation", label: rotation.enabled ? t("frames.menu.pause") : t("frames.menu.resume"), icon: rotation.enabled ? "pause" : "play" });
    if (shownImageId(store.state.deliveries, info.device_id)) items.push({ id: "crop", label: t("frames.menu.crop"), icon: "edit" });
    if (entry.current_url) items.push({ id: "download", label: t("frames.menu.download"), icon: "download" });
    if (isAdmin) items.push({ id: "shows", label: t("shows.menu"), icon: "schedules" });
    if (isAdmin) items.push({ id: "settings", label: t("frames.menu.settings"), icon: "settings" });
    if (gate.available) items.push({ id: "delete", label: t("frames.menu.delete"), icon: "trash", destructive: true });
    if (items.length) items.push({ id: "help", label: t("frames.menu.help"), icon: "question" });

    const wide = this.width >= WIDE;

    // a narrow panel has the back chevron in the toolbar: the row keeps only the switcher, if any
    const switcher = this.renderSwitcher();
    const backInToolbar = this.size.value === "narrow";
    const navRow = backInToolbar && switcher === nothing ? nothing : html`<div class="nav-row">${backInToolbar ? nothing : this.renderBack()}${switcher}</div>`;
    const page = wide
      ? html`<div class="detail wide surround ${this.holding ? "holding" : ""}">
          <section class="stage-col">
            <div class="nav-row">${this.renderBack()}</div>
            ${this.renderStage(entry, picture)}
            ${this.renderControl(entry, items)}
          </section>
          <section class="side">
            <div class="nav-row">${this.renderSwitcher()}</div>
            ${this.renderDev(entry)}
            ${this.renderNever(entry)}
            ${this.renderNotices(entry)}
            ${this.renderBattery(entry)}
            ${sections()}
          </section>
        </div>`
      : html`<div class="detail one ${this.holding ? "holding" : ""}">
          <div class="top surround">
            ${navRow}
            ${this.renderDev(entry)}
            ${this.renderStage(entry, picture)}
            ${this.renderHangs(entry.info)}
          </div>
          ${this.renderNever(entry)}
          ${this.renderNotices(entry)}
          ${this.renderBattery(entry)}
          ${this.renderControl(entry, items)}
          <div class="body">${sections()}</div>
        </div>`;

    return html`${page}
      ${isAdmin
        ? html`<af-shows-editor
            device-id=${this.deviceId}
            base-path=${this.basePath}
            .frameAlbumCount=${this.album.status === "ready" ? this.album.entries.length : null}
            ?open=${this.showsOpen}
            @af-close=${() => (this.showsOpen = false)}
            @af-navigate=${() => (this.showsOpen = false)}
          ></af-shows-editor>`
        : nothing}
      <af-frame-picker device-id=${this.deviceId} ?open=${this.pickerOpen} ?temporary=${this.pickerTemporary} @af-close=${() => (this.pickerOpen = false)}></af-frame-picker>
      ${isAdmin
        ? html`<af-frame-settings
            device-id=${this.deviceId}
            ?open=${this.settingsOpen}
            @af-close=${() => {
              this.settingsOpen = false;
              this.previewMat = null;
            }}
            @af-preview=${(e: CustomEvent<{ mat: number } | null>) => (this.previewMat = e.detail?.mat ?? null)}
          ></af-frame-settings>`
        : nothing}
      <af-confirm
        ?open=${this.deleteOpen}
        ?busy=${this.deleting}
        heading=${t("frames.delete.title", { frame: info.name })}
        text=${t("frames.delete.text")}
        confirm-label=${t("frames.delete.confirm")}
        @af-cancel=${() => (this.deleteOpen = false)}
        @af-confirm=${() => void this.confirmDelete()}
      >
        <af-help text topic="help.frame.deleteOldest"></af-help>
        ${oldest
          ? html`<div class="doomed">
              <af-image src=${oldest.proxied_thumb_url} alt="" eager></af-image>
              <div class="doomed-text">
                <div class="doomed-title">${oldest.title ?? t("common.untitled")}</div>
                <div class="doomed-saved"><af-icon name="check" size="16"></af-icon>${t("frames.delete.saved")}</div>
              </div>
            </div>`
          : nothing}
      </af-confirm>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-frame-detail": AfFrameDetail;
  }
}
