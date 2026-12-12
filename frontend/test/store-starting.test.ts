// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { STARTING_RETRY_MS, Store } from "../src/data/store";
import { ApiError, type Transport } from "../src/data/transport";
import { createWsTransport } from "../src/data/ws";

/** The mock behind a switch: while `starting` holds, every integration command answers `not_ready` like the backend. */
function restartingTransport() {
  const mock = createMockTransport({ delayScale: 0 });
  const control = { starting: true, bootstraps: 0, subscribes: 0, unsubscribes: 0 };
  const transport: Transport = {
    ...mock,
    call: (type, payload) => {
      if (type === "artframe_studio/bootstrap") control.bootstraps++;
      if (control.starting && type.startsWith("artframe_studio/")) return Promise.reject(new ApiError("Art Frame Studio is starting", "not_ready"));
      return mock.call(type, payload);
    },
    subscribe: async (handler) => {
      control.subscribes++;
      if (control.starting) throw new ApiError("Art Frame Studio is starting", "not_ready");
      const off = await mock.subscribe(handler);
      return () => {
        control.unsubscribes++;
        off();
      };
    },
  };
  return { transport, control };
}

/** Let the mock's zero delays run (a zero timeout set inside a tick waits 1 ms): 20 ms, far below any retry pause. */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await vi.advanceTimersByTimeAsync(1);
}

async function started(store: Store, transport: Transport): Promise<void> {
  const run = store.start(transport);
  await flush();
  await run;
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("store while the integration starts", () => {
  it("shows starting, asks again with a growing pause and then renders the data", async () => {
    const { transport, control } = restartingTransport();
    const store = new Store();
    await started(store, transport);
    expect(store.state.status).toBe("starting");
    expect(store.state.error).toBeNull();
    expect(control.bootstraps).toBe(1);

    await vi.advanceTimersByTimeAsync(STARTING_RETRY_MS[0] - 100);
    expect(control.bootstraps).toBe(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(control.bootstraps).toBe(2);
    // the second pause is longer than the first
    await vi.advanceTimersByTimeAsync(STARTING_RETRY_MS[1] - 200);
    expect(control.bootstraps).toBe(2);
    expect(store.state.status).toBe("starting");

    control.starting = false;
    await vi.advanceTimersByTimeAsync(200);
    await flush();
    expect(control.bootstraps).toBe(3);
    expect(store.state.status).toBe("ready");
    expect(store.state.frames.length).toBeGreaterThan(0);
    expect(control.subscribes).toBe(1);
    // quiet: no toast, and no further attempt once ready
    expect(store.state.toasts).toEqual([]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(control.bootstraps).toBe(3);
    store.stop();
  });

  it("the pause stops growing at its last step", async () => {
    const { transport, control } = restartingTransport();
    const store = new Store();
    await started(store, transport);
    const total = STARTING_RETRY_MS.reduce((a, b) => a + b, 0);
    await vi.advanceTimersByTimeAsync(total);
    expect(control.bootstraps).toBe(STARTING_RETRY_MS.length + 1);
    await vi.advanceTimersByTimeAsync(STARTING_RETRY_MS.at(-1)!);
    expect(control.bootstraps).toBe(STARTING_RETRY_MS.length + 2);
    store.stop();
    // stopped: no attempt is left behind
    await vi.advanceTimersByTimeAsync(60_000);
    expect(control.bootstraps).toBe(STARTING_RETRY_MS.length + 2);
  });

  it("a ready panel keeps its data through a restart and renews its subscription once started", async () => {
    const { transport, control } = restartingTransport();
    control.starting = false;
    const store = new Store();
    await started(store, transport);
    expect(store.state.status).toBe("ready");
    const frames = store.state.frames;

    // Home Assistant restarts: the socket drops, comes back, the integration is still setting up
    control.starting = true;
    store.setConnected(false);
    store.setConnected(true);
    await flush();
    expect(store.state.status).toBe("ready");
    expect(store.state.frames).toBe(frames);
    expect(store.state.toasts).toEqual([]);

    control.starting = false;
    await vi.advanceTimersByTimeAsync(STARTING_RETRY_MS[0]);
    await flush();
    expect(store.state.status).toBe("ready");
    expect(control.unsubscribes).toBe(1);
    expect(control.subscribes).toBe(2);
    store.stop();
  });

  it("ending a subscription the restarted server no longer knows stays quiet", async () => {
    const unhandled: unknown[] = [];
    const note = (reason: unknown): void => void unhandled.push(reason);
    process.on("unhandledRejection", note);
    const transport = createWsTransport(() => ({
      connection: {
        subscribeMessage: async () => () => Promise.reject(new Error("Subscription not found")),
        sendMessagePromise: async () => undefined as never,
      },
    }));
    const off = await transport.subscribe(() => undefined);
    off();
    vi.useRealTimers();
    await new Promise((r) => setTimeout(r, 10));
    process.off("unhandledRejection", note);
    expect(unhandled).toEqual([]);
  });
});
