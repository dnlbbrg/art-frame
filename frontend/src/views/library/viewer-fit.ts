import { html, nothing, type TemplateResult } from "lit";
import type { FrameEntry, ImageEntry } from "../../api/contract";
import { t } from "../../i18n";
import { emit } from "../../styles/base";
import "../../components/af-button";
import { cropBox } from "./lib-crop";
import { fitShares, fitWord, joinList, orientationOfMounting, trueAspect } from "./logic";

/**
 * What the frames show of the picture: one crop per orientation they hang in, captioned with their names and
 * "Ganz zu sehen", "Fast ganz zu sehen" or "Beschnitten", and a way into the editor when one is cropped. Without
 * frames both orientations show, captioned by orientation.
 */
export function renderFit(host: HTMLElement, image: ImageEntry, frames: readonly FrameEntry[], trashed: boolean): TemplateResult {
  const aspect = trueAspect(image);
  const groups = fitShares(aspect, frames);
  if (!groups.length) {
    return html`<div>
      <h3>${t("lib.viewer.crops")}</h3>
      <div class="crops">
        <figure class="p">
          ${cropBox(image, 3 / 4, { label: t("lib.viewer.portrait") })}
          <figcaption>${t("lib.viewer.portrait")}</figcaption>
        </figure>
        <figure class="l">
          ${cropBox(image, 4 / 3, { label: t("lib.viewer.landscape") })}
          <figcaption>${t("lib.viewer.landscape")}</figcaption>
        </figure>
      </div>
    </div>`;
  }
  return html`<div>
    <h3>${t("lib.fit.heading", { n: frames.length })}</h3>
    <div class="crops">
      ${groups.map((g) => {
        const names = joinList(frames.filter((f) => orientationOfMounting(f.info.mounting) === g.orientation).map((f) => f.info.name));
        const word = fitWord(aspect, g.orientation);
        return html`<figure class=${g.orientation === "portrait" ? "p" : "l"}>
          ${cropBox(image, g.orientation === "portrait" ? 3 / 4 : 4 / 3, { label: `${names}: ${word}` })}
          <figcaption aria-hidden="true"><span class="word">${word}</span>${names}</figcaption>
        </figure>`;
      })}
    </div>
    ${groups.some((g) => !g.fits) && !trashed ? html`<af-button variant="quiet" size="sm" @click=${() => emit(host, "lib-edit", image.id)}>${t("lib.fit.adjust")}</af-button>` : nothing}
  </div>`;
}
