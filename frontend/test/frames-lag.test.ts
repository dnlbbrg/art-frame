// @vitest-environment happy-dom
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FrameEntry } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { detail, rig, type Rig } from "./frames-rig";

beforeAll(() => setLanguage("de"));

describe("frame detail: a cloud report that may lag (Gen 1)", () => {
  // The caption as read on screen: an af-disclosure contributes its heading, and its detail only while open
  // (a closed detail stays in the light DOM but is inert and hidden).
  const caption = (el: HTMLElement): string => {
    const node = el.shadowRoot?.querySelector(".caption");
    let text = node?.textContent ?? "";
    for (const d of node?.querySelectorAll("af-disclosure") ?? []) {
      const heading = (d as HTMLElement & { heading: string }).heading;
      const open = (d as HTMLElement & { open: boolean }).open;
      text = text.replace(d.textContent ?? "", ` ${heading} ${open ? (d.textContent ?? "") : ""} `);
    }
    return text.replace(/\s+/g, " ").trim();
  };
  const reported = (r: Rig): FrameEntry => r.store.state.frames.find((f) => f.status?.reported) as FrameEntry;

  for (const tag of ["af-frame-detail"]) {
    for (const lag of [true, false]) {
      for (const since of [true, false]) {
        it(`${tag}, may lag ${lag}, shown_since ${since ? "known" : "unknown"}: never claims a lagging report shows`, async () => {
          const r = await rig();
          const frame = reported(r);
          frame.reported_may_lag = lag;
          if (frame.status?.reported) frame.status.reported.shown_since = since ? frame.status.observed_at : null;
          const el = document.createElement(tag) as HTMLElement & { deviceId: string; updateComplete: Promise<unknown> };
          el.deviceId = frame.info.device_id;
          r.host.append(el);
          await el.updateComplete;
          const text = caption(el);
          // B5: the lagging report is one notice beside the picture, never a line in the caption
          const notice = el.shadowRoot?.querySelector('af-notice[tone="neutral"]');
          expect(!!notice).toBe(lag);
          if (lag) expect(notice?.getAttribute("text")).toMatch(/^Die Cloud hat dieses Bild gemeldet\. Die eigene Diashow des Rahmens kann es seitdem gewechselt haben\.$/);
          expect(text.includes("Warum?")).toBe(false);
          if (lag) expect(text).not.toContain("Angezeigt seit");
          else if (since) expect(text).toMatch(/Angezeigt seit|Gemeldet \d/);
          // the notice offers the recheck right under the lagging report
          const recheck = [...(notice?.querySelectorAll("af-button") ?? [])].find((b) => b.textContent?.includes("Erneut prüfen"));
          expect(!!recheck).toBe(lag);
        });
      }
    }
  }

  it("the recheck in the lag notice asks the frame for its status", async () => {
    const r = await rig();
    const frame = reported(r);
    frame.reported_may_lag = true;
    const el = await detail(r, frame);
    const recheck = [...(el.shadowRoot?.querySelectorAll('af-notice[tone="neutral"] af-button') ?? [])].find((b) => b.textContent?.includes("Erneut prüfen")) as HTMLElement;
    r.calls.length = 0;
    recheck.click();
    await vi.waitFor(() => expect(r.calls.some((c) => /frame\/(command|recheck|refresh)/.test(c.type))).toBe(true));
  });
});
