// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { DeliveryEntry, DeliveryPhase } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { layerPhaseContext, type LayerPhase } from "../src/data/activity";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { SEGMENTS, segmentsFor, type SegmentState } from "../src/data/delivery";
import { parseRoute } from "../src/nav";
import { phaseColumns } from "../src/views/frames/activity-row";
import "../src/components/af-delivery-progress";
import "../src/views/frames/activity-row";
import "../src/views/frames/activity-view";

const NOW = Date.UTC(2026, 11, 10, 12);

beforeAll(() => {
  setLanguage("de", "24");
});
afterEach(() => {
  setLanguage("de", "24");
  document.body.replaceChildren();
});

function delivery(phase: DeliveryPhase, overrides: Partial<DeliveryEntry> = {}): DeliveryEntry {
  return {
    id: "d1",
    device_id: "AA0000000001",
    image_id: "img-0001",
    variant_key: "v",
    priority: 0,
    phase,
    created_at: new Date(NOW - 20_000).toISOString(),
    updated_at: new Date(NOW - 5_000).toISOString(),
    source: "manual",
    fit: "cover",
    temporary_seconds: null,
    error: null,
    timings: {},
    image_title: "Dünen",
    image_thumb_url: null,
    image_avg_color: null,
    ...overrides,
  };
}

const settle = async (el: LitElement): Promise<void> => {
  await el.updateComplete;
  await new Promise((r) => setTimeout(r, 0));
  await el.updateComplete;
};
const q = <T extends Element>(el: Element, sel: string): T | null => el.shadowRoot!.querySelector<T>(sel);
const qa = <T extends Element>(el: Element, sel: string): T[] => [...el.shadowRoot!.querySelectorAll<T>(sel)];
const cssOf = (el: Element | typeof LitElement): string =>
  (((typeof el === "function" ? el : (el.constructor as typeof LitElement)).elementStyles ?? []) as { cssText: string }[]).map((x) => x.cssText).join("\n");
// whitespace collapses to one space (the no-break space before "s" included)
const line = (el: Element | null): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();

const FULL = { prepare: 2, backup: 3, evict: 4, upload: 5, confirm: 6 };
const states = (d: DeliveryEntry): SegmentState[] => segmentsFor(d, null, NOW).map((s) => s.state);

