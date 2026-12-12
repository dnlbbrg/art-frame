import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isDecoded, markDecoded, preloadBackground, preloadPlaces, resetPreload } from "../src/views/wall/preload";

let requested: string[] = [];
let failing = new Set<string>();
let idle: (() => void)[] = [];

beforeEach(() => {
  resetPreload();
  requested = [];
  failing = new Set();
  idle = [];
  vi.stubGlobal(
    "Image",
    class {
      decoding = "";
      private url = "";
      set src(v: string) {
        this.url = v;
        requested.push(v);
      }
      decode(): Promise<void> {
        return failing.has(this.url) ? Promise.reject(new Error("broken")) : Promise.resolve();
      }
    },
  );
  vi.stubGlobal("requestIdleCallback", (cb: () => void) => idle.push(cb));
});

afterEach(() => vi.unstubAllGlobals());

describe("wall background preload (WALL-4)", () => {
  it("decodes a background once and remembers it", async () => {
    expect(isDecoded("a.jpg")).toBe(false);
    await Promise.all([preloadBackground("a.jpg"), preloadBackground("a.jpg")]);
    await preloadBackground("a.jpg");
    expect(isDecoded("a.jpg")).toBe(true);
    expect(requested).toEqual(["a.jpg"]);
  });

  it("does not cache a failed decode, so a later switch tries again", async () => {
    failing.add("b.jpg");
    await preloadBackground("b.jpg");
    expect(isDecoded("b.jpg")).toBe(false);
    failing.clear();
    await preloadBackground("b.jpg");
    expect(isDecoded("b.jpg")).toBe(true);
  });

  it("ignores an empty url (a place without a photo)", async () => {
    await preloadBackground("");
    expect(requested).toEqual([]);
    markDecoded("");
    expect(isDecoded("")).toBe(false);
  });

  it("loads the shown place and its neighbours now and the others on idle", () => {
    preloadPlaces(["p0", "p1", "p2", "p3", "p4"], 2);
    expect(requested).toEqual(["p2", "p3", "p1"]);
    expect(idle).toHaveLength(1);
    idle[0]!();
    expect(requested).toEqual(["p2", "p3", "p1", "p0", "p4"]);
  });

  it.each([
    [0, ["p0", "p1"]],
    [2, ["p2", "p1"]],
  ])("at the edge (index %i) takes the one neighbour there is", (index, now) => {
    preloadPlaces(["p0", "p1", "p2"], index);
    expect(requested).toEqual(now);
  });

  it("schedules nothing on idle when every background is near or done", async () => {
    markDecoded("p2");
    preloadPlaces(["p0", "p1", "p2"], 0);
    expect(idle).toHaveLength(0);
  });

  it("falls back to a timer without requestIdleCallback", () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestIdleCallback", undefined);
    preloadPlaces(["p0", "p1", "p2", "p3"], 0);
    expect(requested).toEqual(["p0", "p1"]);
    vi.advanceTimersByTime(250);
    expect(requested).toEqual(["p0", "p1", "p2", "p3"]);
    vi.useRealTimers();
  });
});
