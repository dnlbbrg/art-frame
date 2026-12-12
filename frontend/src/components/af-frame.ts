import { html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, query, state } from "lit/decorators.js";
import { customElement } from "../define";
import { styleMap } from "lit/directives/style-map.js";
import { keyed } from "lit/directives/keyed.js";
import { FINAL_PHASES } from "../api/contract";
import type { Arrival } from "../data/delivery";
import { AfElement, baseStyles, shimmerStyles } from "../styles/base";
import { animate, DUR, EASE, OPACITY, prefersReducedMotion } from "../styles/motion";
import { frameMatStyles } from "./af-frame-mat-styles";
import { frameMouldingStyles } from "./af-frame-moulding-styles";
import "./af-icon";
import "./af-image";
import { colorsFor, DEFAULT_SIZE, FACTORY_COLOR, frameGeometry, type FrameColor, type FrameGen, type FrameGeometry, type SizeClass } from "../data/frame-specs";

export type FrameImageState = "idle" | "loading" | "empty" | "offline";

/** The band of a delivery in flight: `p` is where it is drawn, `target` where the phase wants it. */
interface Band {
  id: string;
  src: string;
  avgColor: string;
  p: number;
  target: number;
  armed: boolean;
  end: "finish" | "retract" | null;
  /** Reduced motion at the start: no moving band. */
  still: boolean;
  /** The frame's own `src` when the band started: a different one later is the picture the delivery brought. */
  was: string;
}

/** The e-paper refresh: one dip to this brightness and back, never a bright flash. */
const DIP = 0.72;

/**
 * The frame as an object, true to the real device: the outer frame in its real
 * colour with mitred bars lit from above, Gen 1 the white mat board, Gen 2 the stepped bevel, and the
 * picture in the window. `scale` (px per mm) sizes the host from the outer millimetres, so every frame a
 * view draws with the same scale keeps its real size relation; 0 fills `--af-frame-w`. A new `src` is
 * decoded first, then cross-faded over the old one (no dip to blank) and followed by one press-bar sweep
 * along the lower edge of the screen. `hairline` draws a progress bar in the phase colour on a faint track of
 * that colour under the frame, never on the picture, while a delivery is in flight (the picture stays what the frame
 * reported).
 */
@customElement("af-frame")
export class AfFrame extends AfElement {
  static override styles = [
    baseStyles,
    shimmerStyles,
    frameMouldingStyles,
    frameMatStyles,
  ];

  @property() src = "";
  @property({ attribute: "avg-color" }) avgColor = "";
  @property() alt = "";
  @property({ attribute: false }) focal: [number, number] = [0.5, 0.5];
  @property({ reflect: true }) orientation: "portrait" | "landscape" = "portrait";
  /** Generation (`FrameInfo.generation`): 1 draws the mat board, 2 the stepped bevel. */
  @property({ type: Number, reflect: true }) gen: FrameGen = 2;
  /** Size class in inches (`FrameInfo.size_class`). */
  @property({ reflect: true }) size: SizeClass = DEFAULT_SIZE;
  /** The frame around the panel (`FrameInfo.frame_color`); empty is the factory frame of `gen`. */
  @property({ reflect: true }) color: FrameColor | "" = "";
  /** Px per mm: the host is the outer width in mm times this. 0 fills `--af-frame-w`. */
  @property({ type: Number }) scale = 0;
  /** How the picture sits on the screen: fill and crop, or the whole picture (the picker's preview). */
  @property({ reflect: true }) fit: "cover" | "contain" = "cover";
  /** Digital mat (a white border inside the picture) as a percent of the shorter window side. */
  @property({ type: Number }) mat = 0;
  @property({ attribute: "mat-color" }) matColor = "";
  @property({ reflect: true }) state: FrameImageState = "idle";
  /** Hanging on a wall photo: drop shadow. */
  /** Offline without the chip over the picture (the wall marks it on the bezel corner); the grey filter stays. */
  @property({ type: Boolean, attribute: "no-chip" }) noChip = false;
  @property({ type: Boolean, reflect: true }) shadow = false;
  @property({ type: Boolean, reflect: true }) selected = false;
  @property({ type: Boolean, reflect: true }) interactive = false;
  /** Colour of the in-flight hairline (a CSS colour); empty hides it. */
  @property() hairline = "";
  /** 0..1 fill of the hairline. */
  @property({ type: Number, attribute: "hairline-fill" }) hairlineFill = 1;
  /** The newest delivery to this frame (`arrivalFor`): while it is in flight its picture is painted over the current one. */
  @property({ attribute: false }) arrival: Arrival | null = null;
  /** Run the press-bar sweep after a new image replaced the old one (not for changes made elsewhere). */
  @property({ type: Boolean }) sweep = true;

