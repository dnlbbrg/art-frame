// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import type { DeliveryEntry, LiveEvent } from "../src/api/contract";
import { createMockTransport } from "../src/data/mock";
import { Store } from "../src/data/store";
import { ApiError, type Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";

/** The mock behind switches; `calls` lists the commands and subscriptions in the order the store sent them. */
function watchedTransport() {
  const mock = createMockTransport({ delayScale: 0 });
  const control = {
    calls: [] as string[],
    handler: null as ((e: LiveEvent) => void) | null,
    /** The server takes a subscription in when its message arrives, a little after it was sent; it answers in order. */
    registering: null as Promise<void> | null,
    /** Runs right after a bootstrap answer went out, like an event that follows the snapshot on the wire. */
    afterBootstrap: null as (() => void) | null,
    /** The integration has no entry yet: the bootstrap says "not set up" and the subscription is refused. */
    notSetUp: false,
  };
  const transport: Transport = {
    ...mock,
    call: async (type, payload) => {
      control.calls.push(type);
      if (type === "artframe_studio/bootstrap") await control.registering;
      if (type === "artframe_studio/bootstrap" && control.notSetUp) return { ...((await mock.call(type, payload)) as object), configured: false, frames: [] } as never;
      const reply = await mock.call(type, payload);
      if (type === "artframe_studio/bootstrap") setTimeout(() => control.afterBootstrap?.(), 1);
      return reply;
    },
    subscribe: async (handler) => {
      control.calls.push("subscribe");
      if (control.notSetUp) throw new ApiError("not loaded", "service_validation_error");
      control.registering = new Promise((r) => setTimeout(r, 5)).then(() => void (control.handler = handler));
      await control.registering;
      return mock.subscribe(handler);
    },
  };
  return { transport, control };
}

describe("the first load", () => {
  it("subscribes before it asks for the snapshot, so nothing after the snapshot is lost", async () => {
    const { transport, control } = watchedTransport();
    const store = new Store();
    await store.start(transport);
    expect(control.calls.indexOf("subscribe")).toBeGreaterThanOrEqual(0);
    expect(control.calls.indexOf("subscribe")).toBeLessThan(control.calls.indexOf("artframe_studio/bootstrap"));
    store.stop();
  });

  it("shows a delivery that finished right after the snapshot", async () => {
    const { transport, control } = watchedTransport();
    const store = new Store();
    await store.start(transport);
    const waiting = store.state.deliveries.find((d) => d.phase !== "shown" && d.phase !== "failed");
    store.stop();

    const again = new Store();
    const done: DeliveryEntry = { ...(waiting ?? store.state.deliveries[0]!), phase: "shown", updated_at: new Date(Date.now() + 60_000).toISOString() };
    control.handler = null;
    control.registering = null;
    control.afterBootstrap = () => control.handler?.({ type: "delivery", delivery: done });
    await again.start(transport);
    await new Promise((r) => setTimeout(r, 5));
    expect(again.state.deliveries.find((d) => d.id === done.id)?.phase).toBe("shown");
    again.stop();
  });
});

describe("signed links that run out", () => {
  it("asks for the tidy preview again, its pictures carry links too", async () => {
    const { transport, control } = watchedTransport();
    const store = new Store();
    await store.start(transport);
    (store as unknown as { set(p: object): void }).set({ tidy: { ...(await store.actions.tidy("status")), plan: { summary: {}, groups: [], titles: [] } } });
    control.calls.length = 0;
    await store.refreshSigned();
    expect(control.calls).toContain("artframe_studio/library/tidy");
    store.stop();
  });
});

describe("a panel opened before the integration was set up", () => {
  it("subscribes after the rescan found the frames", async () => {
    const { transport, control } = watchedTransport();
    control.notSetUp = true;
    const store = new Store();
    await store.start(transport);
    expect(store.state.status).toBe("not-set-up");
    (store as unknown as { state: { isAdmin: boolean; entryId: string } }).state.isAdmin = true;
    (store as unknown as { state: { isAdmin: boolean; entryId: string } }).state.entryId = "mock-entry";

    control.notSetUp = false;
    expect(await store.rescanFrames()).toBe(true);
    expect(control.handler).not.toBeNull();
    store.stop();
  });
});

describe("a reload of the integration", () => {
  it("loads the data again when the subscription reports it", async () => {
    const { transport, control } = watchedTransport();
    const store = new Store();
    await store.start(transport);
    const before = control.calls.filter((c) => c === "artframe_studio/bootstrap").length;
    control.handler?.({ type: "reloaded" });
    await new Promise((r) => setTimeout(r, 5));
    expect(control.calls.filter((c) => c === "artframe_studio/bootstrap").length).toBe(before + 1);
    store.stop();
  });
});

describe("the store's language listener", () => {
  it("lives only while the store runs", async () => {
    const { transport } = watchedTransport();
    const store = new Store();
    await store.start(transport);
    const place = { ...store.state.places[0]!, default_name: "home" };
    (store as unknown as { state: { places: unknown[] } }).state.places = [place];
    setLanguage("en");
    setLanguage("de");
    const running = store.state.places[0];
    expect(running).not.toBe(place); // followed the switch

    store.stop();
    const stopped = store.state.places[0];
    setLanguage("en");
    expect(store.state.places[0]).toBe(stopped); // a stopped store is not reachable through the language any more
    setLanguage("de");
  });
});
