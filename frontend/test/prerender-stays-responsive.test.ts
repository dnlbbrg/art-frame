// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { html } from "lit";
import { AfElement } from "../src/styles/base";
import { SLICE_MS } from "../src/styles/render-slices";
import type { AfRouterOutlet } from "../src/components/af-router-outlet";
import "../src/components/af-router-outlet";

/** How many tasks the page let through while each part rendered: a tap is answered at every new number. */
const taskAtRender: number[] = [];
let tasks = 0;
const burn = (ms: number): void => {
  const end = performance.now() + ms;
  while (performance.now() < end);
};

class SliceChild extends AfElement {
  override render() {
    taskAtRender.push(tasks);
    burn(6);
    return html`<i></i>`;
  }
}
class SliceBoard extends AfElement {
  override render() {
    return html`${Array.from({ length: 16 }, () => html`<af-slice-child></af-slice-child>`)}`;
  }
}
customElements.define("af-slice-child", SliceChild);
customElements.define("af-slice-board", SliceBoard);

let ticker: ReturnType<typeof setInterval> | undefined;
const countTasks = (): void => {
  taskAtRender.length = 0;
  tasks = 0;
  ticker = setInterval(() => (tasks += 1), 0);
};
afterEach(() => {
  clearInterval(ticker);
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const entry = (key: string, tag = "af-slice-board") => ({
  key,
  def: { tag, load: () => Promise.resolve(), titleKey: "nav.wall" },
  route: { section: "schedules" as const, params: [], path: `/${key}`, query: {} },
  basePath: "/x",
});
const settle = async (board: HTMLElement): Promise<void> => {
  await vi.waitFor(() => expect(taskAtRender).toHaveLength(16));
  await (board as AfElement).updateComplete;
};

describe("a page that builds in the background", () => {
  it("renders 96 ms of parts in at least three tasks", async () => {
    expect(SLICE_MS).toBeLessThan(16 * 6);
    const layer = document.createElement("section");
    layer.dataset.warm = "";
    layer.dataset.state = "preparing";
    const board = document.createElement("af-slice-board");
    layer.append(board);
    countTasks();
    document.body.append(layer);
    await settle(board);
    // 96 ms of work in slices of 24 ms: at least three tasks in between, never all in one
    expect(new Set(taskAtRender).size).toBeGreaterThanOrEqual(3);
  });

  it("renders in one go once it is on screen", async () => {
    const layer = document.createElement("section");
    layer.dataset.warm = "";
    layer.dataset.state = "active";
    const board = document.createElement("af-slice-board");
    layer.append(board);
    countTasks();
    document.body.append(layer);
    await settle(board);
    expect(new Set(taskAtRender).size).toBe(1);
  });

  it("renders in one go without a layer around it", async () => {
    const board = document.createElement("af-slice-board");
    countTasks();
    document.body.append(board);
    await settle(board);
    expect(new Set(taskAtRender).size).toBe(1);
  });

  it("finishes at once when the person opens it half way", async () => {
    const layer = document.createElement("section");
    layer.dataset.warm = "";
    layer.dataset.state = "preparing";
    const board = document.createElement("af-slice-board");
    layer.append(board);
    countTasks();
    document.body.append(layer);
    await vi.waitFor(() => expect(taskAtRender.length).toBeGreaterThan(2));
    layer.dataset.state = "active";
    const rendered = taskAtRender.length;
    await settle(board);
    // the parts that were waiting render in the next task, not slice by slice
    expect(new Set(taskAtRender.slice(rendered)).size).toBeLessThanOrEqual(2);
    expect(taskAtRender.length - rendered).toBeGreaterThan(2);
  });

  it("slices the outlet's own pre-render of a warm page", async () => {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 2));
    const outlet = document.createElement("af-router-outlet") as AfRouterOutlet;
    document.body.append(outlet);
    await outlet.updateComplete;
    await outlet.show(entry("a", "af-slice-child"), { direction: "none" });
    countTasks();
    await outlet.prerender([entry("b")]);
    expect(new Set(taskAtRender).size).toBeGreaterThanOrEqual(3);
    expect(outlet.shadowRoot!.querySelector<HTMLElement>('section[data-key="b"]')!.dataset.state).toBe("hidden");
  });
});