  /** The picture currently settled in the frame; lags behind `src` until the new one is decoded. */
  @state() private shown = "";
  @state() private incoming = "";
  @query(".incoming") private incomingEl?: HTMLElement;
  @query(".sweep") private sweepEl?: HTMLElement;
  private token = 0;
  /** The band of the delivery in flight, or null. */
  @state() private band: Band | null = null;
  @query(".screen") private screenEl?: HTMLElement;
  @query(".arrival") private arrivalEl?: HTMLElement;
  @query(".arrival .reveal") private revealEl?: HTMLElement;
  /** The next swap to a new picture skips the sweep: the dip already marked the arrival. */
  private skipSweep = false;

  /** The geometry this frame is drawn with, in mm as it hangs. */
  get geometry(): FrameGeometry {
    return frameGeometry(this.gen === 1 ? 1 : 2, this.size, this.orientation, this.resolvedColor);
  }

  private get resolvedColor(): FrameColor {
    const gen = this.gen === 1 ? 1 : 2;
    return this.color && colorsFor(gen).includes(this.color) ? this.color : FACTORY_COLOR[gen];
  }

  /** The drawing's custom properties and, drawn to scale, its width: bound to .frame in render(). */
  private vars: Record<string, string> = {};

  protected override willUpdate(changed: PropertyValues<this>): void {
    const g = this.geometry;
    const pct = (v: number, of: number): string => `${((v / of) * 100).toFixed(3)}%`;
    const c = this.resolvedColor;
    const vars: Record<string, string> = {};
    const set = (name: string, value: string): void => {
      vars[name] = value;
    };
    set("--_W", String(g.w));
    set("--_H", String(g.h));
    // the face in container units of the outer width, never thinner than one pixel
    // one millimetre of the real frame, for the children of .frame (cqw resolves where it is used)
    set("--_mm", `calc(100cqw / ${g.w})`);
    set("--_f", `max(var(--af-bezel-edge-w), ${((g.face / g.w) * 100).toFixed(3)}cqw)`);
    set("--_wl", pct((g.w - g.windowW) / 2, g.w));
    set("--_wt", pct((g.h - g.windowH) / 2, g.h));
    set("--_ww", pct(g.windowW, g.w));
    set("--_wh", pct(g.windowH, g.h));
    set("--_face", `var(--af-frame-${c})`);
    set("--_hi", `var(--af-frame-${c}-hi)`);
    set("--_lo", `var(--af-frame-${c}-lo)`);
    if (this.scale > 0) set("width", `${(g.w * this.scale).toFixed(2)}px`);
    this.toggleAttribute("scaled", this.scale > 0);
    // mat width is a percent of the shorter window side, in container units of the outer width
    set("--_mat", `${((this.mat * Math.min(g.windowW, g.windowH)) / g.w).toFixed(3)}cqw`);
    set("--mat-color", this.matColor || "var(--af-mat)");
    set("--hairline", this.hairline || "transparent");
    set("--hairline-fill", String(this.hairlineFill));
    this.vars = vars;
    if (changed.has("src")) void this.swap(this.src);
    if (changed.has("arrival")) void this.onArrival(this.arrival);
  }

