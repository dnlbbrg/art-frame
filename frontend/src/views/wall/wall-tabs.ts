import { css, html, type TemplateResult } from "lit";
import { property } from "lit/decorators.js";
import { customElement } from "../../define";
import { AfElement, baseStyles } from "../../styles/base";
import "../../components/af-segmented-nav";
import "./strings";

export interface WallTab {
  id: string;
  label: string;
  count?: number;
}

/**
 * The wall's tabs (rooms, then walls without a room, or the walls of one room): the shared tab register
 * `af-segmented-nav mode="tabs"` fed with `{ id, label, count }`. It keeps what the nav gives
 * every tab row: one tab stop, Left, Right, Home and End, the sliding red rule under the chosen tab, edge fades
 * with a chevron on each side that has more to reveal, and slotted content (the "+ Ort" button) after the last tab.
 * Fires `af-change` with the tab id.
 */
@customElement("af-wall-tabs")
export class AfWallTabs extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
        min-width: 0;
        align-self: stretch;
      }
      af-segmented-nav {
        height: 100%;
      }
    `,
  ];

  @property({ attribute: false }) tabs: WallTab[] = [];
  @property() value = "";
  @property() label = "";

  override render(): TemplateResult {
    return html`<af-segmented-nav mode="tabs" label=${this.label} value=${this.value} .items=${this.tabs.map((tab) => ({ ...tab, href: "" }))}><slot></slot></af-segmented-nav>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-wall-tabs": AfWallTabs;
  }
}
