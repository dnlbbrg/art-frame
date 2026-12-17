// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { LitElement, html } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SHORT_VIEWPORT, SizeController, sizeContext, type PanelSize } from "../src/data/layout";

/** A phone held sideways is 844 wide, so the panel reads `wide`, but 390 high leaves no room for a tray and a dock bar. */
class Probe extends LitElement {
  readonly plain = new SizeController(this);
  readonly folding = new SizeController(this, { shortIsNarrow: true });
  renders = 0;
  protected override render() {
    this.renders += 1;
    return html`${this.plain.value}/${this.folding.value}`;
  }
}
customElements.define("size-probe", Probe);

function media(matches: boolean) {
  const listeners = new Set<() => void>();
  const list = {
    matches,
    media: SHORT_VIEWPORT,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  return { list, listeners, flip: (next: boolean) => ((list.matches = next), listeners.forEach((fn) => fn())) };
}

async function mount(panel: PanelSize): Promise<Probe> {
  const host = document.createElement("div");
  new ContextProvider(host, { context: sizeContext, initialValue: panel });
  const probe = document.createElement("size-probe") as Probe;
  host.append(probe);
  document.body.append(host);
  await probe.updateComplete;
  return probe;
}

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("a short viewport", () => {
  it("reads narrow for a view that asks for it, while the panel stays wide for everyone else", async () => {
    const m = media(true);
    vi.stubGlobal("matchMedia", (query: string) => (query === SHORT_VIEWPORT ? m.list : { matches: false, addEventListener() {}, removeEventListener() {} }));
    const probe = await mount("wide");
    expect(probe.plain.value).toBe("wide");
    expect(probe.folding.value).toBe("narrow");
    vi.unstubAllGlobals();
  });

  it("only counts a phone held sideways: under 500 px high and under 1000 px wide", () => {
    expect(SHORT_VIEWPORT).toBe("(height < 500px) and (width < 1000px)");
  });

  it("follows the viewport when it turns, and lets go of the query when the view leaves", async () => {
    const m = media(false);
    vi.stubGlobal("matchMedia", () => m.list);
    const probe = await mount("wide");
    expect(probe.folding.value).toBe("wide");
    const before = probe.renders;
    m.flip(true);
    await probe.updateComplete;
    expect(probe.folding.value).toBe("narrow");
    expect(probe.renders).toBeGreaterThan(before);
    probe.remove();
    expect(m.listeners.size).toBe(0);
    vi.unstubAllGlobals();
  });
});
