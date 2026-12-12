// @vitest-environment happy-dom
// Library polish: one group label style, one x for the send sheet's frame names, the phone row's
// gutter, and no success toast for a send (the dock's ticket carries it).
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { sizeContext, type PanelSize } from "../../src/data/layout";
import { createMockTransport } from "../../src/data/mock";
import { Store, storeContext } from "../../src/data/store";
import { setLanguage } from "../../src/i18n";
import { parseRoute } from "../../src/nav";
import "../../src/views/library/strings";

type Styled = { styles: unknown };
let rail: Styled;
let send: Styled;
let view: Styled;

beforeAll(async () => {
  globalThis.ResizeObserver ??= class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
  setLanguage("de");
  rail = (await import("../../src/views/library/lib-rail")).LibRail;
  send = (await import("../../src/views/library/lib-send")).LibSend;
  view = (await import("../../src/views/library/library-view")).AfViewLibrary;
});
afterEach(() => document.body.replaceChildren());

const cssOf = (c: Styled): string =>
  ([c.styles].flat(Infinity) as { cssText?: string }[])
    .map((s) => s.cssText ?? "")
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

const rule = (css: string, selector: string): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|\\}) ?${esc} \\{([^{}]*)\\}`).exec(css)?.[1] ?? "";
};

type View = HTMLElement & { route: unknown; updateComplete: Promise<boolean> };

async function mount(path: string, fixture: string, size: PanelSize): Promise<{ store: Store; view: View }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  const el = document.createElement("af-view-library") as unknown as View;
  el.route = parseRoute(path);
  host.append(el);
  document.body.append(host);
  for (let i = 0; i < 20; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
    await el.updateComplete;
  }
  return { store, view: el };
}

describe("one group label style", () => {
  it("the rail's group heading is plain meta in text-2, like the filter register's legend", () => {
    const h2 = rule(cssOf(rail), "h2");
    expect(h2).toMatch(/font: var\(--af-type-meta\)/);
    expect(h2).toMatch(/color: var\(--af-text-2\)/);
    expect(h2).not.toMatch(/font-weight/);
  });
});

describe("send sheet rows", () => {
  it("every frame glyph sits centred in one fixed 36 px lead box", () => {
    const lead = rule(cssOf(send), ".lead");
    expect(lead).toMatch(/flex: none/);
    expect(lead).toMatch(/place-items: center/);
    expect(lead).toMatch(/inline-size: calc\(var\(--af-space-8\) \+ var\(--af-space-1\)\)/);
    expect(rule(cssOf(send), ".mini")).toBe("");
  });

  it("the split send button fills the footer row its wrapper takes on a phone", () => {
    expect(rule(cssOf(send), ".send af-send-button")).toMatch(/flex: 1/);
  });
});

describe("phone album row", () => {
  it("keeps the full gutter on the right when the count ends the row", () => {
    expect(rule(cssOf(view), ".top .row.text-end")).toMatch(/padding-inline-end: var\(--af-gutter\)/);
  });

  it("marks the row text-end only while the filter button is hidden", async () => {
    const empty = await mount("/library", "nopictures", "narrow");
    const row = empty.view.shadowRoot!.querySelector(".top .row")!;
    expect(row.classList.contains("text-end")).toBe(!row.querySelector("af-icon-button.filter"));
    expect(row.classList.contains("text-end")).toBe(true);
    const full = await mount("/library", "default", "narrow");
    const row2 = full.view.shadowRoot!.querySelector(".top .row")!;
    expect(row2.querySelector("af-icon-button.filter")).not.toBeNull();
    expect(row2.classList.contains("text-end")).toBe(false);
  });
});

describe("a send from the sheet", () => {
  it("closes the sheet without a toast", async () => {
    const { store, view: el } = await mount("/library", "default", "wide");
    const toast = vi.spyOn(store, "toast");
    const sheet = el.shadowRoot!.querySelector("lib-send")!;
    sheet.dispatchEvent(new CustomEvent("lib-sent", { detail: { count: 3 } }));
    await el.updateComplete;
    expect(toast).not.toHaveBeenCalled();
  });
});
