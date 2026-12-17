import { css, html, nothing, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import { customElement } from "../../define";
import type { FrameColor, FrameInfo, SizeClass } from "../../api/contract";
import { colorsFor, FACTORY_COLOR, frameGeometry, frameLook, geometryOf, SIZE_CLASSES, takesUpload, type FrameGen } from "../../data/frame-specs";
import { formatNumber, t } from "../../i18n";
import { AfElement, baseStyles, emit, sectionStyles } from "../../styles/base";
import "../../components/af-segmented";
import "./strings";

/** "13,3 Zoll" in German, "13.3 inch" in English. */
export function sizeLabel(size: SizeClass): string {
  return t("frames.size.value", { size: formatNumber(Number(size), { minimumFractionDigits: 1 }) });
}

/** "Schwarz (Werkszustand)" for the factory frame of the generation, else the plain name. */
export function colorLabel(gen: FrameGen, color: FrameColor): string {
  const name = t(`frames.color.${color}`);
  return color === FACTORY_COLOR[gen] ? t("frames.color.factory", { color: name }) : name;
}

/** Millimetres as centimetres with at most one decimal ("26,6"). */
const cm = (mm: number): string => formatNumber(mm / 10, { maximumFractionDigits: 1 });

/** "AI Art Frame, 13,3 Zoll": the short line under the frame's name; the outer size lives in "Größe und Rahmen". */
export function physicalSummary(info: FrameInfo): string {
  return t("frames.physical.summary", { model: info.model, size: sizeLabel(frameLook(info).size) });
}

/** "Außenmaß 41 × 31 cm" as the frame hangs; null for a swapped frame, whose own outer size is unknown. */
export function outerSize(info: FrameInfo): string | null {
  const look = frameLook(info);
  if (look.color === "other") return null;
  const g = frameGeometry(look.gen, look.size, look.orientation);
  return t("frames.size.outer", { w: cm(g.w), h: cm(g.h) });
}

/**
 * The physical frame: size, the frame around the panel and the read-only
 * mat. SwitchBot reports none of them, so each starts at the factory state. Emits `af-patch` with
 * `{ size_class }` or `{ frame_color }`; the page that hosts it saves. `readonly` (non-admins) shows the
 * facts as text.
 */
@customElement("af-frame-physical")
export class AfFramePhysical extends AfElement {
  static override styles = [
    baseStyles,
    sectionStyles,
    css`
      /* sub-groups of the section "Größe und Rahmen" in the section rhythm */
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--af-info-flow);
      }
      .value {
        font: var(--af-type-ui);
        font-weight: var(--af-weight-regular);
        color: var(--af-text);
        text-wrap: pretty;
      }
      .helper {
        font: var(--af-type-meta);
        color: var(--af-text-2);
        text-wrap: pretty;
      }
    `,
  ];

  @property({ attribute: false }) info?: FrameInfo;
  @property({ type: Boolean, reflect: true }) readonly = false;
  /** The readable minimum draws this frame larger than the home's one scale: said under the size. */
  @property({ type: Boolean, attribute: "scale-raised" }) scaleRaised = false;
  /** The choices whose save is running; a control shows them only until the page has answered, so a refusal puts it back. */
  @property({ attribute: false }) wanted: { size_class?: SizeClass; frame_color?: FrameColor } = {};

  private patch(patch: { size_class?: SizeClass; frame_color?: FrameColor }): void {
    emit(this, "af-patch", patch);
  }

  override render(): TemplateResult | typeof nothing {
    const info = this.info;
    if (!info) return nothing;
    const look = frameLook(info);
    const g = geometryOf(look);
    // the mat opening as it hangs: width first, like the outer size in the summary
    // a swapped Gen 1 is drawn as an outline without the board, so its mat is not claimed either
    const opening = { w: cm(g.windowW), h: cm(g.windowH) };
    const mat = look.gen === 2 ? t("frames.mat.gen2") : g.board ? t("frames.mat.gen1", opening) : t("frames.mat.other", opening);
    // the digital border is drawn inside the window like the panel shows it: say it is not the physical mat
    // the outer size and the note that the drawing is larger: facts of the size, not of the heading
    const outer = outerSize(info);
    const sizeFacts = html`${outer ? html`<span class="helper">${outer}</span>` : nothing}${this.scaleRaised ? html`<span class="helper">${t("frames.scaleRaisedOne")}</span>` : nothing}`;
    const digital = info.mat_percent > 0 ? html`<span class="helper">${t("frames.mat.digital", { percent: formatNumber(info.mat_percent) })}</span>` : nothing;
    if (this.readonly) {
      return html`<div class="sub-group">
          <span class="sub-heading">${t("frames.size")}</span>
          <span class="value">${sizeLabel(look.size)}${look.sizeAssumed ? `, ${t("frames.sizeAssumedShort")}` : ""}</span>
          ${sizeFacts}
        </div>
        <div class="sub-group">
          <span class="sub-heading">${t("frames.frame")}</span>
          <span class="value">${colorLabel(look.gen, look.color)}</span>
        </div>
        <div class="sub-group">
          <span class="sub-heading">${t("frames.mat")}</span>
          <span class="value">${mat}</span>
          ${digital}
        </div>`;
    }
    return html`<div class="sub-group">
        <span class="sub-heading">${t("frames.size")}</span>
        <af-segmented
          label=${t("frames.size")}
          .options=${SIZE_CLASSES[look.gen].map((z) => ({ id: z, label: sizeLabel(z) }))}
          .value=${live(this.wanted.size_class ?? look.size)}
          @af-change=${(e: CustomEvent<SizeClass>) => this.patch({ size_class: e.detail })}
        ></af-segmented>
        ${sizeFacts}
        <span class="helper">${t("frames.size.helper")}</span>
        ${takesUpload(look.size) ? nothing : html`<span class="helper">${t("frames.size.unverified")}</span>`}
      </div>
      <div class="sub-group">
        <span class="sub-heading">${t("frames.frame")}</span>
        <af-segmented
          label=${t("frames.frame")}
          .options=${colorsFor(look.gen).map((c) => ({ id: c, label: t(`frames.color.${c}`) }))}
          .value=${live(this.wanted.frame_color ?? look.color)}
          @af-change=${(e: CustomEvent<FrameColor>) => this.patch({ frame_color: e.detail })}
        ></af-segmented>
        <!-- the factory state as its own line: in a segment "Walnuss (Werkszustand)" is cut off on a phone -->
        <span class="helper">${t("frames.frame.factory", { color: t(`frames.color.${FACTORY_COLOR[look.gen]}`) })}</span>
        ${look.color === "other" ? html`<span class="helper">${t("frames.frame.helper")}</span>` : nothing}
      </div>
      <div class="sub-group">
        <span class="sub-heading">${t("frames.mat")}</span>
        <span class="value">${mat}</span>
        ${digital} ${g.faceEstimated && g.board ? html`<span class="helper">${t("frames.mat.faceEstimated", { face: g.face })}</span>` : nothing}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-frame-physical": AfFramePhysical;
  }
}
