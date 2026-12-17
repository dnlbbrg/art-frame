// @vitest-environment happy-dom
// What a screen reader and speech control read: every control and every status bar has a name, and a name starts with the words on the control.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { DeliveryEntry } from "../src/api/contract";
import "../src/components/af-delivery-progress";
import "../src/components/af-fields";
import "../src/components/af-progress-line";
import "../src/components/af-weekdays";
import { setLanguage } from "../src/i18n";
import { delivery, mount } from "./dock-support";

const src = (p: string): string => readFileSync(join(__dirname, "../src", p), "utf8");
type El = HTMLElement & { updateComplete: Promise<unknown>; [key: string]: unknown };

async function make(tag: string, props: Record<string, unknown>): Promise<El> {
  const el = document.createElement(tag) as El;
  Object.assign(el, props);
  document.body.append(el);
  await el.updateComplete;
  return el;
}

beforeAll(async () => {
  setLanguage("de", "24");
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
});
afterEach(() => document.body.replaceChildren());

describe("names of bars and fields", () => {
  it("a delivery progress bar is named, with the phase and the seconds as its value text", async () => {
    const d = { ...delivery("a", "uploading"), id: "a" } as DeliveryEntry;
    const el = await make("af-delivery-progress", { delivery: d, stats: null });
    const bar = el.shadowRoot!.querySelector("[role=progressbar]")!;
    expect(bar.getAttribute("aria-label")).toBe("Übertragung an den Rahmen");
    expect(bar.getAttribute("aria-valuetext")).toMatch(/Sekunden$/);
  });

  it("a determinate progress line is named by its words", async () => {
    const el = await make("af-progress-line", { text: "Speichert Fotos kleiner: 32 von 128", value: 0.25 });
    expect(el.shadowRoot!.querySelector("[role=progressbar]")!.getAttribute("aria-label")).toBe("Speichert Fotos kleiner: 32 von 128");
  });

  it("a field without a visible label takes its name from accessible-name, and no element carries the invalid aria-name", async () => {
    const el = await make("af-field", { variant: "inline", value: "x", accessibleName: "Titel ändern" });
    expect(el.shadowRoot!.querySelector("input")!.getAttribute("aria-label")).toBe("Titel ändern");
    for (const file of [
      "views/wall/wall-view.ts",
      "views/frames/shows-editor.ts",
      "views/library/lib-viewer.ts",
      "views/schedules/rule-card.ts",
      "views/schedules/often-section.ts",
      "editor/engine.ts",
      "components/af-fields.ts",
    ])
      expect(src(file)).not.toMatch(/\baria-name\b/);
  });

  it("a weekday button's name starts with the two letters on it", async () => {
    const el = await make("af-weekdays", { days: [1] });
    const buttons = [...el.shadowRoot!.querySelectorAll("button")];
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Mo, Montag", "Di, Dienstag", "Mi, Mittwoch", "Do, Donnerstag", "Fr, Freitag", "Sa, Samstag", "So, Sonntag"]);
    for (const b of buttons) expect(b.getAttribute("aria-label")!.startsWith(b.textContent!.trim())).toBe(true);
  });

  it("the collapsed dock bar on a phone is named by what it shows, so the words on it are in its name", async () => {
    const { dock } = await mount([delivery("a", "uploading")], "narrow");
    const bar = dock.shadowRoot!.querySelector("button.bar")!;
    expect(bar.hasAttribute("aria-label")).toBe(false);
    expect(bar.textContent).toContain("Bild a");
  });

  it("the onboarding upload tiles are named by their own words, not by a second label", () => {
    const view = src("views/onboarding/onboarding-view.ts");
    expect(view).not.toMatch(/<af-thumb bare class="upload" label=/);
    expect(view).not.toMatch(/class="own [^"]*"\s+label=/);
  });
});
