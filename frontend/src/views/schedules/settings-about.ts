import { html, nothing, type TemplateResult } from "lit";
import "../../components/af-icon";
import "../../components/af-list-item";
import { helpUrl, type HelpKey } from "../../data/help";
import type { SystemInfo } from "../../api/contract";
import { t } from "../../i18n";
import { OPTIONS_URL } from "./logic";

/** A guide page as a list row of a card: the words (wrapping, never cut off at a narrow width), the external arrow after them, the new tab named for screen readers. */
export function guideRow(key: HelpKey, label: string): TemplateResult {
  return html`<af-list-item external wrap href=${helpUrl(key)} label=${t("help.aria", { label })}>${label}<af-icon slot="trailing" name="external"></af-icon></af-list-item>`;
}

/** About as a short link list under the version line: every link that opens a new tab ends in the external arrow. */
export function renderAbout(isAdmin: boolean, system: SystemInfo | null | undefined): TemplateResult {
  const row = (url: string, label: string, icon: string, external: boolean, name?: string): TemplateResult =>
    html`<li>
      <a href=${url} target=${external ? "_blank" : nothing} rel=${external ? "noopener noreferrer" : nothing} aria-label=${name ?? nothing}
        ><af-icon name=${icon}></af-icon><span>${label}</span>${external ? html`<af-icon name="external"></af-icon>` : nothing}</a
      >
    </li>`;
  const guide = (key: HelpKey, label: string, icon: string): TemplateResult => row(helpUrl(key), label, icon, true, t("help.aria", { label }));
  return html`<section>
    <h2>${t("set.about.title")}</h2>
    ${system?.version ? html`<p class="version">${t("set.about.versionLine", { version: system.version })}</p>` : nothing}
    <ul class="links">
      ${guide("help.home", t("set.about.docs"), "info")} ${guide("help.automation", t("set.about.automation"), "play")} ${guide("help.automation.examples", t("set.about.examples"), "copy")}
      ${guide("help.limits", t("set.about.limits"), "alert")} ${system?.issues_url ? row(system.issues_url, t("set.about.issues"), "bug", true) : nothing}
      ${
        isAdmin
          ? html`${row(OPTIONS_URL, t("set.about.options"), "settings", false)}${row(OPTIONS_URL, t("set.about.diagnostics"), "download", false)}`
          : html`<li class="muted">${t("set.about.adminOnly")}</li>`
      }
    </ul>
  </section>`;
}
