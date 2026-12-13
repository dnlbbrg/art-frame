// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { setLanguage, t } from "../src/i18n";
import { AfFrameDetail } from "../src/views/frames/frame-detail";
import { cssOf } from "./frames-css";
import "../src/components/af-notice";

beforeAll(() => setLanguage("de"));
afterEach(() => document.body.replaceChildren());

describe("polish r2: frame detail", () => {
  it("the battery headline is running text, so its help mark follows the last word instead of hanging right", () => {
    const rule = /\.bat-head\s*\{([^}]*)\}/.exec(cssOf(AfFrameDetail))![1]!;
    expect(rule).not.toMatch(/display:\s*(inline-)?flex/);
  });

  it("a notice puts its one help mark inline after the sentence, never in the action row", async () => {
    const el = document.createElement("af-notice") as HTMLElement & { updateComplete: Promise<boolean> };
    el.setAttribute("text", "Ein Satz.");
    el.setAttribute("help", "help.frame.offline");
    document.body.append(el);
    await el.updateComplete;
    const sentence = el.shadowRoot!.querySelector(".sentence")!;
    expect(sentence.querySelector("af-help")).toBeTruthy();
    expect(sentence.textContent).toContain("Ein Satz. ");
    expect(el.querySelector("af-help")).toBeNull();
  });

  it("the album count and size copy use sentence case and a comma", () => {
    expect(t("frames.album.full")).toBe("voll");
    expect(t("frames.album.almostFull")).toBe("fast voll");
    expect(t("frames.sizeAssumed")).toBe("Größe geschätzt, SwitchBot meldet sie nicht");
  });

  it("the switcher mark sits inside its box, one inset from the edge", () => {
    expect(cssOf(AfFrameDetail)).toMatch(/\.mini \.mark\s*\{[^}]*right:\s*var\(--af-space-1\)/);
  });
});
