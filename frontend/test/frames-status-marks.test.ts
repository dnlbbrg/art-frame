// @vitest-environment happy-dom
/**
 * Frames: a status square is a mark with a word beside it. The runtime line of a card, the summary of the battery
 * overview, the tray's load error, the drop hint of the picker and the range of a job ticket.
 */
import { describe, expect, it } from "vitest";
import { t, setLanguage } from "../src/i18n";
import { AfBatteryOverview } from "../src/views/frames/battery-overview";
import { AfPickerUpload } from "../src/views/frames/frame-picker";
import { AfFrameUnit } from "../src/views/frames/frame-unit";
import { trayStyles } from "../src/views/frames/frames-tray-styles";
import { cssOf } from "./frames-css";

describe("status squares and their words", () => {
  it("gives the square of a card's runtime line the caption's gap on both sides", () => {
    expect(cssOf(AfFrameUnit)).toMatch(/\.line\.runtime \.sq\s*\{[^}]*margin-inline:\s*var\(--af-space-1\);[^}]*vertical-align:\s*baseline/);
  });

  it("hangs the battery summary's square on its first line, the text on the rows' left edge", () => {
    const css = cssOf(AfBatteryOverview);
    expect(css).toMatch(/\.summary\s*\{[^}]*align-items:\s*flex-start/);
    const rule = /\.sq\.soon\s*\{([^}]*)\}/.exec(css)![1]!;
    expect(rule).toContain("margin-top: calc((1lh - var(--af-mark)) / 2)");
    expect(rule).toContain("margin-inline-start: calc(-1 * (var(--af-mark) + var(--af-space-1)))");
    expect(rule).not.toContain("align-self: center");
  });

  it("leaves the swatch of the tray's load error beside its headline", () => {
    expect(String(trayStyles)).not.toMatch(/\.state af-inline-error\s*\{[^}]*flex-direction:\s*column/);
  });

  it("centres the picker's drop hint under its centred statement", () => {
    expect(cssOf(AfPickerUpload)).toMatch(/\.hint\s*\{[^}]*text-align:\s*center/);
  });

  it("never breaks the job ticket's range inside its numbers", () => {
    for (const lang of ["de", "en"] as const) {
      setLanguage(lang);
      const line = t("delivery.usually", { min: 10, max: 52 });
      expect(line.split("\u00a0").length, lang).toBe(4);
      expect(line.split(" ").length, lang).toBe(2);
    }
    setLanguage("de");
  });
});
