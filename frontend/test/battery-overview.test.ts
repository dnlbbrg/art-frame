// @vitest-environment happy-dom
/** The battery on the Rahmen page and in the frame detail: the short line, the "Akkus" section, the chart. */
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createMockTransport } from "../src/data/mock";
import { sizeContext } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { setLanguage } from "../src/i18n";
import type { AfBatteryOverview } from "../src/views/frames/battery-overview";
import type { AfFrameDetail } from "../src/views/frames/frame-detail";
import type { AfFrameUnit } from "../src/views/frames/frame-unit";
import type { AfViewFrames } from "../src/views/frames/frames-view";
import "../src/views/frames/frames-view";
import "../src/views/frames/frame-detail";

const route = { section: "frames", params: [], path: "/frames", query: {} };
const text = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").replaceAll(" ", " ").trim();

async function rig(): Promise<{ store: Store; host: HTMLElement }> {
  const store = new Store();
  await store.start(createMockTransport({ delayScale: 0, fixture: "battery" }));
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: "wide" });
  document.body.append(host);
  return { store, host };
}

async function page(host: HTMLElement): Promise<AfViewFrames> {
  const view = document.createElement("af-view-frames") as AfViewFrames;
  Object.assign(view, { route, basePath: "/af" });
  host.append(view);
  await view.updateComplete;
  (view as unknown as { measure(w: number): void }).measure(1440);
  // the forecasts come from the store, then the page renders the section
  await vi.waitFor(() => expect(view.shadowRoot!.querySelector("af-battery-overview")).toBeTruthy());
  await vi.waitFor(async () => {
    const section = view.shadowRoot!.querySelector("af-battery-overview") as AfBatteryOverview;
    await section.updateComplete;
    expect(section.shadowRoot!.querySelectorAll("af-list-item[href]").length).toBe(4);
  });
  return view;
}

const unitOf = (v: AfViewFrames, id: string): AfFrameUnit => [...v.shadowRoot!.querySelectorAll("af-frame-unit")].find((u) => (u as AfFrameUnit).deviceId === id) as AfFrameUnit;

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("frame item: the short runtime next to the percent", () => {
  it("card shows short runtime next to percent", async () => {
    const r = await rig();
    // the fourth frame is offline in the fixture, and offline stays neutral: bring it online for the fresh state
    r.store.state = { ...r.store.state, frames: r.store.state.frames.map((f) => (f.info.device_id === "AA0000000004" ? { ...f, status: { ...f.status!, online: true } } : f)) };
    const v = await page(r.host);
    const range = unitOf(v, "AA0000000001");
    await range.updateComplete;
    expect(text(range.shadowRoot!.querySelector(".line.runtime"))).toBe("65 % noch 2 bis 3 Monate");
    const fresh = unitOf(v, "AA0000000004");
    await fresh.updateComplete;
    expect(text(fresh.shadowRoot!.querySelector(".line.runtime"))).toBe("100 % Prognose folgt");
    const bound = unitOf(v, "AA0000000003");
    await bound.updateComplete;
    expect(text(bound.shadowRoot!.querySelector(".line.runtime"))).toMatch(/^85 % noch mindestens \d+ Monate$/);
  });

  it("an offline frame stays neutral: no runtime line", async () => {
    const v = await page((await rig()).host);
    const off = unitOf(v, "AA0000000004");
    await off.updateComplete;
    expect(off.shadowRoot!.querySelector(".line.runtime")).toBeNull();
  });

  it("soon uses warning square not danger", async () => {
    const v = await page((await rig()).host);
    const soon = unitOf(v, "AA0000000002");
    await soon.updateComplete;
    const line = soon.shadowRoot!.querySelector(".line.runtime")!;
    expect(text(line)).toBe("19 % noch 3 bis 4 Tage");
    expect(line.querySelector(".sq")).toBeTruthy();
    // the level is 19 %: the repo tone (warning below 30 %) rules, never danger
    expect(line.classList.contains("low")).toBe(false);
    expect(line.classList.contains("warn")).toBe(true);
    // the old low battery fact gives way to the one line, so the item stays as tall as before
    expect(soon.shadowRoot!.querySelector(".fact.battery")).toBeNull();
  });
});

