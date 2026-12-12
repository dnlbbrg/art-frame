// @vitest-environment happy-dom
/**
 * A view that arrives on a cold chunk builds hidden behind the skeleton, then cross-fades in. The outlet must take
 * back only the two properties it set for that: the view's own inline styles stay. The wall sets its height inline
 * (it fills the layer on wide); losing it collapsed the stage to a strip above the tray.
 */
import { afterEach, describe, expect, it } from "vitest";
import { LitElement, html } from "lit";
import "../src/components/af-router-outlet";
import type { AfRouterOutlet } from "../src/components/af-router-outlet";
import { VIEWS } from "../src/views/registry";

class SizedPage extends LitElement {
  override connectedCallback(): void {
    super.connectedCallback();
    // like the wall's fit(): the view sizes itself from its layer as soon as it is connected
    this.style.height = "640px";
    this.style.setProperty("--_fill", "600px");
  }
  override render() {
    return html`<p>page</p>`;
  }
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("a view swapped in over its skeleton", () => {
  it("keeps the inline styles it set itself, only the outlet's position and opacity go", async () => {
    const outlet = document.createElement("af-router-outlet") as AfRouterOutlet;
    document.body.append(outlet);
    await outlet.updateComplete;
    let define: () => void = () => undefined;
    const loaded = new Promise<void>((ok) => (define = ok));
    const entry = {
      key: "sized",
      def: {
        tag: "af-sized-page",
        load: () => loaded,
        titleKey: "nav.wall",
        pageTitle: VIEWS.frames.pageTitle,
      },
      route: { section: "wall" as const, params: [], path: "/wall", query: {} },
      basePath: "/x",
    };
    const shown = outlet.show(entry, { direction: "none" });
    await new Promise((ok) => setTimeout(ok, 20));
    customElements.define("af-sized-page", SizedPage);
    define();
    await shown;
    const view = await new Promise<HTMLElement>((ok) => {
      const poll = (): void => {
        const el = outlet.shadowRoot!.querySelector<HTMLElement>("af-sized-page");
        if (el && !el.style.opacity && !outlet.shadowRoot!.querySelector("af-skeleton-gate")) ok(el);
        else setTimeout(poll, 10);
      };
      poll();
    });
    expect(view.style.height).toBe("640px");
    expect(view.style.getPropertyValue("--_fill")).toBe("600px");
    expect(view.style.position).toBe("");
    expect(view.style.opacity).toBe("");
  });
});
