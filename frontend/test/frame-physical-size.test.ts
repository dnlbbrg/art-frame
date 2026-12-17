// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { buildFixture } from "../src/data/fixtures";
import { setLanguage } from "../src/i18n";
import { AfFramePhysical } from "../src/views/frames/frame-physical";

const NOW = Date.UTC(2026, 11, 10, 12);
setLanguage("de", "24");

describe("Größe und Rahmen carries the details the heading dropped", () => {
  it("the size section names the outer size and, when raised, that the drawing is larger", async () => {
    const [factory] = buildFixture("framescoverage", NOW).bootstrap.frames;
    for (const readonly of [false, true]) {
      const el = new AfFramePhysical();
      el.info = factory!.info;
      el.readonly = readonly;
      el.scaleRaised = true;
      document.body.append(el);
      await el.updateComplete;
      const text = el.shadowRoot!.textContent!.replace(/\s+/g, " ");
      expect(text).toContain("Außenmaß 20 × 25 cm"); // whitespace folded above
      expect(text).toContain("In den Zeichnungen größer als im Maßstab der anderen Rahmen");
      el.scaleRaised = false;
      await el.updateComplete;
      expect(el.shadowRoot!.textContent).not.toContain("In den Zeichnungen");
      el.remove();
    }
  });
});