describe("the Akkus section", () => {
  it("overview orders by cautious end", async () => {
    const v = await page((await rig()).host);
    const section = v.shadowRoot!.querySelector("af-battery-overview") as AfBatteryOverview;
    const hrefs = [...section.shadowRoot!.querySelectorAll("af-list-item[href]")].map((a) => a.getAttribute("href"));
    // 3.6 days, 66 days, 637 days, no bound yet
    expect(hrefs).toEqual(["/af/frames/AA0000000002", "/af/frames/AA0000000001", "/af/frames/AA0000000003", "/af/frames/AA0000000004"]);
    expect(text(section.shadowRoot!.querySelector(".summary"))).toMatch(/^Als Nächstes laden: .+\. Der Akku reicht noch 3 bis 4 Tage, etwa bis /);
    expect(text(section.shadowRoot!.querySelector("h2"))).toBe("Akkus");
  });

  it("collecting row shows ring and what is missing", async () => {
    const v = await page((await rig()).host);
    const section = v.shadowRoot!.querySelector("af-battery-overview") as AfBatteryOverview;
    const row = section.shadowRoot!.querySelectorAll("af-list-item[href]")[3]!;
    expect(row.querySelector(".ring")).toBeTruthy();
    expect(row.querySelector(".solid")).toBeNull();
    expect(text(row.querySelector(".cap"))).toContain("Es fehlen noch 2 Tage und 4 Prozentpunkte Verbrauch.");
    // a frame under a week carries the warning square and the words
    const soon = section.shadowRoot!.querySelectorAll("af-list-item[href]")[0]!;
    expect(soon.querySelector(".cap .sq")).toBeTruthy();
    expect(text(soon.querySelector(".cap"))).toMatch(/^Bald laden\./);
    // the range row draws the solid part, the dotted part and the most likely tick
    const range = section.shadowRoot!.querySelectorAll("af-list-item[href]")[1]!;
    expect(range.querySelector(".solid")).toBeTruthy();
    expect(range.querySelector(".range")).toBeTruthy();
    expect(range.querySelector(".tick")).toBeTruthy();
  });

  it("shows the legend only when a forecast bar is drawn", async () => {
    const section = document.createElement("af-battery-overview") as AfBatteryOverview;
    const base = { reason: null, level: 50, days: null, low: null, high: null, capped: false, step: 1, window_days: 0, drop_points: 0 };
    const collecting = { deviceId: "A", name: "Eins", gen: 1, level: 50, runtime: { ...base, status: "collecting" } };
    section.rows = [collecting] as unknown as AfBatteryOverview["rows"];
    document.body.append(section);
    await section.updateComplete;
    expect(section.shadowRoot!.querySelector(".legend")).toBeNull();
    expect(text(section.shadowRoot!.querySelector(".summary"))).toBe("Noch für keinen Rahmen gibt es eine Prognose.");
    // no track drawn: the row drops the track column, so the percent ends on the right edge
    expect(section.shadowRoot!.querySelector(".row")!.classList.contains("bare")).toBe(true);
    section.rows = [collecting, { ...collecting, deviceId: "B", runtime: { ...base, status: "lower_bound", low: 60 } }] as unknown as AfBatteryOverview["rows"];
    await section.updateComplete;
    expect(section.shadowRoot!.querySelector(".legend")).toBeTruthy();
    expect(section.shadowRoot!.querySelector(".row.bare")).toBeNull();
  });

  it("a row opens the frame through the router", async () => {
    const v = await page((await rig()).host);
    const section = v.shadowRoot!.querySelector("af-battery-overview") as AfBatteryOverview;
    const seen: string[] = [];
    v.addEventListener("af-navigate", (e) => seen.push((e as CustomEvent<string>).detail));
    (section.shadowRoot!.querySelector("af-list-item[href]") as HTMLElement).dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, button: 0 }));
    expect(seen).toEqual(["/af/frames/AA0000000002"]);
  });
});

describe("the frame detail", () => {
  it("shows the battery block with headline, basis, the chart and the sources", async () => {
    const r = await rig();
    const el = document.createElement("af-frame-detail") as AfFrameDetail;
    el.deviceId = "AA0000000001";
    r.host.append(el);
    await vi.waitFor(() => expect(el.shadowRoot!.querySelector(".battery .bat-head")).toBeTruthy());
    const block = el.shadowRoot!.querySelector(".battery")!;
    expect(text(block.querySelector(".bat-pct"))).toBe("65 %");
    expect(text(block.querySelector(".bat-head"))).toMatch(/^Reicht etwa bis .+, 2 bis 3 Monate\.$/);
    expect(text(block)).toContain("Schätzung aus 33 Tagen seit dem Laden am");
    const chart = block.querySelector("af-battery-chart") as HTMLElement & { updateComplete: Promise<unknown> };
    await chart.updateComplete;
    // history step line, the fan's cautious and far end, the most likely day, the charge marker and the basis rule
    expect(chart.shadowRoot!.querySelector("path.hist")).toBeTruthy();
    expect(chart.shadowRoot!.querySelectorAll("path.fan")).toHaveLength(2);
    expect(chart.shadowRoot!.querySelector("path.mid")).toBeTruthy();
    expect(text(chart.shadowRoot!.querySelector(".mk"))).toBe("Anstieg");
    expect(text(chart.shadowRoot!.querySelector(".basis"))).toBe("Grundlage 33 Tage");
    // Gen 1 or 2: the vendor figure with its source link; the trigger hint
    expect(block.querySelector("af-disclosure a[href^='https://']")).toBeTruthy();
    expect(text(block.querySelector("af-disclosure"))).toContain("Auslöser „Akku reicht weniger als 7 Tage“");
  });

  it("draws no chart while the forecast has no number", async () => {
    const r = await rig();
    const el = document.createElement("af-frame-detail") as AfFrameDetail;
    el.deviceId = "AA0000000004";
    r.host.append(el);
    await vi.waitFor(() => expect(el.shadowRoot!.querySelector(".battery .bat-head")).toBeTruthy());
    const chart = el.shadowRoot!.querySelector("af-battery-chart") as HTMLElement & { updateComplete: Promise<unknown> };
    await chart.updateComplete;
    expect(chart.shadowRoot!.querySelector("svg")).toBeNull();
  });
});

describe("battery gate", () => {
  it("judges the source clean and proves every measured rule once", async () => {
    // @ts-expect-error plain ESM script without types
    const gate = (await import("../lab/gates/battery.mjs")) as { checkSource(ctx: object): string[]; prove(): string[] };
    expect(gate.checkSource({})).toEqual([]);
    expect(gate.prove()).toEqual([]);
  });
});
