import { describe, expect, it } from "vitest";
import { AfThemeHint } from "../src/components/af-theme-hint";
import { AfFrameDetail } from "../src/views/frames/frame-detail";
import { dictionaries } from "../src/i18n";

const cssText = (styles: unknown): string =>
  ([] as unknown[])
    .concat(styles as never)
    .flat(Infinity)
    .map((s) => (s as { cssText?: string }).cssText ?? "")
    .join("\n");

describe("detail note and theme hint", () => {
  it("sets the whole note under the narrow detail picture in one type role", () => {
    const css = cssText(AfFrameDetail.styles).replace(/\s+/g, " ");
    expect(css).toMatch(/\.one \.below \.hangs ?\{[^}]*font: ?inherit/);
  });

  it("gives the theme hint link a 44 px hit area on touch", () => {
    const css = cssText(AfThemeHint.styles).replace(/\s+/g, " ");
    expect(css).toMatch(/pointer: ?coarse\) ?\{ ?\.take::after ?\{[^}]*height: ?max\(100%, ?var\(--af-target-min\)\)/);
    expect(css).toMatch(/\.take ?\{ ?position: ?relative/);
  });

  it("writes SwitchBot-App with a hyphen in every German string", () => {
    const bad = Object.entries(dictionaries.de).filter(([, v]) => /SwitchBot App/.test(v));
    expect(bad).toEqual([]);
  });
});
