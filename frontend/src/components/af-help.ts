import { css, html, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../define";
import { helpPage, helpUrl, type HelpKey } from "../data/help";
import { t } from "../i18n";
import { AfElement, baseStyles } from "../styles/base";
import "./af-icon";
import "./af-tooltip";

/**
 * Help link: opens the guide of one topic in a new tab, German on alles-automatisch.de, every
 * other language in the English README. Without text it is the quiet question mark icon with a tooltip; with text in
 * the default slot it is a text link in the meta ink. `about` names the topic for the accessible name (the guide
 * page's name when empty), so a screen reader hears where the link goes; a text link keeps its visible words first.
 */
@customElement("af-help")
export class AfHelp extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: inline-flex;
        vertical-align: middle;
      }
      /* the icon box is taller than a line of meta text: it does not push the line apart */
      :host(:not([text])) {
        margin-block: calc(-1 * var(--af-space-1));
      }
      a {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: var(--af-space-1);
        color: var(--af-text-2);
        font: inherit;
        text-decoration: underline var(--af-line-w) transparent;
        text-underline-offset: var(--af-underline-offset);
        transition: var(--af-state-transition);
        -webkit-tap-highlight-color: transparent;
      }
      a.icon {
        justify-content: center;
        width: var(--af-control-h-sm);
        height: var(--af-control-h-sm);
        border-radius: var(--af-radius-sm);
        color: var(--af-icon-rest);
      }
      /* keeps a 44 px hit area on touch pointers */
      a::after {
        content: "";
        position: absolute;
        inset: 50% auto auto 50%;
        width: max(100%, var(--af-target-min));
        height: max(100%, var(--af-target-min));
        transform: translate(-50%, -50%);
      }
      a:active {
        opacity: var(--af-press-opacity);
      }
      @media (hover: hover) {
        /* one cue: the text link underlines, the icon darkens */
        a:not(.icon):hover {
          text-decoration-color: currentColor;
        }
        a.icon:hover {
          color: var(--af-text);
        }
      }
    `,
  ];

  @property() topic: HelpKey = "help.home";
  @property() about = "";
  /** Text link instead of the icon; the label is the slotted text. */
  @property({ type: Boolean, reflect: true }) text = false;

  /** "Guide: <topic>", the tooltip and the first part of the accessible name. */
  private label(): string {
    return t("help.tip", { topic: this.about || t(`help.page.${helpPage(this.topic) || "home"}`) });
  }

  override render(): TemplateResult {
    const label = this.label();
    const name = t("help.aria", { label });
    const href = helpUrl(this.topic);
    if (this.text) {
      // the visible words lead the accessible name, the topic and the new tab follow for screen readers
      return html`<a href=${href} target="_blank" rel="noopener noreferrer"><slot>${t("help.more")}</slot><span class="sr-only">, ${name}</span><af-icon name="external" size="16"></af-icon></a>`;
    }
    return html`<af-tooltip text=${label}>
      <a class="icon" href=${href} target="_blank" rel="noopener noreferrer" aria-label=${name}><af-icon name="question" size="16"></af-icon></a>
    </af-tooltip>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-help": AfHelp;
  }
}
