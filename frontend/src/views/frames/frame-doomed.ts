import { css, html, nothing, type TemplateResult } from "lit";
import { t } from "../../i18n";
import "../../components/af-icon";
import "../../components/af-image";

/** The picture a confirmation is about, in the dialog's slot: its thumbnail and title, and what is safe about it. */
export const doomedStyles = css`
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
`;

export function renderDoomed(thumb: string, title: string | null, saved: boolean): TemplateResult {
  return html`<div class="doomed">
    <af-image src=${thumb} alt="" eager></af-image>
    <div class="doomed-text">
      <div class="doomed-title">${title ?? t("common.untitled")}</div>
      ${saved ? html`<div class="doomed-saved"><af-icon name="check" size="16"></af-icon>${t("frames.delete.saved")}</div>` : nothing}
    </div>
  </div>`;
}
