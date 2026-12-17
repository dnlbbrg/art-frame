// @vitest-environment happy-dom
/**
 * A layout read inside `updated()` lays the page out while it is still being built, and again for every component that
 * renders after it (a frame's page spent 140 ms at 4x CPU on it). These reads wait for the frame, once.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { LitElement, html } from "lit";
import { FrameRead } from "../src/styles/frame-read";
import { fitTitlesInFrame } from "../src/views/library/fit-title";
import "../src/components/af-filter-register";
import type { AfFilterRegister } from "../src/components/af-filter-register";

const frame = (): Promise<void> => new Promise((ok) => requestAnimationFrame(() => ok()));

class Reader extends LitElement {
  reads = 0;
  readonly later = new FrameRead(this, () => (this.reads += 1));
  override render() {
    return html`<p>reader</p>`;
  }
}
customElements.define("af-frame-reader", Reader);

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("FrameRead", () => {
  it("reads once in the next frame however often it is asked, and again after a new request", async () => {
    const el = document.createElement("af-frame-reader") as Reader;
    document.body.append(el);
    el.later.request();
    el.later.request();
    el.later.request();
    expect(el.reads).toBe(0);
    await frame();
    expect(el.reads).toBe(1);
    el.later.request();
    await frame();
    expect(el.reads).toBe(2);
  });

  it("reads nothing once its host left the page", async () => {
    const el = document.createElement("af-frame-reader") as Reader;
    document.body.append(el);
    el.later.request();
    el.remove();
    await frame();
    expect(el.reads).toBe(0);
  });
});

describe("a filter register", () => {
  it("measures its edge fades in the frame, not while it renders", async () => {
    const reg = document.createElement("af-filter-register") as AfFilterRegister;
    reg.options = [
      { id: "a", label: "Alle" },
      { id: "b", label: "Neu" },
    ];
    reg.value = "b";
    const read = vi.spyOn(HTMLElement.prototype, "clientWidth", "get");
    document.body.append(reg);
    await reg.updateComplete;
    expect(read).not.toHaveBeenCalled();
    await frame();
    expect(read).toHaveBeenCalled();
  });
});

describe("picture titles of several components", () => {
  it("are fitted together in the frame: every width is read before the first title is written", async () => {
    const log: string[] = [];
    const roots = [1, 2, 3].map((n) => {
      const root = document.createElement("div");
      const title = document.createElement("span");
      title.dataset.title = `Titel ${n}`;
      root.append(title);
      document.body.append(root);
      vi.spyOn(title, "clientWidth", "get").mockImplementation(() => (log.push("read"), 100));
      vi.spyOn(title, "textContent", "set").mockImplementation(() => void log.push("write"));
      return root;
    });
    for (const root of roots) fitTitlesInFrame(root);
    expect(log).toEqual([]);
    await frame();
    expect(log.indexOf("write"), "the first write").toBeGreaterThanOrEqual(3);
    expect(log.slice(0, 3)).toEqual(["read", "read", "read"]);
  });
});
