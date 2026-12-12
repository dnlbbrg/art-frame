// @vitest-environment happy-dom
/** The Rahmen page: heading size, untitled captions, the lagging report line. */
import { ContextProvider } from "@lit/context";
import { describe, expect, it } from "vitest";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage, t } from "../src/i18n";
import { AfBatteryOverview } from "../src/views/frames/battery-overview";
import type { AfViewFrames } from "../src/views/frames/frames-view";
import "../src/views/frames/frames-view";

(HTMLElement.prototype as { animate?: unknown }).animate = undefined;

describe("frames page", () => {
  it("Akkus heading uses the section type like every other section heading", () => {
    const css = AfBatteryOverview.styles.toString();
    expect(css).toMatch(/h2\s*\{[^}]*var\(--af-type-section\)/);
    expect(css).not.toContain("--af-type-title");
  });

  it("library tiles on the Rahmen page: a title in the strong face, an untitled one a quiet useful line, never the untitled word", async () => {
    setLanguage("de");
    const store = new Store();
    await store.start(createMockTransport({ delayScale: 0, fixture: "framepics" }));
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
    document.body.append(host);
    const v = document.createElement("af-view-frames") as AfViewFrames;
    Object.assign(v, { route: { section: "frames", params: [], path: "/frames", query: {} }, basePath: "/af" });
    host.append(v);
    for (let i = 0; i < 6; i += 1) {
      await v.updateComplete;
      await new Promise((ok) => setTimeout(ok, 0));
    }
    // the tray is its own element (never a wall of "Bild ohne Titel")
    const tray = v.shadowRoot!.querySelector<HTMLElement & { updateComplete: Promise<unknown> }>("af-frames-tray")!;
    await tray.updateComplete;
    const lines = [...tray.shadowRoot!.querySelectorAll<HTMLElement>(".line[data-title]")];
    expect(lines.length).toBeGreaterThan(0);
    for (const el of lines) expect(el.dataset.title).not.toBe(t("common.untitled"));
    expect(lines.some((el) => el.classList.contains("titled"))).toBe(true);
    expect(lines.some((el) => !el.classList.contains("titled"))).toBe(true);
  });

  it("the lagging report text does not repeat the poll time or start with Zuletzt", () => {
    setLanguage("de");
    expect(t("frame.mayLag.text")).not.toMatch(/^Zuletzt|\d:\d\d/);
    setLanguage("en");
    expect(t("frame.mayLag.text")).not.toMatch(/^Last|\d:\d\d/);
    setLanguage("de");
  });
});