describe("phase bar: the same four columns in every row", () => {
  it.each<[DeliveryPhase, Partial<DeliveryEntry>, SegmentState[]]>([
    ["queued", {}, ["future", "future", "future", "future"]],
    ["preparing", {}, ["active", "future", "future", "future"]],
    ["backing_up", { timings: { prepare: 1 } }, ["active", "future", "future", "future"]],
    ["evicting", { timings: { prepare: 1, backup: 2 } }, ["active", "future", "future", "future"]],
    ["uploading", { timings: FULL }, ["done", "active", "future", "future"]],
    ["confirming", { timings: FULL }, ["done", "done", "active", "future"]],
    ["shown", { timings: FULL }, ["done", "done", "done", "done"]],
    ["shown", { timings: { prepare: 1, upload: 2, confirm: 3 } }, ["done", "done", "done", "done"]],
    ["replaced", { timings: FULL }, ["done", "done", "done", "replaced"]],
    ["unconfirmed", { timings: FULL }, ["done", "done", "unconfirmed", "future"]],
    ["failed", {}, ["red", "future", "future", "future"]],
    ["failed", { timings: { prepare: 1, backup: 1, evict: 1 } }, ["done", "red", "future", "future"]],
    ["failed", { timings: FULL }, ["done", "done", "red", "future"]],
    ["cancelled", { timings: FULL }, ["muted", "muted", "muted", "muted"]],
    ["cancelled", { error: "superseded" }, ["muted", "muted", "muted", "muted"]],
    ["expired", {}, ["muted", "muted", "muted", "muted"]],
  ])("%s %o: preparing, uploading, confirming, shown", (phase, overrides, expected) => {
    const segs = segmentsFor(delivery(phase, overrides), null, NOW);
    expect(segs.map((s) => s.id)).toEqual(["preparing", "uploading", "confirming", "shown"]);
    expect(states(delivery(phase, overrides))).toEqual(expected);
  });

  it("fills the running upload and the waiting frame, the sub-steps fill preparing", () => {
    const fill = (phase: DeliveryPhase, extra: Partial<DeliveryEntry> = {}) => segmentsFor(delivery(phase, extra), null, NOW).map((s) => Number(s.fill.toFixed(2)));
    expect(fill("backing_up")).toEqual([1, 0, 0, 0]);
    expect(fill("evicting")).toEqual([1, 0, 0, 0]);
    expect(fill("uploading", { timings: { progress: 0.4 } })).toEqual([1, 0.4, 0, 0]);
    expect(fill("confirming")[2]).toBeGreaterThan(0);
    expect(fill("confirming")[2]).toBeLessThan(1);
  });

  it.each<[DeliveryPhase, Partial<DeliveryEntry>, string]>([
    ["preparing", {}, "Vorbereiten"],
    ["backing_up", { timings: { prepare: 1 } }, "Sichern"],
    ["evicting", { timings: { prepare: 1, backup: 1 } }, "Platz schaffen"],
    ["uploading", { timings: FULL }, "Vorbereiten"],
  ])("%s: four cells, the first column named by its running step", async (phase, overrides, first) => {
    const el = document.createElement("af-delivery-progress") as LitElement & { delivery: DeliveryEntry };
    el.delivery = delivery(phase, overrides);
    document.body.append(el);
    await settle(el);
    expect(qa(el, ".cell")).toHaveLength(4);
    expect(qa(el, ".cell").map((c) => line(c.querySelector(".label")))).toEqual([first, "Hochladen", "Rahmen holt ab", "Angezeigt"]);
  });

  it("draws every state in flat tones, the unconfirmed column included", () => {
    const css = cssOf(customElements.get("af-delivery-progress") as typeof LitElement);
    expect(css).not.toMatch(/repeating-linear-gradient/);
    expect(css).toMatch(/\.state-unconfirmed \.fill \{[^}]*--seg: var\(--af-line-strong\)/);
    expect(css).not.toMatch(/hatch/);
  });
});

