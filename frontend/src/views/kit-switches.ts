import { css, html, nothing, type TemplateResult } from "lit";
import "../components/af-checkbox";
import "../components/af-fields";
import { forced, type Force } from "./kit-force";

/** The "Schalter" and "Ankreuzfeld" rows of the states matrix (kit-view `renderStates`). */
export const switchStateRows: { name: string; loads?: boolean; cell: (f: Force) => TemplateResult | null }[] = [
  {
    name: "Schalter",
    loads: true,
    cell: (f) => html`<af-switch label="Aktiv" ?checked=${f === "selected"} ?busy=${f === "loading"} data-force=${forced(f)} data-force-target="button" ?disabled=${f === "disabled"}></af-switch>`,
  },
  {
    name: "Ankreuzfeld",
    cell: (f) => html`<af-checkbox label="Nur vorübergehend" ?checked=${f === "selected"} data-force=${forced(f)} data-force-target=".row" ?disabled=${f === "disabled"}></af-checkbox>`,
  },
];

const LABEL = "Diashow aktiv";
const SWITCH_CASES: { id: string; caption: string; checked?: boolean; busy?: boolean; error?: boolean; disabled?: boolean }[] = [
  { id: "off", caption: "Aus" },
  { id: "on", caption: "An", checked: true },
  { id: "busy-off", caption: "Speichert, aus", busy: true },
  { id: "busy-on", caption: "Speichert, an", busy: true, checked: true },
  { id: "error-off", caption: "Nicht gespeichert, aus", error: true },
  { id: "error-on", caption: "Nicht gespeichert, an", error: true, checked: true },
  { id: "disabled-off", caption: "Gesperrt, aus", disabled: true },
  { id: "disabled-on", caption: "Gesperrt, an", disabled: true, checked: true },
];
const CHECKBOX_CASES: { id: string; caption: string; checked?: boolean; disabled?: boolean; description?: string }[] = [
  { id: "off", caption: "Aus" },
  { id: "on", caption: "An", checked: true },
  { id: "disabled-off", caption: "Gesperrt, aus", disabled: true },
  { id: "disabled-on", caption: "Gesperrt, an", disabled: true, checked: true },
  { id: "description", caption: "Mit Beschreibung", description: "Danach kehrt der Rahmen zum vorherigen Bild zurück." },
];

/** The section with every switch and checkbox case on its own (the lab journey reads `data-case`). */
export const renderSwitches = (): TemplateResult =>
  html`<section id="switches">
    <h2>Schalter und Ankreuzfelder</h2>
    <p class="rule">Ein Schalter wirkt sofort und bleibt. Was erst mit dem Absenden gilt, ist ein Ankreuzfeld.</p>
    <div class="cases" data-kind="switch">
      ${SWITCH_CASES.map(
        (c) =>
          html`<figure data-case=${c.id}>
            <figcaption>${c.caption}</figcaption>
            <af-switch label=${LABEL} ?checked=${c.checked} ?busy=${c.busy} ?error=${c.error} ?disabled=${c.disabled}></af-switch>
          </figure>`,
      )}
      <figure data-case="description">
        <figcaption>Mit Beschreibung</figcaption>
        <af-switch label="Einzeltasten-Kürzel" description="Einzelne Tasten wie R oder 0 lösen sofort etwas aus." checked></af-switch>
      </figure>
      <figure data-case="unlabelled">
        <figcaption>Ohne sichtbaren Namen</figcaption>
        <div class="list-row">
          <span>Esszimmer</span>
          <af-switch checked><span class="sr-only">Diashow Esszimmer aktiv</span></af-switch>
        </div>
      </figure>
    </div>
    <div class="cases" data-kind="checkbox">
      ${CHECKBOX_CASES.map(
        (c) =>
          html`<figure data-case=${c.id}>
            <figcaption>${c.caption}</figcaption>
            <af-checkbox label="Nur vorübergehend" description=${c.description ?? nothing} ?checked=${c.checked} ?disabled=${c.disabled}></af-checkbox>
          </figure>`,
      )}
    </div>
  </section>`;

export const switchStyles = css`
  .cases {
    display: grid;
    gap: var(--af-space-4);
    margin-bottom: var(--af-space-6);
  }
  @media (width >= 640px) {
    .cases {
      grid-template-columns: 1fr 1fr;
      column-gap: var(--af-space-6);
    }
  }
  .cases figure {
    margin: 0;
  }
  .cases figcaption {
    color: var(--af-text-2);
    font: var(--af-type-meta);
  }
  .cases .list-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: var(--af-space-4);
  }
`;
