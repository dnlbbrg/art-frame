// @vitest-environment happy-dom
/**
 * Frame detail: one left edge for the info column. The statement of a frame that never reported stands at the start,
 * a missing frame has the page of the empty list, the notices carry their guide mark inside the sentence, the
 * disclosure's hairline stays on the column edge, and the forecast's warning line is a square and its text.
 */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { sizeContext } from "../src/data/layout";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import { AfEmpty } from "../src/components/af-empty";
import { AfDisclosure } from "../src/components/af-disclosure";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import { AfFrameDetail as DetailClass } from "../src/views/frames/frame-detail";
import { cssOf } from "./frames-css";
// @ts-expect-error plain ESM script without types
import { checkMeasured, CLEAN, prove } from "../lab/gates/frame-detail-edges.mjs";

beforeAll(() => setLanguage("de"));

const opened: { store: Store; host: HTMLElement }[] = [];
afterEach(async () => {
  for (const { store, host } of opened.splice(0)) {
    store.stop();
    host.remove();
  }
  await new Promise((r) => setTimeout(r, 0));
});

async function open(fixture: string, id: string, width = 1280): Promise<ShadowRoot> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  opened.push({ store, host });
  const el = document.createElement("af-frame-detail") as AfFrameDetail;
  el.deviceId = id;
  (el as unknown as { width: number }).width = width;
  host.append(el);
  await el.updateComplete;
  await vi.waitFor(() => expect((el as unknown as { settled: boolean }).settled).toBe(true));
  await el.updateComplete;
  return el.shadowRoot!;
}

describe("the info column edges", () => {
  it("proves every measured rule of the lab gate on a clean and a broken snapshot", () => {
    expect(prove()).toEqual([]);
    expect(checkMeasured(CLEAN)).toEqual([]);
    expect(checkMeasured({ ...CLEAN, lines: [{ name: "Gerätedaten", left: 771, right: 1264 }] })).toHaveLength(1);
  });

  it("sets the never reported statement at the start of its column", async () => {
    const root = await open("detailNeverReported", "AA0000000002");
    const empty = root.querySelector<AfEmpty>("af-empty.never")!;
    expect(empty.hasAttribute("start")).toBe(true);
    const css = cssOf(AfEmpty);
    expect(css).toMatch(/:host\(\[start\]\)\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
    // the centring rules leave a start aligned statement alone
    expect(css).toMatch(/\[start\]\)\) \.group\s*\{[^}]*text-align:\s*center/);
    expect(css).toMatch(/\[start\]\)\) \.actions\s*\{[^}]*justify-content:\s*center/);
  });

  it("shows a frame that is gone on the page of the empty list: the title on the gutter, the statement in the filling column", async () => {
    const root = await open("default", "AA9999999999");
    const page = root.querySelector(".missing")!;
    expect(page.querySelector("af-page-header")!.getAttribute("heading")).toBe("Rahmen");
    expect(page.querySelector("af-empty")!.getAttribute("headline")).toBe("Diesen Rahmen gibt es nicht mehr");
    expect(cssOf(DetailClass)).toMatch(/\.missing af-empty\s*\{[^}]*flex:\s*1/);
  });

  it("gives every notice its guide mark inside the sentence and only its action in the trailing slot", async () => {
    const root = await open("default", "AA0000000003");
    const notices = [...root.querySelectorAll<HTMLElement>(".notices af-notice")];
    expect(notices.map((n) => n.className).filter(Boolean)).toEqual(expect.arrayContaining(["temporary", "schedule-paused"]));
    for (const n of notices) {
      expect(n.querySelector("af-help"), n.className).toBeNull();
      expect(n.querySelector("af-button"), n.className).not.toBeNull();
    }
    expect(root.querySelector("af-notice.temporary")!.getAttribute("help")).toBe("help.send.temporary");
    expect(root.querySelector("af-notice.schedule-paused")!.getAttribute("help")).toBe("help.schedules.paused");
  });

  it("draws the row disclosure's hairline inset by the row inset, so it stays on the column edge", () => {
    const css = cssOf(AfDisclosure);
    expect(css).toMatch(/:host\(\[variant="row"\]\) button::after\s*\{[^}]*inset:\s*auto var\(--af-row-inset\) 0;[^}]*border-bottom:\s*var\(--af-border\)/);
    expect(css).not.toMatch(/:host\(\[variant="row"\]\) button\s*\{[^}]*border-bottom/);
  });

  it("renders the forecast's warning line as a square beside its text with the notice gap", async () => {
    const root = await open("battery", "AA0000000002");
    await vi.waitFor(() => expect(root.querySelector(".bat-head.soon")).toBeTruthy());
    const line = root.querySelector(".bat-head.soon")!;
    expect([...line.children].map((c) => `${c.localName}.${c.className.replace(" ", ".")}`.replace(/\.$/, ""))).toEqual(["i.sq.soon", "span"]);
    expect(line.querySelector("span")!.textContent).toMatch(/^Bald laden\. /);
    const css = cssOf(DetailClass);
    expect(css).toMatch(/\.bat-head\.soon\s*\{[^}]*display:\s*flex;[^}]*gap:\s*var\(--af-space-3\)/);
    expect(css).toMatch(/\.bat-head \.sq\.soon\s*\{[^}]*margin-top:\s*calc\(\(1lh - var\(--af-mark\)\) \/ 2\)/);
  });
});
