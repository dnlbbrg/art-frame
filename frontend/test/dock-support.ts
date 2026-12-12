import { ContextProvider } from "@lit/context";
import type { DeliveryEntry } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import type { AfDock } from "../src/components/af-dock";
import "../src/components/af-dock";

export function delivery(id: string, phase: DeliveryEntry["phase"], overrides: Partial<DeliveryEntry> = {}): DeliveryEntry {
  return {
    id,
    device_id: "AA0000000001",
    image_id: "img-0001",
    variant_key: "v",
    priority: 0,
    phase,
    created_at: new Date(Date.now() - 20_000).toISOString(),
    updated_at: new Date(Date.now() - 5_000).toISOString(),
    source: "manual",
    fit: "cover",
    temporary_seconds: null,
    error: null,
    timings: {},
    image_title: `Bild ${id}`,
    image_thumb_url: null,
    image_avg_color: null,
    ...overrides,
  };
}

export async function mount(deliveries: DeliveryEntry[], size: PanelSize = "wide"): Promise<{ dock: AfDock; store: Store }> {
  setLanguage("de");
  const store = new Store();
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  document.body.append(host);
  const dock = document.createElement("af-dock") as AfDock;
  host.append(dock);
  // Bootstrap: deliveries that arrive with it are already running and never open the dock.
  for (const d of deliveries) store.applyDelivery(d);
  await dock.updateComplete;
  (store as unknown as { set(patch: object): void }).set({ status: "ready" });
  await dock.updateComplete;
  return { dock, store };
}
