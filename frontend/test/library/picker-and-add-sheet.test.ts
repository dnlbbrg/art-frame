// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../../src/i18n";
import { libraryViewStyles } from "../../src/views/library/library-view-styles";
import { cssRule, flatCss } from "../support/css-text";
import { mountLibrary, settle } from "../support/library-rig";
import "../../src/views/library/strings";

beforeAll(async () => {
  setLanguage("de");
  await import("../../src/views/library/library-view");
});
afterEach(() => document.body.replaceChildren());

const css = flatCss(libraryViewStyles.cssText);

describe("the phone's add sheet", () => {
  it("names each way in by what it does: upload from the device, the camera, the media sources", async () => {
    const { view } = await mountLibrary("/library", { size: "narrow" });
    Object.assign(view, { addOpen: true });
    await settle(view, 3);
    const rows = [...view.shadowRoot!.querySelectorAll("af-sheet[open] af-list-item")].map((row) => [row.textContent!.trim(), row.querySelector("af-icon")!.getAttribute("name")]);
    // the same glyphs as the wide page: upload for the device, the tray for the media sources (the folder is the album's)
    expect(rows).toEqual([
      ["Fotos wählen", "upload"],
      ["Kamera", "camera"],
      ["Aus Medien", "media"],
    ]);
  });
});

describe("the dialog 'Zu Album'", () => {
  it("lists the albums on the dialog's inset, where its title starts, with no margin of its own", () => {
    expect(cssRule(css, ".picker, .new")).toContain("--af-row-inset: var(--af-sheet-inset)");
    expect(cssRule(css, ".picker")).not.toMatch(/margin/);
    expect(cssRule(css, ".new")).not.toMatch(/margin-inline|margin: [^;]* var\(--af-space-3\)/);
  });

  it("draws the focus ring of a row inside, as the entity picker does: a ring outside a full width row is cut", () => {
    const rule = cssRule(css, ".picker, .new");
    expect(rule).toContain("--af-focus-offset: calc(-1 * var(--af-rule-w))");
    expect(rule).toContain("--af-focus-ring: none");
  });
});
