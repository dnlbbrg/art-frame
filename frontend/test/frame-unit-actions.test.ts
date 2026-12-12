// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { createMockTransport } from "../src/data/mock";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { AfFrameUnit } from "../src/views/frames/frame-unit";
import "../src/views/frames/frame-unit";

async function unitFor(id: string): Promise<AfFrameUnit> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  const unit = document.createElement("af-frame-unit") as AfFrameUnit;
  unit.deviceId = id;
  host.append(unit);
  await unit.updateComplete;
  return unit;
}

const own = (): string => (AfFrameUnit.styles as unknown as { cssText?: string }[]).map((s) => s.cssText ?? "").join("\n");

describe("frame row: the fixed action line", () => {
  it("is in the row without any hover, in tab order after the open link", async () => {
    setLanguage("de");
    const root = (await unitFor("AA0000000001")).shadowRoot!;
    const actions = root.querySelector(".unit .label .actions");
    expect(actions).not.toBeNull();
    const order = [...root.querySelectorAll("a.hang, .actions af-button, .actions af-icon-button")].map((e) => e.localName + ":" + (e.getAttribute("label") ?? e.className));
    expect(order).toEqual(["a:hang", "af-button:", "af-icon-button:Voriges Bild", "af-icon-button:Nächstes Bild"]);
    const pick = root.querySelector(".actions af-button")!;
    expect(pick.getAttribute("variant")).toBe("quiet");
    expect(pick.textContent).toContain("Bild wählen");
  });

  it("has no floating cluster left: nothing is absolutely positioned or hidden until hover", async () => {
    const root = (await unitFor("AA0000000001")).shadowRoot!;
    expect(root.querySelector(".cluster")).toBeNull();
    expect(own()).not.toMatch(/\.cluster/);
    expect(own()).not.toMatch(/\.actions\s*\{[^}]*position:\s*absolute/);
  });

  it("names the stepping buttons in English too", async () => {
    setLanguage("en");
    const root = (await unitFor("AA0000000001")).shadowRoot!;
    const labels = [...root.querySelectorAll(".actions af-icon-button")].map((b) => b.getAttribute("label"));
    expect(labels).toEqual(["Previous image", "Next image"]);
    setLanguage("de");
  });

  it("keeps previous and next in sight but disabled while the frame is offline", async () => {
    const root = (await unitFor("AA0000000004")).shadowRoot!;
    const steps = [...root.querySelectorAll<HTMLElement & { disabled: boolean }>(".actions af-icon-button")];
    expect(steps).toHaveLength(2);
    expect(steps.every((b) => b.disabled)).toBe(true);
    expect(root.querySelector(".actions af-button")).not.toBeNull();
  });

  it("leaves the stepping buttons enabled on an online frame", async () => {
    const root = (await unitFor("AA0000000001")).shadowRoot!;
    const steps = [...root.querySelectorAll<HTMLElement & { disabled: boolean }>(".actions af-icon-button")];
    expect(steps.some((b) => b.disabled)).toBe(false);
  });
});
