// @vitest-environment happy-dom
/**
 * The delivery dock's strip belongs to a page's own layer, never to `main`: a padding or a custom property that flips
 * on `main` with every page change resized the hidden pages and restyled every element of every page (90 ms at 4x CPU).
 */
import { afterEach, describe, expect, it } from "vitest";
import { LitElement, html } from "lit";
import "../src/components/af-router-outlet";
import type { AfRouterOutlet } from "../src/components/af-router-outlet";
import { layerKey, parseRoute } from "../src/nav";
import { outletStyles } from "../src/components/af-router-outlet-styles";

class DockPage extends LitElement {
  override render() {
    return html`<p>page</p>`;
  }
}
customElements.define("af-dock-page", DockPage);

afterEach(() => {
  document.body.replaceChildren();
});

const entryFor = (path: string) => {
  const route = parseRoute(path);
  return { key: layerKey(route), def: { tag: "af-dock-page", load: () => Promise.resolve(), titleKey: "nav.wall" }, route, basePath: "/x" };
};

describe("the layer of a page that runs under the dock", () => {
  it("has the class own-dock for the wall and a frame's page, not for the lists", async () => {
    const outlet = document.createElement("af-router-outlet") as AfRouterOutlet;
    document.body.append(outlet);
    await outlet.updateComplete;
    for (const path of ["/wall", "/frames", "/frames/AA0000000001", "/library"]) await outlet.show(entryFor(path), { direction: "none", instant: true });
    const own = [...outlet.shadowRoot!.querySelectorAll<HTMLElement>("section.layer")].map((l) => [l.dataset.key, l.classList.contains("own-dock")]);
    expect(Object.fromEntries(own)).toEqual({ wall: true, frames: false, "frames/detail": true, library: false });
  });

  it("is kept clear of the strip by the layer itself: a page that runs under the dock keeps the full height", () => {
    const css = outletStyles.cssText;
    expect(css).toMatch(/\.layer\s*\{[^}]*inset:\s*0 0 var\(--af-dock-reserve, 0px\)/);
    expect(css).toMatch(/\.layer\.own-dock\s*\{[^}]*bottom:\s*0;[^}]*--af-dock-h:\s*var\(--af-dock-reserve, 0px\)/);
    // a selection bar lifts the dock: the page in view ends above it, and without a dock nothing is taken
    expect(css).toMatch(
      /\.layer\[data-state="active"\]:not\(\.own-dock\)\s*\{[^}]*bottom:\s*min\(99 \* var\(--af-dock-reserve, 0px\), var\(--af-dock-reserve, 0px\) \+ var\(--af-selbar-lift, 0px\)\)/,
    );
  });
});
