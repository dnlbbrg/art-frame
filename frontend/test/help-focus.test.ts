// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ContextProvider } from "@lit/context";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { deepActiveElement } from "../src/styles/focus";
import type { AfShowsEditor } from "../src/views/frames/shows-editor";
import "../src/components/af-tooltip";
import "../src/views/frames/shows-editor";

beforeAll(() => setLanguage("de"));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("help tooltips and the first focus of a dialog", () => {
  it("a tooltip opens for Tab focus, not for focus a script moves", async () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, sel: string) {
      return sel === ":focus-visible" ? true : Element.prototype.matches.call(this, sel);
    });
    vi.useFakeTimers();
    const tooltip = document.createElement("af-tooltip");
    tooltip.setAttribute("text", "Anleitung: Modus");
    const link = document.createElement("a");
    link.href = "#";
    tooltip.append(link);
    document.body.append(tooltip);
    await tooltip.updateComplete;
    link.focus();
    await vi.advanceTimersByTimeAsync(50);
    expect(tooltip.shadowRoot!.querySelector(".tip")).toBeNull();
    link.blur();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab" }));
    link.focus();
    await vi.advanceTimersByTimeAsync(50);
    expect(tooltip.shadowRoot!.querySelector(".tip")).not.toBeNull();
  });

  it("the Diashow editor opens on its heading, not on the help button next to the switch", async () => {
    const mock = createMockTransport({ delayScale: 0, fixture: "sourceOwnAlbums" });
    const store = new Store();
    await store.start(mock);
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    document.body.append(host);
    const el = document.createElement("af-shows-editor") as AfShowsEditor;
    el.deviceId = "AA0000000003";
    el.basePath = "/artframe";
    host.append(el);
    el.open = true;
    await vi.waitFor(() => expect(deepActiveElement()?.localName).toBe("h2"));
    expect(deepActiveElement()?.closest("af-help")).toBeNull();
  });
});
