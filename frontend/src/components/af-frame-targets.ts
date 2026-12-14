import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { property, query } from "lit/decorators.js";
import { customElement } from "../define";
import type { FrameEntry, Home } from "../api/contract";
import { houseOf, plainName, type House } from "../data/house";
import { SizeController } from "../data/layout";
import { currentLanguage, t } from "../i18n";
import { AfElement, baseStyles, emit } from "../styles/base";
import { deepFocusables } from "../styles/focus";
import { DUR, EASE, SHIFT, play } from "../styles/motion";
import "./af-icon";
import "./af-image";
import "./af-sheet";

const orientationOf = (f: FrameEntry): "portrait" | "landscape" => f.info.orientation ?? "portrait";

/** Frames in the order of the house (floor, room, name), one list per aspect, portrait first. */
export function targetGroups(house: House): { aspect: "portrait" | "landscape"; frames: FrameEntry[] }[] {
  const ordered = house.hasRooms ? house.sections.flatMap((s) => [...s.rooms.flatMap((r) => r.frames), ...s.frames]) : house.flat;
  return (["portrait", "landscape"] as const)
    .map((aspect) => ({ aspect, frames: ordered.filter((f) => orientationOf(f) === aspect) }))
    .filter((g) => g.frames.length > 0);
}

/**
 * The room line under a frame name: the area, left out when the name already says it
 * (case-insensitive), then the floor, only when the frames span more than one floor. Empty without an area.
 * Area and floor names are the user's data and are never translated.
 */
export function roomLine(frame: FrameEntry, home: Home, showFloor: boolean): string {
  const area = home.areas.find((a) => a.area_id === frame.info.area_id);
  if (!area) return "";
  const parts: string[] = [];
  if (!plainName(frame).toLocaleLowerCase().includes(area.name.toLocaleLowerCase())) parts.push(area.name);
  const floor = showFloor ? home.floors.find((f) => f.floor_id === area.floor_id) : undefined;
  if (floor) parts.push(floor.name);
  return parts.join(", ");
}

/**
 * The "Senden an" list: a popover under the send button on wide and medium, the body of an
 * `af-sheet` on narrow. One group per aspect, portrait first, each row a checkbox, a miniature of the frame's
 * picture and its name with a room line. `meta` gives a caller supplied second part of that line for one
 * frame ("Ruht bis 7:00"), so the list never needs an edit for a new fact. `selected` holds the ticked device
 * ids, `stage` the aspect the editor shows ("dein Zuschnitt"). Fires `af-change` (the new ids) and `af-close`.
 * Slot `foot` takes the key caps (popover) or the send button (sheet).
 */
