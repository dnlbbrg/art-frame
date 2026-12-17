// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { BOOTSTRAP_TIMEOUT_MS, STARTING_RETRY_MS, Store } from "../src/data/store";
import { ApiError, type Transport } from "../src/data/transport";
import { createWsTransport } from "../src/data/ws";

/**
 * The mock behind switches. While `starting` holds, every integration command answers with `code` like the backend
 * (`not_ready` while the integration loads, `unknown_command` before it registered its commands). `hold` makes the
 * bootstrap wait for a promise, `subscribeHold` the subscription, `subscribeDown` refuses only the subscription.
 * `subscribes` counts every attempt (the store subscribes before it bootstraps), `live` the subscriptions that were granted.
 */
function restartingTransport() {
  const mock = createMockTransport({ delayScale: 0 });
  const control = {
    starting: true,
    code: "not_ready",
    hold: null as Promise<void> | null,
    subscribeHold: null as Promise<void> | null,
    subscribeDown: false,
    bootstraps: 0,
    subscribes: 0,
    live: 0,
    unsubscribes: 0,
  };
  const transport: Transport = {
    ...mock,
    call: async (type, payload) => {
      if (type === "artframe_studio/bootstrap") {
        control.bootstraps++;
        await control.hold;
      }
      if (control.starting && type.startsWith("artframe_studio/")) throw new ApiError("Art Frame Studio is starting", control.code);
      return mock.call(type, payload);
    },
    subscribe: async (handler) => {
      control.subscribes++;
      await control.subscribeHold;
      if (control.starting || control.subscribeDown) throw new ApiError("Art Frame Studio is starting", control.code);
      control.live++;
      const off = await mock.subscribe(handler);
      return () => {
        control.unsubscribes++;
        off();
      };
    },
  };
  return { transport, control };
}

