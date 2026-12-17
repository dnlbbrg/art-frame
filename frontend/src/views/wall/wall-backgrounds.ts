import { css, html, nothing, type TemplateResult } from "lit";
import { property, query, state } from "lit/decorators.js";
import { customElement } from "../../define";
import type { BackgroundEntry } from "../../api/contract";
import { localName, t } from "../../i18n";
import { AfElement, baseStyles, emit } from "../../styles/base";
import "../../components/af-icon";
import "../../components/af-icon-button";
import "../../components/af-menu";
import "../../components/af-spinner";
import "../../components/af-thumb";
import "./strings";
import { PLAIN_BACKGROUND } from "./model";
import type { MenuItem } from "../../components/af-menu";
import "./wall-photos";
import type { AfWallPhotos } from "./wall-photos";

/**
 * The choice of wall photos: shipped walls and the user's own, each 3 : 2 with its name below. With `manage` (an
 * admin) it also takes own photos: an upload tile at the end that opens the file picker or takes a dropped photo,
 * and a menu on each own photo to edit or delete it (af-wall-photos does the work). A new photo is chosen
 * (`af-change`) once its editor closed. Shipped walls have no menu: they stay as they are.
 */
@customElement("af-wall-backgrounds")
export class AfWallBackgrounds extends AfElement {
  static override styles = [
    baseStyles,
    css`
      :host {
        display: block;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--af-space-4) var(--af-space-3);
        margin: 0;
        padding: 0;
        list-style: none;
      }
      /* compact: smaller tiles, three to a row, so the choice and the button under it stay on one screen */
      :host([compact]) .grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      li {
        position: relative;
        min-width: 0;
      }
      af-thumb img {
        object-fit: cover;
        -webkit-user-drag: none;
      }
      .name {
        font: var(--af-type-ui);
      }
      af-thumb[selected] .name {
        font: var(--af-type-ui-strong);
      }
      .extra[hidden] {
        display: none;
      }
      /* an own photo's menu sits on its top right corner, over the picture */
      .own-menu {
        position: absolute;
        top: var(--af-space-2);
        right: var(--af-space-2);
        z-index: var(--af-z-raised);
      }
      /* the upload tile: the same 3 : 2 tile, a raised face with a tonal rule (sunken is darker than the page in dark mode), the upload glyph and a short line */
      .add-face {
        position: absolute;
        inset: 0;
        display: grid;
        place-content: center;
        justify-items: center;
        gap: var(--af-space-1);
        padding: var(--af-space-2);
        background: var(--af-surface-raised);
        box-shadow: inset 0 0 0 var(--af-line-w) var(--af-line-strong);
        color: var(--af-text);
        font: var(--af-type-ui);
        text-align: center;
      }
      :host([dropping]) .add-face {
        outline: var(--af-border-drop);
        outline-offset: calc(-1 * var(--af-rule-w));
      }
      /* the plain wall as the stage draws it: the wall surface with a soft floor line */
      .plain {
        background:
          linear-gradient(to bottom, transparent 0 86%, var(--af-line-on-text) 86% 100%),
          linear-gradient(to bottom, transparent 0 86%, var(--af-line-strong) 86% calc(86% + var(--af-line-w)), transparent calc(86% + var(--af-line-w))), var(--af-surface-sunken);
      }
    `,
  ];

  @property({ attribute: false }) backgrounds: BackgroundEntry[] = [];
  /** Three tiles to a row instead of two. */
  @property({ type: Boolean, reflect: true }) compact = false;
  /** Offer "Ohne Foto", the plain wall, after the photos. */
  @property({ type: Boolean }) plain = false;
  /** Whether something sits in the `extra` slot (an own photo tile after the walls). */
  @state() private hasExtra = false;
  @property() value = "";
  @property() label = "";
  /** Upload, edit and delete own photos here (admins). */
  @property({ type: Boolean }) manage = false;
  /** A photo is dragged over the choice. */
  @property({ type: Boolean, reflect: true }) dropping = false;
  @state() private uploading = false;
  @query("af-wall-photos") private photos?: AfWallPhotos;

