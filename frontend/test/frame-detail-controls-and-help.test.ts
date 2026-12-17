// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { render, html } from "lit";
import { setLanguage, t } from "../src/i18n";
import { AfFrameDetail } from "../src/views/frames/frame-detail";
import { cssOf } from "./frames-css";
import "../src/components/af-help";

beforeAll(() => setLanguage("de"));
afterEach(() => document.body.replaceChildren());

describe("frame detail: controls and help marks", () => {
  it("the control bar keeps its labels and the position keeps its width", () => {
    const css = cssOf(AfFrameDetail);
    expect(css).toMatch(/\.one \.control :is\(\.pick, \.edit\)\s*\{\s*flex: none;/);
    expect(css).toMatch(/\.one \.pos\s*\{[^}]*min-width: max-content;/);
  });

  it("the one column bar keeps a gap between the two labelled buttons (a docked settings panel leaves room for both words)", () => {
    expect(cssOf(AfFrameDetail)).toMatch(/\.one \.control \.pick \+ af-button\.edit\s*\{[^}]*margin-inline-start: var\(--af-space-2\)/);
  });

  it("the orientation caption stands under the control on every width", () => {
    const css = cssOf(AfFrameDetail);
    expect(css).toMatch(/\.orient-row\s*\{[^}]*flex-direction: column;/);
  });

  it("a help mark is glued to the last word of its sentence", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    render(html`<p>Ein Satz ohne Ende <af-help topic="help.frame.detail"></af-help></p>`, host);
    expect(host.querySelector("p")!.firstChild!.textContent).toBe("Ein Satz ohne Ende ");
  });

  it("the waiting job names the job, not the offline fact the banner already tells", () => {
    expect(t("phase.waiting", { frame: "Bett", until: "12:18" })).toBe(
      "Wartet auf den vorherigen Auftrag an Bett. Das Bild erscheint, sobald der Rahmen sich meldet. Spätestens um 12:18 verfällt der Auftrag.",
    );
  });
});