@customElement("af-frame-targets")
export class AfFrameTargets extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: contents;
      }
      .pop {
        position: fixed;
        z-index: var(--af-z-popover);
        inset: 0 auto auto 0;
        display: flex;
        flex-direction: column;
        width: calc(var(--af-popover-max) + var(--af-space-10) * 2);
        max-width: calc(100vw - var(--af-space-6));
        max-height: calc(100vh - var(--af-space-12));
        margin: 0;
        padding: 0;
        border: 0;
        overflow: hidden;
        background: var(--af-surface-overlay);
        color: var(--af-text);
        border-radius: var(--af-radius-md);
        box-shadow: var(--af-shadow-overlay);
      }
      .title {
        margin: 0;
        padding: var(--af-space-4) var(--af-space-4) var(--af-space-2);
        font: var(--af-type-ui-strong);
      }
      .scroll {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
      }
      .group + .group {
        margin-top: var(--af-space-2);
      }
      .group-line {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--af-space-3);
        padding: var(--af-space-2) var(--af-space-4);
        color: var(--af-text-2);
        font: var(--af-type-meta);
      }
      .group-line .aspect {
        font: var(--af-type-caption);
      }
      .row {
        display: flex;
        align-items: center;
        gap: var(--af-space-3);
        min-height: var(--af-row-h);
        padding: var(--af-space-1) var(--af-space-4);
        border-radius: var(--af-radius-sm);
        cursor: pointer;
        transition: var(--af-state-transition);
      }
      .row input {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
      .box {
        display: grid;
        place-items: center;
        flex: none;
        width: var(--af-check-size);
        height: var(--af-check-size);
        border: var(--af-border-strong);
        border-radius: var(--af-radius-xs);
        color: var(--af-text-on-strong);
        transition: var(--af-state-transition);
      }
      .box af-icon {
        --af-icon-px: var(--af-icon-sm);
      }
      input:checked + .box {
        background-color: var(--af-strong);
        border-color: var(--af-strong);
      }
      input:focus-visible + .box {
        box-shadow: var(--af-focus-ring);
      }
      /* hover lays the quiet state layer over the row and turns the box border ink; the name is never underlined */
      @media (hover: hover) {
        .row:hover {
          background-color: var(--af-layer-hover);
        }
        .row:hover .box {
          border-color: var(--af-text);
        }
      }
      .mini {
        position: relative;
        flex: none;
        height: var(--af-space-8);
        aspect-ratio: var(--_ar, 3 / 4);
        padding: var(--af-space-0);
        border-radius: var(--af-radius-xs);
        background: var(--af-frame-mini, var(--af-surface-sunken));
        box-shadow: var(--af-ring-strong);
      }
      .mini af-image {
        display: block;
        width: 100%;
        height: 100%;
      }
      .row.off .mini {
        opacity: var(--af-dim-stale);
      }
      .text {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
      }
      .name {
        overflow: hidden;
        font: var(--af-type-ui);
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .meta {
        display: -webkit-box;
        overflow: hidden;
        color: var(--af-text-3);
        font: var(--af-type-meta);
        -webkit-box-orient: vertical;
        -webkit-line-clamp: var(--af-meta-lines);
        line-clamp: var(--af-meta-lines);
      }
      .offline {
        display: inline-flex;
        align-items: center;
        gap: var(--af-space-1);
        flex: none;
        color: var(--af-text-2);
        font: var(--af-type-meta);
      }
      /* offline: a hollow square, the word beside it carries the state */
      .hollow {
        width: var(--af-mark);
        height: var(--af-mark);
        border: var(--af-line-w) solid var(--af-offline);
      }
      .foot {
        padding: var(--af-space-3) var(--af-space-4);
        border-top: var(--af-border);
        color: var(--af-text-2);
        font: var(--af-type-meta);
      }
      .note {
        margin: 0 0 var(--af-space-2);
      }
    `,
  ];

  @property({ attribute: false }) frames: FrameEntry[] = [];
  @property({ attribute: false }) home: Home = { floors: [], areas: [], labels: [] };
  /** Device ids of the ticked frames. */
  @property({ attribute: false }) selected: string[] = [];
  /** The aspect the stage shows; the group of the other one says "automatischer Zuschnitt". */
  @property() stage: "portrait" | "landscape" = "portrait";
  /** Where the picker sits: the editor saves (so no pick means library only), the library has no Save. */
  @property() context: "editor" | "library" = "editor";
  /** A caller supplied meta line per frame, appended to the room line. */
  @property({ attribute: false }) meta: (frame: FrameEntry) => string = () => "";
  @property({ type: Boolean, reflect: true }) open = false;
  /** The element the popover sits under, right edges aligned. */
  @property({ attribute: false }) anchor: HTMLElement | null = null;
  @query(".pop") private pop?: HTMLElement;
  private cleanup?: () => void;
  private readonly size = new SizeController(this);

  private ids(): string[] {
    return this.frames.map((f) => f.info.device_id);
  }

  private toggle(id: string, on: boolean): void {
    const next = on ? [...this.selected, id] : this.selected.filter((x) => x !== id);
    this.selected = next;
    emit(this, "af-change", next);
  }

  private close(): void {
    emit(this, "af-close");
    // focus returns to the chevron that opened the list
    if (this.anchor) (deepFocusables(this.anchor.shadowRoot ?? this.anchor).find((el) => el.getAttribute("aria-haspopup")) ?? this.anchor).focus();
  }

  private onKey(e: KeyboardEvent): void {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      this.close();
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (!changed.has("open")) return;
    this.cleanup?.();
    this.cleanup = undefined;
    const pop = this.pop;
    if (!this.open || !pop) return;
    if (typeof pop.showPopover === "function" && !pop.matches(":popover-open")) pop.showPopover();
    const ref = this.anchor;
    if (ref) {
      this.cleanup = autoUpdate(ref, pop, async () => {
        const { x, y } = await computePosition(ref, pop, { strategy: "fixed", placement: "bottom-end", middleware: [offset(SHIFT.menu * 2), flip(), shift({ padding: SHIFT.menu * 2 })] });
        pop.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      });
    }
    play(pop, [{ opacity: 0, translate: `0 ${-SHIFT.menu}px` } as Keyframe, { opacity: 1, translate: "0 0" } as Keyframe], { duration: DUR.fast, easing: EASE.out });
    pop.querySelector<HTMLInputElement>("input")?.focus();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.cleanup?.();
  }

  private row(f: FrameEntry, showFloor: boolean): TemplateResult {
    const id = f.info.device_id;
    const off = f.status?.online === false;
    const line = [roomLine(f, this.home, showFloor), this.meta(f)].filter(Boolean).join(" · ");
    const ar = orientationOf(f) === "portrait" ? "3 / 4" : "4 / 3";
    return html`<label class="row ${off ? "off" : ""}">
      <input type="checkbox" .checked=${this.selected.includes(id)} @change=${(e: Event) => this.toggle(id, (e.target as HTMLInputElement).checked)} />
      <span class="box" aria-hidden="true">${this.selected.includes(id) ? html`<af-icon name="check"></af-icon>` : nothing}</span>
      <span class="mini" style="--_ar:${ar}">${f.current_url ? html`<af-image src=${f.current_url} avg-color=${f.avg_color ?? ""} size="xs"></af-image>` : nothing}</span>
      <span class="text"><span class="name">${plainName(f)}</span>${line ? html`<span class="meta">${line}</span>` : nothing}</span>
      ${off ? html`<span class="offline"><span class="hollow" aria-hidden="true"></span>${t("targets.offline")}</span>` : nothing}
    </label>`;
  }

  private note(): string {
    const ticked = this.frames.filter((f) => this.selected.includes(f.info.device_id));
    if (ticked.length === 0) return t(this.context === "library" ? "targets.noteNoneLibrary" : "targets.noteNone");
    const other = ticked.find((f) => orientationOf(f) !== this.stage);
    if (other) return t(orientationOf(other) === "portrait" ? "targets.noteMixedPortrait" : "targets.noteMixedLandscape", { name: plainName(other) });
    const offline = ticked.find((f) => f.status?.online === false);
    return offline ? t("targets.noteOffline", { name: plainName(offline) }) : "";
  }

  private body(): TemplateResult {
    const house = houseOf(this.frames, this.home, currentLanguage());
    const floors = new Set(house.sections.map((s) => s.floor?.floor_id).filter(Boolean));
    const showFloor = floors.size > 1;
    const note = this.note();
    return html`<div class="scroll">
        ${targetGroups(house).map((g) => {
          const label = g.aspect === "portrait" ? t("targets.portrait") : t("targets.landscape");
          return html`<div class="group" role="group" aria-label=${label}>
            <div class="group-line"><span class="aspect">${label}</span><span>${t(g.aspect === this.stage ? "targets.cropOwn" : "targets.cropAuto")}</span></div>
            ${g.frames.map((f) => this.row(f, showFloor))}
          </div>`;
        })}
      </div>
      <div class="foot">${note ? html`<p class="note">${note}</p>` : nothing}<slot name="foot"></slot></div>`;
  }

  override render(): TemplateResult | typeof nothing {
    if (this.size.value === "narrow") {
      return html`<af-sheet heading=${t("targets.title")} ?open=${this.open} @af-close=${() => this.close()}>${this.body()}</af-sheet>`;
    }
    return this.open
      ? html`<div class="pop" popover="manual" role="dialog" aria-label=${t("targets.title")} @keydown=${this.onKey}>
          <h2 class="title">${t("targets.title")}</h2>
          ${this.body()}
        </div>`
      : nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-frame-targets": AfFrameTargets;
  }
}
