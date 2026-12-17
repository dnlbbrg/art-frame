// @vitest-environment happy-dom
/** Frame detail, one column: the meta above the picture is the status line and one joined paragraph. */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import "../src/views/frames/frame-detail";
// @ts-expect-error plain ESM script without types
import { checkMeasured, checkSource } from "../lab/gates/frame-detail-column.mjs";

beforeAll(() => setLanguage("de"));

// every opened detail runs a store on the mock transport: stop it and take the host away after each test, so no late
// update of the page lands after the test environment is gone
const opened: { store: Store; host: HTMLElement }[] = [];
afterEach(async () => {
  for (const { store, host } of opened.splice(0)) {
    store.stop();
    host.remove();
  }
  await new Promise((r) => setTimeout(r, 0));
});

async function detail(): Promise<AfFrameDetail> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "default" }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "narrow" });
  document.body.append(host);
  opened.push({ store, host });
  const el = document.createElement("af-frame-detail") as AfFrameDetail;
  el.deviceId = store.state.frames[0]!.info.device_id;
  host.append(el);
  await el.updateComplete;
  return el;
}

const open = async (width: number): Promise<ShadowRoot> => {
  const el = await detail();
  (el as unknown as { width: number }).width = width;
  await el.updateComplete;
  return el.shadowRoot!;
};

describe("frame detail meta in one column", () => {
  it("puts the status line and the one line summary above the picture and the description under it", async () => {
    const root = await open(390);
    expect(root.querySelector(".detail.one")).not.toBeNull();
    expect(root.querySelector(".phys")).toBeNull();
    expect([...root.querySelector(".dev")!.children].map((c) => c.className).filter((c) => c && c !== "sr-only")).toEqual(["facts", "about"]);
    expect(root.querySelector(".about")!.textContent).toMatch(/Zoll/);
    const top = root.querySelector(".top")!;
    const kids = [...top.children].map((c) => c.className.split(" ")[0]);
    expect(kids.indexOf("dev")).toBeLessThan(kids.indexOf("stage"));
    expect(kids.indexOf("stage")).toBeLessThan(kids.indexOf("below"));
    expect(root.querySelector(".below")!.textContent).toMatch(/format/);
  });

  it("keeps the one column class and the compact header in step at the breakpoint", async () => {
    for (const [width, one] of [
      [899, true],
      [900, false],
    ] as const) {
      const root = await open(width);
      expect(!!root.querySelector(".detail.one"), `${width} px`).toBe(one);
      expect(!!root.querySelector(".dev .about"), `${width} px`).toBe(one);
      expect(!!root.querySelector(".dev .phys"), `${width} px`).toBe(!one);
    }
  });

  it("keeps the separate description and orientation paragraphs on the wide layout", async () => {
    const root = await open(1200);
    expect(root.querySelector(".dev .phys")!.textContent).toMatch(/Zoll/);
    expect(root.querySelector(".dev .hangs")!.textContent).toMatch(/format/);
    expect(root.querySelector(".about")).toBeNull();
    expect(root.querySelector(".below")).toBeNull();
  });

  it("keeps the line under the name to model and size: outer size and notes live in Größe und Rahmen (owner 2026-12-14)", async () => {
    const narrow = await open(390);
    for (const el of [narrow.querySelector(".dev")!, narrow.querySelector(".below")!]) {
      expect(el.textContent).not.toContain("cm");
      expect(el.textContent).not.toContain("Größe geschätzt");
      expect(el.textContent).not.toContain("Maßstab");
    }
    const phys = (await open(1200)).querySelector(".dev .phys")!.textContent!.trim();
    expect(phys).toMatch(/^AI Art Frame( 2)?, [\d,]+\u00a0Zoll$/);
  });

  it("keeps the narrow source rules and judges a wrapped header", () => {
    const ok = { h: 640, facts: [100, 100, 100], lines: 1, metaRows: 2, belowStage: true, frameTop: 200, switcherGap: 0 };
    expect(checkSource()).toEqual([]);
    expect(checkMeasured(ok)).toEqual([]);
    expect(checkMeasured({ ...ok, facts: [100, 100, 118] })).toHaveLength(1);
    expect(checkMeasured({ ...ok, lines: 2 })).toHaveLength(1);
    expect(checkMeasured({ ...ok, belowStage: false })).toHaveLength(1);
    expect(checkMeasured({ ...ok, switcherGap: 90 })).toHaveLength(1);
  });
});
