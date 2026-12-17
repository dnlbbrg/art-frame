// @vitest-environment happy-dom
/**
 * The frame row under the wall photo on a phone: the box each frame stands on is as tall as the tallest frame the
 * row draws (not as a portrait frame at the full card width), and the heading's help mark follows the last word.
 */
import { render } from "lit";
import { beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { frameLook, geometryOf, homeLongest, slotScale } from "../src/data/frame-specs";
import { SIZE } from "../src/styles/sizes";
import { cardRowHeight } from "../src/views/wall/wall-card-frame";
import { rowHead } from "../src/views/wall/wall-row-head";
import { wallViewStylesRows } from "../src/views/wall/wall-view-styles-rows";
import { mount, settle } from "./helpers/wall-view-rig";

beforeAll(() => setLanguage("de", "24"));

const css = wallViewStylesRows.cssText.replace(/\s+/g, " ");
const PORTRAIT_AT_CARD_WIDTH = (SIZE.frameMini * 33.5) / 26.7;

describe("the box under the frames of the row", () => {
  it("is as tall as the tallest drawn frame of the row, never taller than needed", async () => {
    const { view, store } = await mount("default", "narrow");
    await settle(view);
    const frames = store.state.frames.filter((f) => view.shadowRoot!.querySelector(`.card[data-id="${f.info.device_id}"]`));
    expect(frames.length).toBeGreaterThan(1);
    const longest = homeLongest(store.state.frames);
    const drawn = frames.map((f) => geometryOf(frameLook(f.info)).h * slotScale(frameLook(f.info), SIZE.frameMini, longest));
    const box = cardRowHeight(frames, store);
    expect(box).toBe(Math.ceil(Math.max(...drawn)));
    expect(box, "the old box was 55 px above the frames of this row").toBeLessThan(PORTRAIT_AT_CARD_WIDTH - 20);
    const row = view.shadowRoot!.querySelector<HTMLElement>(".frames-here .row")!;
    expect(row.style.getPropertyValue("--_frame-box")).toBe(`${box}px`);
    expect(css).toMatch(/\.card \.frame-wrap \{[^}]*height: var\(--_frame-box\)/);
  });

  it("is nothing for a row without frames", async () => {
    const { store } = await mount("default", "narrow");
    expect(cardRowHeight([], store)).toBe(0);
  });
});

describe("the heading of the frame row", () => {
  const head = (plain: boolean): HTMLElement => {
    const host = document.createElement("div");
    render(
      rowHead(plain, () => undefined),
      host,
    );
    return host;
  };

  it("keeps the last word and the help mark in one piece, so the mark follows the text and never stands alone", () => {
    const h2 = head(false).querySelector("h2")!;
    const tail = h2.querySelector(".tail")!;
    expect(tail.querySelector("af-help")).not.toBeNull();
    expect(tail.textContent).toBe("Wand");
    expect(h2.textContent?.replace(/\s+/g, " ").trim()).toBe("Rahmen an dieser Wand");
    expect(css).toMatch(/\.row-head h2 \.tail \{[^}]*white-space: nowrap/);
  });

  it("does the same in English", () => {
    setLanguage("en", "24");
    expect(head(false).querySelector(".tail")!.textContent).toBe("wall");
    setLanguage("de", "24");
  });

  it("is a block of text, not a flex box that fills the free width and pushes the mark to its end", () => {
    expect(css).not.toMatch(/\.row-head h2 \{[^}]*display: inline-flex/);
  });

  it("has one help mark and the picker button", () => {
    const host = head(true);
    expect(host.querySelectorAll("af-help")).toHaveLength(1);
    expect(host.querySelector("af-button")).not.toBeNull();
  });
});
