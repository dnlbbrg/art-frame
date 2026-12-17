// @vitest-environment happy-dom
/** A screen reader hears the dock's top job and its phase: a polite status line that exists before the first job and outlasts the last one. */
import { describe, expect, it } from "vitest";
import { delivery, mount } from "./dock-support";

const live = (root: ShadowRoot): HTMLElement => root.querySelector<HTMLElement>('[role="status"]')!;

describe("the dock's status line", () => {
  it("says the top job's title and phase, outside the bar's button, on every width", async () => {
    for (const size of ["wide", "narrow"] as const) {
      const { dock } = await mount([delivery("a", "uploading")], size);
      expect(live(dock.shadowRoot!).textContent).toMatch(/^Bild a: .+/);
      expect(live(dock.shadowRoot!).closest("button")).toBeNull();
      document.body.innerHTML = "";
    }
  });

  it("is the same element when the phase changes, so the change is announced", async () => {
    const { dock, store } = await mount([delivery("a", "uploading")]);
    const before = live(dock.shadowRoot!);
    const said = before.textContent;
    store.applyDelivery(delivery("a", "failed"));
    await dock.updateComplete;
    expect(live(dock.shadowRoot!)).toBe(before);
    expect(before.textContent).not.toBe(said);
  });

  it("is there and empty while no delivery runs", async () => {
    const { dock } = await mount([]);
    expect(live(dock.shadowRoot!).textContent).toBe("");
    expect(dock.shadowRoot!.querySelector(".summary")).toBeNull();
  });
});