  private onDrag = (e: DragEvent): void => {
    if (!this.manage || !e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    this.dropping = true;
  };

  private onDrop = (e: DragEvent): void => {
    if (!this.manage) return;
    e.preventDefault();
    this.dropping = false;
    void this.photos?.add(e.dataTransfer?.files?.[0]);
  };

  private ownItems(): MenuItem[] {
    return [
      { id: "edit", label: t("wall.photo.edit"), icon: "pencil" },
      { id: "delete", label: t("wall.photo.delete"), icon: "trash", destructive: true },
    ];
  }

  override render(): TemplateResult {
    return html`<ul
        class="grid"
        role="radiogroup"
        aria-label=${this.label}
        @dragover=${this.onDrag}
        @dragleave=${(e: DragEvent) => {
          if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) this.dropping = false;
        }}
        @drop=${this.onDrop}
      >
        ${this.backgrounds.map(
          (b) =>
            html`<li role="none">
              <af-thumb radio selectable ratio="3/2" ?selected=${b.id === this.value} label=${localName(b.name)} @click=${() => emit(this, "af-change", b.id)}>
                <img slot="media" src=${b.url} alt="" loading="lazy" draggable="false" />
                <span slot="caption" class="name">${localName(b.name)}</span>
              </af-thumb>
              ${
                this.manage && !b.shipped
                  ? html`<af-menu
                      class="own-menu"
                      placement="bottom-end"
                      .items=${this.ownItems()}
                      label=${t("wall.photo.options", { name: localName(b.name) })}
                      @af-select=${(e: CustomEvent<{ id: string }>) => (e.detail.id === "edit" ? this.photos?.edit(b.id) : this.photos?.askDelete(b.id))}
                    >
                      <af-icon-button slot="trigger" icon="more" size="sm" tone="on-image" label=${t("wall.photo.options", { name: localName(b.name) })}></af-icon-button>
                    </af-menu>`
                  : nothing
              }
            </li>`,
        )}
        ${
          this.plain
            ? html`<li role="none">
                <af-thumb radio selectable ratio="3/2" ?selected=${this.value === PLAIN_BACKGROUND} label=${t("wall.plain")} @click=${() => emit(this, "af-change", PLAIN_BACKGROUND)}>
                  <div slot="media" class="plain"></div>
                  <span slot="caption" class="name">${t("wall.plain")}</span>
                </af-thumb>
              </li>`
            : nothing
        }
        ${
          this.manage
            ? html`<li role="none">
                <af-thumb class="add" ratio="3/2" ?disabled=${this.uploading} @click=${() => this.photos?.pick()}>
                  <span slot="media" class="add-face"
                    >${this.uploading ? html`<af-spinner></af-spinner>` : html`<af-icon name="upload"></af-icon>`}${this.dropping ? t("wall.photo.drop") : this.uploading ? t("wall.uploading") : t("wall.photo.uploadHint")}</span
                  >
                  <span slot="caption" class="name">${t("wall.photo.uploadTile")}</span>
                </af-thumb>
              </li>`
            : nothing
        }
        <li class="extra" role="none" ?hidden=${!this.hasExtra}>
          <slot name="extra" @slotchange=${(e: Event) => (this.hasExtra = (e.target as HTMLSlotElement).assignedElements().length > 0)}></slot>
        </li>
      </ul>
      ${
        this.manage
          ? html`<af-wall-photos
              @wall-photo-busy=${(e: CustomEvent<boolean>) => (this.uploading = e.detail)}
              @wall-photo-ready=${(e: CustomEvent<string>) => emit(this, "af-change", e.detail)}
            ></af-wall-photos>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "af-wall-backgrounds": AfWallBackgrounds;
  }
}
