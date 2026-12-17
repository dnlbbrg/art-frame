// @vitest-environment happy-dom
// The first run lowers the bottom navigation and hosts its first delivery only while it is on screen.
// The router outlet keeps a left page connected as a hidden layer, so leaving must not wait for a disconnect.
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { layerPhaseContext, type LayerPhase } from "../src/data/activity";
import { createMockTransport } from "../src/data/mock";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { PROGRESS_KEY } from "../src/views/onboarding/logic";
import type { AfViewOnboarding } from "../src/views/onboarding/onboarding-view";
import "../src/views/onboarding/onboarding-view";

beforeAll(() => setLanguage("de"));
afterEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

async function settle(el: { updateComplete: Promise<unknown> }): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 0));
  }
}

async function open() {
  localStorage.setItem(PROGRESS_KEY, JSON.stringify({ step: "image", done: [], later: false, finished: false }));
  const store = new Store();
  await store.start(createMockTransport({ fixture: "default", delayScale: 0 }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "narrow" });
  const phase = new ContextProvider(host, { context: layerPhaseContext, initialValue: "active" as LayerPhase });
  let hidden = 0;
  host.addEventListener("af-chrome-hide", (e) => (hidden += (e as CustomEvent<boolean>).detail ? 1 : -1));
  const el = document.createElement("af-view-onboarding") as AfViewOnboarding;
  host.append(el);
  document.body.append(host);
  (el as unknown as { deliveryId: string }).deliveryId = store.state.deliveries[0]?.id ?? "delivery-1";
  await settle(el);
  const go = async (p: LayerPhase) => {
    phase.setValue(p);
    await settle(el);
  };
  return { el, store, go, hidden: () => hidden };
}

describe("onboarding view in a kept-alive layer", () => {
  it("raises the bottom navigation again as soon as the layer is hidden, while still connected", async () => {
    const rig = await open();
    expect(rig.hidden()).toBe(1);
    await rig.go("outgoing");
    await rig.go("hidden");
    expect(rig.el.isConnected).toBe(true);
    expect(rig.hidden()).toBe(0);
    await rig.go("active");
    expect(rig.hidden()).toBe(1);
  });

  it("gives the hosted delivery back to the dock when hidden and hosts it again on return", async () => {
    const rig = await open();
    const id = (rig.el as unknown as { deliveryId: string }).deliveryId;
    expect(rig.store.state.hosted).toBe(id);
    await rig.go("outgoing");
    // an outgoing layer still renders on store changes: it must not host again
    rig.store.hostDelivery("");
    (rig.el as unknown as { requestUpdate(): void }).requestUpdate();
    await settle(rig.el);
    expect(rig.store.state.hosted).toBe("");
    await rig.go("hidden");
    expect(rig.store.state.hosted).toBe("");
    await rig.go("active");
    expect(rig.store.state.hosted).toBe(id);
  });
});
