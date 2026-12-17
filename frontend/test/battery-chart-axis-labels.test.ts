// @vitest-environment happy-dom
/** The battery chart's date labels stand only where they have room beside "Today". */
import { ContextProvider } from "@lit/context";
import { describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import "../src/views/frames/frame-detail";

type Chart = HTMLElement & { updateComplete: Promise<unknown>; plotW: number };

async function chart(deviceId = "AA0000000001"): Promise<Chart> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "battery" }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  const el = document.createElement("af-frame-detail") as AfFrameDetail;
  el.deviceId = deviceId;
  host.append(el);
  await vi.waitFor(() => expect(el.shadowRoot!.querySelector("af-battery-chart")).toBeTruthy());
  const c = el.shadowRoot!.querySelector("af-battery-chart") as unknown as Chart;
  await c.updateComplete;
  return c;
}

const labels = (c: Chart): string[] => [...c.shadowRoot!.querySelectorAll(".xl")].map((el) => el.textContent!.trim());

describe("the battery chart axis labels", () => {
  it("drops the first date on a plot too narrow to hold it beside Today and keeps it on a wide one", async () => {
    const c = await chart();
    c.plotW = 900;
    await c.updateComplete;
    expect(c.shadowRoot!.querySelector(".xl.l")).not.toBeNull();
    c.plotW = 200;
    await c.updateComplete;
    expect(labels(c)).toContain("Today");
    expect(c.shadowRoot!.querySelector(".xl.l")).toBeNull();
  });
});

describe("the room above the battery chart", () => {
  const marked = (c: Chart): boolean => c.shadowRoot!.querySelector(".chart")!.classList.contains("marked");
  const drawn = (c: Chart): boolean => c.shadowRoot!.querySelector(".mk") !== null;

  it("holds the line of the marker label only when the marker is drawn", async () => {
    const seen = new Set<boolean>();
    for (const id of ["AA0000000001", "AA0000000002", "AA0000000003"]) {
      const c = await chart(id);
      expect(marked(c)).toBe(drawn(c));
      seen.add(drawn(c));
      document.body.replaceChildren();
    }
    // and the room is the CSS of that class: the flow gap alone otherwise
    const css = (customElements.get("af-battery-chart") as unknown as { styles: unknown[] }).styles
      .flat(Infinity)
      .map((x) => (x as { cssText?: string }).cssText ?? "")
      .join(" ");
    expect(css).toMatch(/\.chart \{[^}]*margin: var\(--af-info-flow\) 0/);
    expect(css).toMatch(/\.chart\.marked \{[^}]*margin-top: var\(--af-space-8\)/);
    // the check means something only when both kinds of chart were looked at
    expect([...seen].sort()).toEqual([false, true]);
  });
});