describe("finished breakdown: times under the same four columns", () => {
  it("puts the sub-steps of a full frame inside preparing, with the time of all of it", () => {
    const cols = phaseColumns(delivery("shown", { timings: FULL }));
    expect(cols.map((c) => c.label)).toEqual(["Vorbereiten", "Hochladen", "Rahmen holt ab", "Angezeigt"]);
    expect(cols.map((c) => c.seconds)).toEqual([9, 5, 6, null]);
    expect(cols[0]!.sub.map((s) => [s.id, s.seconds])).toEqual([
      ["backing_up", 3],
      ["evicting", 4],
    ]);
    expect(cols.map((c) => c.result)).toEqual([false, false, false, true]);
  });

  it.each<[DeliveryPhase, Partial<DeliveryEntry>, string[]]>([
    ["shown", { timings: { prepare: 1, upload: 2, confirm: 3 } }, ["Vorbereiten", "Hochladen", "Rahmen holt ab", "Angezeigt"]],
    ["replaced", { timings: { prepare: 1, upload: 2, confirm: 3 } }, ["Vorbereiten", "Hochladen", "Rahmen holt ab", "Ersetzt"]],
    ["unconfirmed", { timings: { prepare: 1, upload: 2, confirm: 180 } }, ["Vorbereiten", "Hochladen", "Rahmen holt ab", "Nicht bestätigt"]],
    ["failed", { timings: { prepare: 1 } }, ["Vorbereiten", "Fehlgeschlagen", "", ""]],
    ["failed", { timings: { prepare: 1, upload: 2, confirm: 3 } }, ["Vorbereiten", "Hochladen", "Fehlgeschlagen", ""]],
    ["cancelled", { timings: { prepare: 1 } }, ["Vorbereiten", "", "", "Abgebrochen"]],
    ["cancelled", { timings: { prepare: 1 }, error: "superseded" }, ["Vorbereiten", "", "", "Abgelöst"]],
    ["expired", { timings: { prepare: 1 } }, ["Vorbereiten", "", "", "Nicht angekommen"]],
  ])("%s %o: the result word where the job ended", (phase, overrides, labels) => {
    expect(phaseColumns(delivery(phase, overrides)).map((c) => c.label)).toEqual(labels);
  });

  async function openRow(d: DeliveryEntry): Promise<LitElement> {
    const store = new Store({ now: () => NOW });
    await store.start(createMockTransport({ delayScale: 0, now: () => NOW }));
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    document.body.append(host);
    const row = document.createElement("af-activity-row") as LitElement & { delivery: DeliveryEntry; expandable: boolean };
    row.delivery = d;
    row.expandable = true;
    host.append(row);
    await settle(row);
    const item = q<LitElement>(row, "af-list-item")!;
    await settle(item);
    q<HTMLElement>(item, "button.row")!.click();
    await settle(row);
    return row;
  }

  it("renders four columns and a four-cell bar with and without the sub-steps", async () => {
    for (const timings of [FULL, { prepare: 2, upload: 5, confirm: 6 }]) {
      const row = await openRow(delivery("shown", { timings }));
      const bar = q<LitElement>(row, ".detail af-delivery-progress")!;
      expect(bar.hasAttribute("no-labels")).toBe(true);
      await settle(bar);
      expect(qa(bar, ".cell")).toHaveLength(4);
      const cols = qa(row, ".cols > span");
      expect(cols).toHaveLength(4);
      expect(line(cols[3]!)).toBe("Angezeigt");
      expect(cols[3]!.classList.contains("ends"), "not the row's own .result cell").toBe(true);
      if (timings === FULL) {
        expect(line(cols[0]!)).toBe("Vorbereiten 9 s Sichern 3 s Platz schaffen 4 s");
        expect(qa(row, ".cols .sub")).toHaveLength(2);
      } else {
        expect(line(cols[0]!)).toBe("Vorbereiten 2 s");
        expect(qa(row, ".cols .sub")).toHaveLength(0);
      }
      row.remove();
    }
  });

  it("puts the guide link inline after the last step sentence, or as the closing line when there are no steps", async () => {
    for (const timings of [FULL, { prepare: 2, upload: 5, confirm: 6 }]) {
      const row = await openRow(delivery("shown", { timings }));
      const links = qa(row, "af-help[text]");
      expect(links).toHaveLength(1);
      const p = links[0]!.parentElement!;
      expect(p.matches("p.steps")).toBe(true);
      const steps = qa(row, "p.steps");
      expect(steps.at(-1)).toBe(p);
      // the words of the step come first, the link is the paragraph's last child
      expect(p.lastElementChild).toBe(links[0]);
      if (timings === FULL) expect(line(p)).toMatch(/^Platz schaffen: .+\S$/);
      else expect(line(p)).toBe("");
      row.remove();
    }
  });

  it("keeps the bar's columns and lets the times run as one line in a narrow row", () => {
    const css = cssOf(customElements.get("af-activity-row") as typeof LitElement);
    expect(css).toMatch(/\.cols \{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
    expect(css).toMatch(/@container \(width < 480px\) \{\s*\.cols \{[^}]*flex-wrap: wrap/);
    expect(css).not.toMatch(/repeating-linear-gradient/);
  });
});

async function activity(size: PanelSize, fixture: "default" | "empty" = "default") {
  const store = new Store({ now: () => NOW });
  await store.start(createMockTransport({ delayScale: 0, fixture, now: () => NOW }));
  const host = document.createElement("div") as unknown as LitElement;
  const view = document.createElement("af-view-activity") as LitElement & { route: unknown };
  view.route = parseRoute("/activity");
  document.body.append(host as unknown as Node);
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  (host as unknown as HTMLElement).append(view);
  await settle(view);
  return view;
}

describe("activity: automation examples out of the daily log", () => {
  it.each<[PanelSize, "default" | "empty", "de" | "en"]>([
    ["wide", "default", "de"],
    ["narrow", "default", "de"],
    ["medium", "default", "en"],
    ["wide", "empty", "de"],
    ["narrow", "empty", "en"],
  ])("%s, %s, %s: one closed disclosure at the very end", async (size, fixture, lang) => {
    setLanguage(lang, "24");
    const view = await activity(size, fixture);
    const auto = qa<HTMLElement & { open: boolean; heading: string }>(view, "af-disclosure");
    expect(auto).toHaveLength(1);
    const d = auto[0]!;
    expect(d.heading).toBe(lang === "de" ? "Für Automationen" : "For automations");
    expect(d.open, "closed by default").toBe(false);
    expect(d.parentElement!.lastElementChild, "the last thing on the page").toBe(d);
    const log = fixture === "empty" ? q(view, "af-empty") : qa(view, "af-activity-row").at(-1)!.closest(".group");
    expect(log).not.toBeNull();
    expect(log!.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING, "never above the log").toBeTruthy();
    // the three snippets with their copy buttons live inside it, not in the log
    expect(d.querySelectorAll("pre")).toHaveLength(3);
    expect(d.querySelectorAll("af-icon-button[icon=copy]")).toHaveLength(3);
    expect(qa(view, ".wrap > section, .wrap > .example")).toHaveLength(0);
  });

  it("opens and closes on its heading", async () => {
    const view = await activity("wide");
    const d = q<LitElement & { open: boolean }>(view, "af-disclosure")!;
    await settle(d);
    const button = q<HTMLButtonElement>(d, "button")!;
    expect(button.getAttribute("aria-expanded")).toBe("false");
    button.click();
    await settle(d);
    expect(d.open).toBe(true);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    button.click();
    await settle(d);
    expect(d.open).toBe(false);
  });
});

describe("activity: the search rule runs under the filter button", () => {
  it("draws one rule under the whole phone row and lays the field's underline on it", async () => {
    const view = await activity("narrow");
    const tools = q<HTMLElement>(view, ".tools")!;
    expect([...tools.children].map((c) => c.localName)).toEqual(["af-field", "span"]);
    const css = cssOf(view);
    expect(css).toMatch(/\.tools \{[^}]*align-items: flex-end;[^}]*border-bottom: var\(--af-border-strong\)/);
    expect(css).toMatch(/\.tools af-field\.search \{[^}]*margin-bottom: calc\(-1 \* var\(--af-line-w\)\)/);
  });

  it("keeps the groups and the search as items of one wrapping line, the search growing into the rest of it", async () => {
    const css = cssOf(await activity("wide"));
    expect(css).not.toMatch(/\.field \+ \.field/);
    expect(css).not.toMatch(/margin-left: auto/);
    expect(css).not.toMatch(/@container/);
    expect(css).toMatch(/\.search \{[^}]*flex: 1 1 calc/);
  });

  it("has no phone row on a wide screen", async () => {
    const view = await activity("wide");
    expect(q(view, ".tools")).toBeNull();
    expect(q(view, ".toolbar af-field.search")).not.toBeNull();
  });
});

describe("activity: the filter sheet does not wait for the way back", () => {
  it("closes when the page goes to the back of the stack and stays closed when it returns", async () => {
    const store = new Store({ now: () => NOW });
    await store.start(createMockTransport({ delayScale: 0, fixture: "default", now: () => NOW }));
    const host = document.createElement("div");
    document.body.append(host);
    new ContextProvider(host, { context: storeContext, initialValue: store });
    new ContextProvider(host, { context: sizeContext, initialValue: "narrow" });
    const phase = new ContextProvider(host, { context: layerPhaseContext, initialValue: "active" as LayerPhase });
    const view = document.createElement("af-view-activity") as LitElement & { route: unknown };
    view.route = parseRoute("/activity");
    host.append(view);
    await settle(view);
    q<HTMLElement>(view, "af-icon-button[icon=sliders]")!.click();
    await settle(view);
    expect(q<HTMLElement & { open: boolean }>(view, "af-sheet")!.open).toBe(true);
    phase.setValue("outgoing");
    phase.setValue("hidden");
    phase.setValue("active");
    await settle(view);
    expect(q<HTMLElement & { open: boolean }>(view, "af-sheet")!.open).toBe(false);
  });
});
