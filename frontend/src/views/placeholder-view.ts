import { css, html, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { StoreController } from "../data/store";
import { t } from "../i18n";
import { SECTIONS, sectionHref, type ParsedRoute } from "../nav";
import { AfElement, baseStyles, emit } from "../styles/base";
import "../components/af-button";
import "../components/af-empty";
import "../components/af-page-header";

/** Stand in for a screen that has no view yet. Its entry in views/registry.ts points here until the view exists. */
@customElement("af-view-placeholder")
export class AfViewPlaceholder extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
      }
    `,
  ];
  @property({ attribute: false }) route!: ParsedRoute;
  @property() basePath = "";
  private readonly store = new StoreController(this);

  override render(): TemplateResult {
    const store = this.store.value;
    const key = SECTIONS.find((s) => s.id === this.route?.section)?.labelKey ?? "nav.settings";
    const frames = store.state.frames;
    const offline = frames.filter((f) => f.status?.online === false).length;
    const fact = frames.length === 0 ? "" : `${t("count.frames", { n: frames.length })}, ${offline === 0 ? t("page.fact.allOnline") : t("page.fact.offline", { n: offline })}`;
    return html`<af-page-header heading=${t(key)} fact=${fact} ?problem=${offline > 0}></af-page-header>
      <af-empty headline=${t("shell.pending.title")} text=${t("shell.pending.text")}>
        <af-button variant="primary" @click=${() => emit(this, "af-navigate", sectionHref(this.basePath, "frames"))}>${t("shell.pending.action")}</af-button>
      </af-empty>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-view-placeholder": AfViewPlaceholder;
  }
}
