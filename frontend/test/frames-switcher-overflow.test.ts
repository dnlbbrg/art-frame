// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { AfFrameDetail } from "../src/views/frames/frame-detail";
import { fadeEdges, showCurrent } from "../src/views/frames/switcher-scroll";

/** A strip of `total` px content in a `visible` px box at scroll `left`, the current mini at [from, to] of the content. */
function strip(total: number, visible: number, left: number, current?: [number, number]): HTMLElement {
  const el = document.createElement("nav");
  let scroll = left;
  Object.defineProperties(el, {
    scrollWidth: { get: () => total },
    clientWidth: { get: () => visible },
    scrollLeft: { get: () => scroll, set: (v: number) => (scroll = v) },
  });
  el.getBoundingClientRect = () => new DOMRect(0, 0, visible, 44);
  if (current) {
    const a = document.createElement("a");
    a.setAttribute("aria-current", "page");
    a.getBoundingClientRect = () => new DOMRect(current[0] - scroll, 0, current[1] - current[0], 44);
    el.append(a);
  }
  return el;
}

describe("frame switcher with more frames than the row holds", () => {
  it("scrolls the strip in place instead of widening the page", () => {
    const css = AfFrameDetail.styles.map((s) => String((s as { cssText?: string }).cssText ?? "")).join("\n");
    const rule = /\.switcher \{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(rule).toContain("overflow-x: auto");
    expect(rule).toContain("min-width: 0");
  });

  it("fades the edge that has more frames", () => {
    const start = strip(600, 300, 0);
    fadeEdges(start);
    expect([start.classList.contains("fade-start"), start.classList.contains("fade-end")]).toEqual([false, true]);
    const end = strip(600, 300, 300);
    fadeEdges(end);
    expect([end.classList.contains("fade-start"), end.classList.contains("fade-end")]).toEqual([true, false]);
  });

  it("brings the open frame's mini into view", () => {
    const el = strip(600, 300, 0, [520, 564]);
    showCurrent(el);
    expect(el.scrollLeft).toBe(264);
    expect(el.classList.contains("fade-start")).toBe(true);
  });
});
