import { html, type TemplateResult } from "lit";
import type { ImageCredit } from "../../api/contract";
import { t } from "../../i18n";

/** "Foto: {name} auf {site}" with the photographer and the photo page as links. */
export function creditLine(credit: ImageCredit): TemplateResult {
  const [before = "", between = "", after = ""] = t("lib.viewer.credit", { name: "\n", site: "\n" }).split("\n");
  const link = (href: string, text: string) => html`<a class="inline-link" href=${href} target="_blank" rel="noopener noreferrer">${text}</a>`;
  return html`${before}${link(credit.url, credit.name)}${between}${link(credit.source_url, credit.site)}${after}`;
}
