// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { AfResizeHandle } from "../src/components/af-resize-handle";
import "../src/components/af-resize-handle";

const made: AfResizeHandle[] = [];
afterEach(() => made.splice(0).forEach((e) => e.remove()));

async function handle(set: Partial<AfResizeHandle>): Promise<AfResizeHandle> {
  const el = document.createElement("af-resize-handle") as AfResizeHandle;
  Object.assign(el, set);
  document.body.append(el);
  made.push(el);
  await el.updateComplete;
  return el;
}
const press = (el: AfResizeHandle, key: string, shiftKey = false): void => {
  el.shadowRoot!.querySelector("button")!.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));
};
const css = AfResizeHandle.styles
  .flat()
  .map((s) => ("cssText" in s ? s.cssText : ""))
  .join("\n")
  .replace(/\s+/g, " ");

describe("af-resize-handle", () => {
  it("fires af-nudge with the direction and a big step on Shift, and is a plain button without a value", async () => {
    const el = await handle({ corner: "se", label: "Rahmen skalieren" });
    const seen: unknown[] = [];
    el.addEventListener("af-nudge", (e) => seen.push((e as CustomEvent).detail));
    press(el, "ArrowLeft");
    press(el, "ArrowDown", true);
    press(el, "Enter");
    expect(seen).toEqual([
      { dx: -1, dy: 0, big: false },
      { dx: 0, dy: 1, big: true },
    ]);
    const button = el.shadowRoot!.querySelector("button")!;
    expect(button.getAttribute("role")).toBeNull();
    expect(button.getAttribute("aria-label")).toBe("Rahmen skalieren");
  });

  it("is a slider with aria-valuenow and moves its value along the axis inside the bounds", async () => {
    const el = await handle({ value: 50, min: 0, max: 60, step: 5, axis: "x" });
    const changes: number[] = [];
    el.addEventListener("af-change", (e) => changes.push((e as CustomEvent<number>).detail));
    const button = el.shadowRoot!.querySelector("button")!;
    expect(button.getAttribute("role")).toBe("slider");
    press(el, "ArrowRight");
    press(el, "ArrowRight");
    press(el, "ArrowUp");
    press(el, "ArrowLeft", true);
    await el.updateComplete;
    expect(changes).toEqual([55, 60, 10]);
    expect(button.getAttribute("aria-valuenow")).toBe("10");
    expect(button.getAttribute("aria-valuemax")).toBe("60");
  });

  it("keeps a corner knob out of the tab order on request and scales it with the handle token", async () => {
    const el = await handle({ corner: "nw", pointerOnly: true });
    expect(el.shadowRoot!.querySelector("button")!.getAttribute("tabindex")).toBe("-1");
    expect(css).toMatch(/button:hover \.knob \{ transform: scale\(var\(--af-handle-scale\)\)/);
    expect(css).toMatch(/touch-action: none/);
  });

  it("exposes a bar as the toggle of its panel", async () => {
    const el = await handle({ expandable: true, expanded: true, label: "Info" });
    expect(el.shadowRoot!.querySelector("button")!.getAttribute("aria-expanded")).toBe("true");
  });
});
