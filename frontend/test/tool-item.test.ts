// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import type { AfToolItem } from "../src/components/af-tool-item";
import "../src/components/af-tool-item";

async function mount(props: Partial<AfToolItem> = {}): Promise<AfToolItem> {
  const el = document.createElement("af-tool-item") as AfToolItem;
  Object.assign(el, { label: "Drehen", ...props });
  el.innerHTML = '<span slot="icon"><svg></svg></span>';
  document.body.append(el);
  await el.updateComplete;
  return el;
}
afterEach(() => document.body.replaceChildren());

describe("af-tool-item", () => {
  it("is the tab itself: role tab, aria-selected follows selected", async () => {
    const el = await mount();
    expect(el.getAttribute("role")).toBe("tab");
    expect(el.getAttribute("aria-selected")).toBe("false");
    el.selected = true;
    await el.updateComplete;
    expect(el.getAttribute("aria-selected")).toBe("true");
    expect(el.hasAttribute("selected")).toBe(true);
  });

  it("names the label and offers the icon slot", async () => {
    const el = await mount();
    expect(el.shadowRoot!.querySelector(".lbl")!.textContent).toBe("Drehen");
    expect(el.shadowRoot!.querySelector('slot[name="icon"]')).not.toBeNull();
  });

  it("draws the changed dot only while changed, hidden from a screen reader", async () => {
    const el = await mount();
    expect(el.shadowRoot!.querySelector(".dot")).toBeNull();
    el.changed = true;
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector(".dot")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("clicks on Enter and Space like a button", async () => {
    const el = await mount();
    let clicks = 0;
    el.addEventListener("click", () => (clicks += 1));
    for (const key of ["Enter", " ", "a"]) el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    expect(clicks).toBe(2);
  });
});
