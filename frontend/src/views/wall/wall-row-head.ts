import { html, type TemplateResult } from "lit";
import { t } from "../../i18n";
import "../../components/af-button";
import "../../components/af-help";
import "./strings";

/**
 * The head of the narrow frame row: the heading with its help mark and the button that opens the picture picker.
 * The last word and the mark are one unbreakable piece, so a heading that wraps keeps the mark at the end of its text
 * and a heading that just fits never leaves the mark alone on a line of its own.
 */
export function rowHead(plain: boolean, onPick: () => void): TemplateResult {
  const label = t(plain ? "wall.framesAll" : "wall.framesHere");
  const cut = label.lastIndexOf(" ") + 1;
  return html`<div class="row-head">
    <h2 id="row-head">
      ${label.slice(0, cut)}<span class="tail">${label.slice(cut)}<af-help topic="help.wall.send"></af-help></span>
    </h2>
    <af-button size="sm" icon="library" @click=${onPick}>${t("wall.pickTitle")}</af-button>
  </div>`;
}