/** A promise settled from outside, for holding a request until the test lets it go. */
function gate(): { promise: Promise<void>; open: () => void } {
  let open = (): void => undefined;
  const promise = new Promise<void>((resolve) => (open = resolve));
  return { promise, open };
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
    expect(control.live).toBe(1);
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

describe("store renews its live subscription after a restart", () => {
  it("treats unknown_command like not_ready: shows starting, then loads and subscribes", async () => {
    const { transport, control } = restartingTransport();
    control.code = "unknown_command";
    const store = new Store();
    await started(store, transport);
    expect(store.state.status).toBe("starting");
    control.starting = false;
    await vi.advanceTimersByTimeAsync(STARTING_RETRY_MS[0]);
    await flush();
    expect(store.state.status).toBe("ready");
    expect(control.live).toBe(1);
    store.stop();
  });

  it("still fails a first load that answers with any other code", async () => {
    const { transport, control } = restartingTransport();
    control.code = "unknown";
    const store = new Store();
    await started(store, transport);
    expect(store.state.status).toBe("failed");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(control.bootstraps).toBe(1);
  });

  it("a ready panel whose socket came back before the commands were registered subscribes again", async () => {
    const { transport, control } = restartingTransport();
    control.starting = false;
    const store = new Store();
    await started(store, transport);
    const frames = store.state.frames;

    control.starting = true;
    control.code = "unknown_command";
    store.setConnected(false);
    store.setConnected(true);
    await flush();
    expect(store.state.status).toBe("ready");
    expect(store.state.frames).toBe(frames);

    control.starting = false;
    await vi.advanceTimersByTimeAsync(STARTING_RETRY_MS[0]);
    await flush();
    expect(control.subscribes).toBe(2);
    expect(control.unsubscribes).toBe(1);
    store.stop();
  });

  it("keeps asking when a retry gets no answer or a dropped connection instead of not_ready", async () => {
    const { transport, control } = restartingTransport();
    control.starting = false;
    const store = new Store();
    await started(store, transport);

    control.starting = true;
    store.setConnected(false);
    store.setConnected(true);
    await flush();
    const first = control.bootstraps;
    // the retry meets a bootstrap that never answers: it ends by the time limit and asks again
    const never = gate();
    control.hold = never.promise;
    await vi.advanceTimersByTimeAsync(STARTING_RETRY_MS[0] + BOOTSTRAP_TIMEOUT_MS + 100);
    expect(control.bootstraps).toBeGreaterThan(first);
    const second = control.bootstraps;
    control.hold = null;
    control.starting = false;
    await vi.advanceTimersByTimeAsync(STARTING_RETRY_MS[1] + 100);
    await flush();
    expect(control.bootstraps).toBeGreaterThan(second);
    expect(control.subscribes).toBe(2);
    expect(control.unsubscribes).toBe(1);
    expect(store.state.status).toBe("ready");
    store.stop();
  });

  it("renews the subscription when only the subscription is refused and the bootstrap works", async () => {
    const { transport, control } = restartingTransport();
    control.starting = false;
    const store = new Store();
    await started(store, transport);

    control.subscribeDown = true;
    store.setConnected(false);
    store.setConnected(true);
    await flush();
    expect(control.subscribes).toBe(2);
    expect(control.unsubscribes).toBe(0);
    control.subscribeDown = false;
    await vi.advanceTimersByTimeAsync(STARTING_RETRY_MS[0] + 100);
    await flush();
    expect(control.subscribes).toBe(3);
    // the old subscription ends once, when the new one is in place
    expect(control.unsubscribes).toBe(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(control.subscribes).toBe(3);
    store.stop();
  });
});

describe("store reconnecting before it is ready", () => {
  it("leaves the error page by itself when the connection returns", async () => {
    const { transport, control } = restartingTransport();
    control.starting = true;
    control.code = "connection_lost";
    const store = new Store();
    store.setConnected(false);
    await started(store, transport);
    expect(store.state.status).toBe("failed");

    control.starting = false;
    store.setConnected(true);
    await flush();
    expect(store.state.status).toBe("ready");
    expect(control.live).toBe(1);
    store.stop();
  });

  it("asks at once instead of waiting for the next pause when a starting panel reconnects", async () => {
    const { transport, control } = restartingTransport();
    const store = new Store();
    await started(store, transport);
    expect(store.state.status).toBe("starting");
    store.setConnected(false);
    control.starting = false;
    store.setConnected(true);
    await flush();
    expect(store.state.status).toBe("ready");
    expect(control.live).toBe(1);
    // the pending pause is gone: no second start
    await vi.advanceTimersByTimeAsync(60_000);
    expect(control.bootstraps).toBe(2);
    store.stop();
  });

  it("does not let the late time limit of a replaced bootstrap fail the new one", async () => {
    const { transport, control } = restartingTransport();
    control.starting = false;
    const never = gate();
    control.hold = never.promise;
    const store = new Store();
    store.setConnected(false);
    void store.start(transport);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(store.state.status).toBe("booting");

    control.hold = null;
    store.setConnected(true);
    await flush();
    expect(store.state.status).toBe("ready");
    await vi.advanceTimersByTimeAsync(BOOTSTRAP_TIMEOUT_MS + 1_000);
    expect(store.state.status).toBe("ready");
    expect(control.live - control.unsubscribes).toBe(1);
    store.stop();
  });
});

describe("store stopped before it has loaded", () => {
  const listening = (): ReturnType<typeof vi.spyOn> => vi.spyOn(document, "addEventListener");

  it("ends the subscription it made and starts no timer when the bootstrap answers after stop", async () => {
    const { transport, control } = restartingTransport();
    control.starting = false;
    const hold = gate();
    control.hold = hold.promise;
    const added = listening();
    const store = new Store();
    const run = store.start(transport);
    store.stop();
    hold.open();
    await flush();
    await run;
    expect([control.live, control.unsubscribes]).toEqual([1, 1]);
    expect(added).not.toHaveBeenCalledWith("visibilitychange", expect.anything());
    expect(vi.getTimerCount()).toBe(0);
    added.mockRestore();
  });

  it("ends a subscription that arrives after stop", async () => {
    const { transport, control } = restartingTransport();
    control.starting = false;
    const hold = gate();
    control.subscribeHold = hold.promise;
    const added = listening();
    const store = new Store();
    const run = store.start(transport);
    await flush();
    expect(control.subscribes).toBe(1);
    store.stop();
    hold.open();
    await flush();
    await run;
    expect(control.unsubscribes).toBe(1);
    expect(added).not.toHaveBeenCalledWith("visibilitychange", expect.anything());
    expect(vi.getTimerCount()).toBe(0);
    added.mockRestore();
  });

  it("does not poll after stop when the late answer is not_ready", async () => {
    const { transport, control } = restartingTransport();
    const hold = gate();
    control.hold = hold.promise;
    const store = new Store();
    const run = store.start(transport);
    store.stop();
    hold.open();
    await flush();
    await run;
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(control.bootstraps).toBe(1);
  });

  it("starts again on the same store after stop", async () => {
    const { transport, control } = restartingTransport();
    control.starting = false;
    const hold = gate();
    control.hold = hold.promise;
    const store = new Store();
    const first = store.start(transport);
    store.stop();
    control.hold = null;
    await started(store, transport);
    hold.open();
    await flush();
    await first;
    expect(store.state.status).toBe("ready");
    expect(control.live - control.unsubscribes).toBe(1);
    store.stop();
    expect(control.live - control.unsubscribes).toBe(0);
  });
});