  private onArrival(a: Arrival | null): Promise<void> {
    const b = this.band;
    if (a && !FINAL_PHASES.has(a.phase)) {
      if (b && b.id === a.id) {
        if (b.end) return Promise.resolve();
        b.target = Math.max(b.target, a.progress);
        this.dataset.incoming = a.phase;
        if (b.armed) this.setBand({ ...b, p: b.target });
        return Promise.resolve();
      }
      return this.start(a);
    }
    if (!b || b.end || (a && a.id !== b.id)) return Promise.resolve();
    return this.end(a && (a.phase === "shown" || a.phase === "replaced") ? "finish" : "retract", a?.phase ?? "cancelled");
  }

  private setBand(b: Band | null): void {
    this.band = b;
    if (!b) delete this.dataset.incoming;
  }

  /** A new delivery (or a newer one replacing the old): the band starts at the top with its own picture. */
  private async start(a: Arrival): Promise<void> {
    const b: Band = { id: a.id, src: a.src, avgColor: a.avgColor, p: 0, target: a.progress, armed: false, end: null, still: prefersReducedMotion(), was: this.src };
    this.skipSweep = false;
    this.dataset.incoming = a.phase;
    this.setBand(b);
    await this.updateComplete;
    // one painted frame at 0 first, so the band travels from the top instead of appearing in place
    if (typeof requestAnimationFrame === "function") await new Promise<void>((r) => requestAnimationFrame(() => r()));
    if (this.band?.id !== b.id) return;
    const cur = this.band;
    cur.armed = true;
    this.setBand({ ...cur, p: cur.target });
  }

  /** Finish (shown: the band completes, one dark dip, the new picture is the current one) or retract (nothing changed). */
  private async end(kind: "finish" | "retract", phase: string): Promise<void> {
    const b = this.band;
    if (!b) return;
    b.end = kind;
    this.dataset.incoming = phase;
    const done = (): boolean => this.band?.id === b.id;
    if (b.still) {
      // reduced motion: a 150 ms cross-fade, no movement and no dip
      this.setBand({ ...b });
      await this.updateComplete;
      const layer = kind === "finish" ? this.revealEl : this.arrivalEl;
      if (layer) await animate(layer, kind === "finish" ? [{ opacity: OPACITY.dimStale }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: DUR.exit, easing: EASE.std });
    } else {
      this.setBand({ ...b, p: kind === "finish" ? 1 : 0 });
      await new Promise<void>((r) => setTimeout(r, DUR.slow));
    }
    if (!done()) return;
    if (kind === "retract") {
      this.setBand(null);
      return;
    }
    // the picture under the band is now the new one: swapped while the band covers it, so nothing shows
    this.token++;
    this.shown = b.src;
    this.incoming = "";
    this.skipSweep = true;
    this.setBand(null);
    await this.updateComplete;
    if (!b.still && this.screenEl) await animate(this.screenEl, [{ filter: "brightness(1)" }, { filter: `brightness(${DIP})`, offset: 0.4 }, { filter: "brightness(1)" }], { duration: DUR.slow, easing: EASE.out, fill: "none" });
    // the frame's own picture of the new image lands later: it takes over without a second sweep
    if (this.src && this.src !== b.was) void this.swap(this.src);
  }

