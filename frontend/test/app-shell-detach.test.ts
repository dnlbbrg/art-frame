// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { ArtframeStudioPanel } from "../src/app-shell";
import { Store } from "../src/data/store";

afterEach(() => {
  vi.restoreAllMocks();
  history.replaceState(null, "", "/");
});

/** A shell in mock mode whose store start is observed; the lab files load asynchronously before it. */
function mockShell() {
  history.replaceState(null, "", "/?mock=1");
  const start = vi.spyOn(Store.prototype, "start").mockResolvedValue();
  const panel = new ArtframeStudioPanel();
  (panel as unknown as { willUpdate(changed: Map<string, unknown>): void }).willUpdate(new Map());
  return { panel, start };
}

describe("app shell starting its store", () => {
  it("starts the store once the lab files are loaded", async () => {
    const { start } = mockShell();
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
  });

  it("does not start the store of a panel that was removed while the lab files loaded", async () => {
    const { panel, start } = mockShell();
    panel.disconnectedCallback();
    await new Promise((r) => setTimeout(r, 200));
    expect(start).not.toHaveBeenCalled();
  });
});

describe("app shell leaving the page", () => {
  it("drops its listener on the store, so a removed panel is not held by the store", async () => {
    const { panel, start } = mockShell();
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    const listeners = (panel.store as unknown as { listeners: Set<() => void> }).listeners;
    expect(listeners.size).toBe(1);
    panel.disconnectedCallback();
    expect(listeners.size).toBe(0);
  });
});
