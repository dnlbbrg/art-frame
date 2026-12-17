// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { whenFontsLoad } from "../src/styles/fonts";
import { fitTitles } from "../src/views/library/fit-title";
import type { AfSegmentedNav } from "../src/components/af-segmented-nav";
import "../src/components/af-segmented-nav";

/**
 * `document.fonts.ready` lays the whole document out before it answers when no font is loading, so a component that
 * asks it on every connect makes one forced layout per component. Nothing may read it while fonts are idle.
 */
function stubFonts(status: "loading" | "loaded") {
  const read = vi.fn();
  let done!: () => void;
  const ready = new Promise<void>((ok) => (done = ok));
  vi.stubGlobal(
    "document",
    Object.assign(Object.create(document), {
      fonts: {
        status,
        get ready() {
          read();
          return ready;
        },
      },
    }),
  );
  return { read, done };
}
afterEach(() => vi.unstubAllGlobals());

describe("waiting for web fonts", () => {
  it("does not touch `ready` while no font is loading", () => {
    const fonts = stubFonts("loaded");
    const again = vi.fn();
    expect(whenFontsLoad(again)).toBe(false);
    expect(fonts.read).not.toHaveBeenCalled();
    expect(again).not.toHaveBeenCalled();
  });

  it("runs again once the loading font has arrived", async () => {
    const fonts = stubFonts("loading");
    const again = vi.fn();
    expect(whenFontsLoad(again)).toBe(true);
    expect(again).not.toHaveBeenCalled();
    fonts.done();
    await Promise.resolve();
    await Promise.resolve();
    expect(again).toHaveBeenCalledTimes(1);
  });

  it("fits the titles again after the UI face arrived, once however often the fit ran meanwhile", async () => {
    const fonts = stubFonts("loading");
    const root = document.createElement("div");
    const title = document.createElement("span");
    title.dataset.title = "Ein Titel";
    root.append(title);
    const written = vi.spyOn(title, "textContent", "set");
    fitTitles(root);
    fitTitles(root);
    fitTitles(root);
    const before = written.mock.calls.length;
    stubFonts("loaded");
    fonts.done();
    await new Promise((r) => setTimeout(r, 0));
    expect(written.mock.calls.length, "one forced fit after the font arrived").toBe(before + 1);
  });
});

describe("a sliding indicator", () => {
  it("never reads `ready` of the fonts while it connects and measures", async () => {
    const fonts = stubFonts("loaded");
    const nav = document.createElement("af-segmented-nav") as AfSegmentedNav;
    nav.items = ["wall", "frames"].map((id) => ({ id, label: id, href: `/${id}`, icon: id }));
    nav.current = "frames";
    document.body.append(nav);
    await nav.updateComplete;
    expect(fonts.read).not.toHaveBeenCalled();
  });
});