  private async swap(next: string): Promise<void> {
    const run = ++this.token;
    if (!next) {
      this.shown = "";
      this.incoming = "";
      return;
    }
    if (!this.shown) {
      this.shown = next;
      return;
    }
    if (next === this.shown) return;
    // decode first so the cross-fade never shows a half-loaded picture
    try {
      const img = new Image();
      img.src = next;
      await img.decode();
    } catch {
      /* show it anyway, the image element reports the error itself */
    }
    if (run !== this.token) return;
    this.incoming = next;
    await this.updateComplete;
    const el = this.incomingEl;
    if (el) await animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: prefersReducedMotion() ? DUR.base : DUR.image, easing: EASE.std });
    if (run !== this.token) return;
    this.shown = next;
    this.incoming = "";
    await this.updateComplete;
    const skip = this.skipSweep || !!this.band;
    this.skipSweep = false;
    if (this.sweep && !skip) await this.playSweep();
  }

  /** The one crafted moment: a red rule draws along the lower edge, then fades. */
  private async playSweep(): Promise<void> {
    const el = this.sweepEl;
    if (!el) return;
    if (prefersReducedMotion()) {
      await animate(el, [{ opacity: 1, transform: "scaleX(1)" }, { opacity: 1, transform: "scaleX(1)", offset: 0.85 }, { opacity: 0, transform: "scaleX(1)" }], {
        duration: DUR.sweep * 2,
        easing: EASE.linear,
      });
    } else {
      await animate(
        el,
        [
          { transform: "scaleX(0)", opacity: 1 },
          { transform: "scaleX(1)", opacity: 1, offset: 0.7 },
          { transform: "scaleX(1)", opacity: 0 },
        ],
        { duration: DUR.sweep, easing: EASE.out },
      );
    }
    el.style.opacity = "0";
  }

  override render(): TemplateResult {
    const hasMat = this.mat > 0;
    const body =
      this.state === "loading"
        ? html`<div class="skeleton shimmer" aria-hidden="true"></div>`
        : (this.state === "empty" && !this.shown) || (!this.shown && !this.incoming && !this.src)
          ? html`<div class="empty" aria-hidden="true"></div>`
          : html`<div class="layer">
                <af-image src=${this.shown} alt=${this.alt} avg-color=${this.avgColor} .focal=${this.focal} fit=${this.fit} eager></af-image>
              </div>
              ${this.incoming
                ? html`<div class="layer incoming"><af-image src=${this.incoming} alt=${this.alt} .focal=${this.focal} fit=${this.fit} eager></af-image></div>`
                : nothing}`;
    const g = this.geometry;
    return html`<div class="frame ${g.board ? "has-board" : ""} ${g.stepped ? "stepped" : ""} ${this.resolvedColor === "other" ? "other" : ""}" part="frame" style=${styleMap(this.vars)}>
      ${this.shadow && this.resolvedColor !== "other" ? html`<i class="cast" aria-hidden="true"></i>` : nothing}
      <i class="bar t"></i><i class="bar r"></i><i class="bar b"></i><i class="bar l"></i>
      ${g.board ? html`<i class="board"></i>` : nothing}
      <div class="screen">
        <div class="mat ${hasMat ? "has-mat" : ""}">${body}</div>
        ${this.state === "offline" && !this.noChip ? html`<span class="chip" aria-hidden="true"><af-icon name="offline"></af-icon></span>` : nothing}
        ${this.renderArrival(hasMat)}
        <div class="sweep" aria-hidden="true"></div>
      </div>
    </div>
    ${this.hairline ? html`<div class="hairline" style=${styleMap({ "--hairline": this.vars["--hairline"] ?? "", "--hairline-fill": this.hairlineFillNow() })} aria-hidden="true"></div>` : this.stillLine()}`;
  }

  /** One progress signal: while a band is in flight the hairline follows the band (it only rises), else the view's own fill. */
  private hairlineFillNow(): string {
    const b = this.band;
    return b && !b.end ? String(b.target) : (this.vars["--hairline-fill"] ?? "1");
  }

  /** Reduced motion has no moving band: the progress shows as the line under the frame instead. */
  private stillLine(): TemplateResult | typeof nothing {
    const b = this.band;
    if (!b?.still || b.end) return nothing;
    return html`<div class="hairline" style=${styleMap({ "--hairline": "var(--af-in-flight)", "--hairline-fill": String(b.target) })} aria-hidden="true"></div>`;
  }

  private renderArrival(hasMat: boolean): unknown {
    const b = this.band;
    if (!b) return nothing;
    // shortcut: the thumb has no focal point of its own, it is cropped with the current picture's, upgrade when the delivery carries one
    return keyed(
      b.id,
      html`<div class="arrival ${b.still ? "still" : ""} ${b.end ? "leaving" : ""}" style=${styleMap({ "--_p": String(b.p) })} aria-hidden="true">
        <div class="reveal"><div class="pic"><div class="mat ${hasMat ? "has-mat" : ""}"><div class="layer"><af-image src=${b.src} avg-color=${b.avgColor} .focal=${this.focal} fit=${this.fit} eager></af-image></div></div></div></div>
        <div class="edge"></div>
      </div>`,
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-frame": AfFrame;
  }
}
