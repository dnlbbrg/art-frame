import { afterEach, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { BOOTSTRAP_TIMEOUT_MS, Store } from "../src/data/store";
import type { Transport } from "../src/data/transport";

interface Sent {
  type: string;
  payload: unknown;
}

function spy(fixture: string, sent: Sent[]): Transport {
  const mock = createMockTransport({ delayScale: 0, fixture });
  return {
    ...mock,
    call: (async (type: string, payload: unknown) => {
      sent.push({ type, payload });
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
    subscribe: mock.subscribe,
  };
}

afterEach(() => vi.useRealTimers());

describe("empty-states-backend", () => {
  it("A1: rescanFrames sends Home Assistant's call_service with the entry id", async () => {
    const sent: Sent[] = [];
    const store = new Store();
    await store.start(spy("rescanNone", sent));
    expect(store.state.entryId).toBe("mock-entry");
    expect(await store.rescanFrames()).toBe(false);
    expect(sent.find((s) => s.type === "call_service")?.payload).toEqual({
      domain: "homeassistant",
      service: "reload_config_entry",
      service_data: { entry_id: "mock-entry" },
    });
  });

  it("A1: rescanFrames answers true when frames exist after the reload", async () => {
    const store = new Store();
    await store.start(spy("default", []));
    expect(await store.rescanFrames()).toBe(true);
  });

  it("A1: rescanFrames refuses for a non admin and sends nothing", async () => {
    const sent: Sent[] = [];
    const store = new Store();
    await store.start(spy("default", sent));
    (store as unknown as { state: { isAdmin: boolean } }).state.isAdmin = false;
    expect(await store.rescanFrames()).toBe(false);
    expect(sent.some((s) => s.type === "call_service")).toBe(false);
  });

  it("A7: the bootstrap fails after 10 s without an answer", async () => {
    vi.useFakeTimers();
    const store = new Store();
    const started = store.start(spy("booting", []));
    await vi.advanceTimersByTimeAsync(BOOTSTRAP_TIMEOUT_MS - 1);
    expect(store.state.status).toBe("booting");
    await vi.advanceTimersByTimeAsync(1);
    await started;
    expect(BOOTSTRAP_TIMEOUT_MS).toBe(10_000);
    expect(store.state.status).toBe("failed");
    expect(store.state.error).toBeTruthy();
  });
});
