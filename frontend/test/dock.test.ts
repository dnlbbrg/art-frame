// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { describe, expect, it } from "vitest";
import type { DeliveryEntry } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import type { PanelSize } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { dockSummary, isOwnNewSend, type AfDock } from "../src/components/af-dock";
import type { AfTicket } from "../src/components/af-ticket";
import "../src/components/af-dock";
import { trackLanding } from "../src/components/drag-landing";
import { delivery, mount } from "./dock-support";

describe("delivery dock", () => {
  it("shows one collapsed 48 px bar on wide, never an open ticket stack", async () => {
    const { dock } = await mount([delivery("a", "uploading")]);
    const root = dock.shadowRoot!;
    expect(root.querySelector(".summary")).not.toBeNull();
    expect(root.querySelector(".summary")?.getAttribute("aria-expanded")).toBe("false");
    expect(root.querySelectorAll("af-ticket")).toHaveLength(0);
    expect(root.querySelector(".summary .title")?.textContent).toBe("Bild a");
  });

  it("expands into a popover with every ticket and collapses again", async () => {
    const { dock } = await mount([delivery("a", "uploading"), delivery("b", "confirming")]);
    const root = dock.shadowRoot!;
    // the top job's own title with "+1" for the other job, never a bare "2 Aufträge"
    expect(root.querySelector(".summary .title")?.textContent).toMatch(/^Bild [ab]$/);
    expect(root.querySelector(".summary .more")?.textContent).toBe("+1");
    (root.querySelector(".summary") as HTMLButtonElement).click();
    await dock.updateComplete;
    expect(root.querySelector(".summary")?.getAttribute("aria-expanded")).toBe("true");
    expect(root.querySelectorAll(".pop af-ticket")).toHaveLength(2);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await new Promise((r) => setTimeout(r, 0));
    await dock.updateComplete;
    expect(root.querySelector(".summary")?.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens on its own only for a send the user just started here", async () => {
    // A panel send that came with the bootstrap (created just now) still does not pop the dock open.
    const { dock, store } = await mount([delivery("old", "uploading", { source: "panel", created_at: new Date().toISOString() })]);
    const root = dock.shadowRoot!;
    expect(root.querySelector(".summary")?.getAttribute("aria-expanded")).toBe("false");
    store.applyDelivery(delivery("other", "queued", { source: "schedule", created_at: new Date().toISOString() }));
    await dock.updateComplete;
    expect(root.querySelector(".summary")?.getAttribute("aria-expanded")).toBe("false");
    store.applyDelivery(delivery("mine", "queued", { source: "panel", created_at: new Date().toISOString() }));
    await dock.updateComplete;
    await dock.updateComplete;
    expect(root.querySelector(".summary")?.getAttribute("aria-expanded")).toBe("true");
  });

  it("a send from a picture dropped on a frame opens the dock only after the picture has landed", async () => {
    const { dock, store } = await mount([]);
    const root = dock.shadowRoot!;
    let land!: () => void;
    trackLanding(new Promise<void>((r) => (land = r)));
    store.applyDelivery(delivery("dropped", "queued", { source: "panel", created_at: new Date().toISOString() }));
    await dock.updateComplete;
    await dock.updateComplete;
    expect(root.querySelector(".summary")?.getAttribute("aria-expanded"), "the landing stays in sight").toBe("false");
    land();
    await new Promise((r) => setTimeout(r, 0));
    await dock.updateComplete;
    expect(root.querySelector(".summary")?.getAttribute("aria-expanded")).toBe("true");
  });

  it("summarises the most urgent delivery with its own timer", () => {
    const now = Date.now();
    const list = [
      delivery("new", "uploading", { created_at: new Date(now - 5_000).toISOString() }),
      delivery("bad", "failed", { created_at: new Date(now - 30_000).toISOString(), updated_at: new Date(now - 18_000).toISOString() }),
      delivery("old", "confirming", { created_at: new Date(now - 90_000).toISOString() }),
    ];
    const s = dockSummary(list, now)!;
    expect(s.top.id).toBe("bad");
    expect(s.count).toBe(3);
    expect(s.seconds).toBe(12);
    expect(dockSummary([], now)).toBeNull();
    expect(isOwnNewSend(delivery("x", "queued", { source: "panel", created_at: new Date(now).toISOString() }), now)).toBe(true);
    expect(isOwnNewSend(delivery("x", "shown", { source: "panel", created_at: new Date(now).toISOString() }), now)).toBe(false);
  });
});

describe("dock summary on every width", () => {
  it("names the phase and the timer of the same delivery, wide and narrow alike", async () => {
    const now = Date.now();
    const list = [
      delivery("pears", "queued", { image_title: "Stillleben mit Birnen", created_at: new Date(now - 3_000).toISOString() }),
      delivery("house", "evicting", { image_title: "Gewächshaus", created_at: new Date(now - 40_000).toISOString() }),
      delivery("done", "shown", { image_title: "Fertig" }),
    ];
    const s = dockSummary(list, now)!;
    // The timer is the elapsed time of the delivery whose phase the bar names, not of the oldest job.
    expect(s.seconds).toBe(Math.floor((now - Date.parse(s.top.created_at)) / 1000));
    expect(s.seconds).toBeLessThan(60);

    const read = async (size: PanelSize) => {
      const { dock } = await mount(list, size);
      const root = dock.shadowRoot!;
      const value = { phase: root.querySelector(".phase")?.textContent ?? "", time: root.querySelector(".time")?.textContent ?? "" };
      dock.parentElement!.remove();
      return value;
    };
    const wide = await read("wide");
    const narrow = await read("narrow");
    expect(wide.phase).toBe("Wartet");
    expect(narrow.phase).toBe("Wartet");
    expect(wide.time).toMatch(/^seit \d\u00a0s$/);
    // the bar of a phone has no room for the word
    expect(narrow.time).toBe(wide.time.replace("seit ", ""));
  });
});

describe("dock: a job past its range", () => {
  it("ranks above moving jobs and below failed ones, judged by each frame's own range", () => {
    const now = Date.now();
    const at = (s: number) => new Date(now - s * 1000).toISOString();
    const pears = delivery("pears", "queued", { created_at: at(3) });
    const house = delivery("house", "evicting", { created_at: at(2 * 3600) });
    const bad = delivery("bad", "failed", { created_at: at(30) });
    expect(dockSummary([pears, house], now)!.top.id).toBe("house");
    expect(dockSummary([pears, house, bad], now)!.top.id).toBe("bad");
    // a frame whose range is longer than the elapsed time keeps the job as normal progress
    const fresh = delivery("fresh", "uploading", { created_at: at(1) });
    const slow = delivery("slow", "uploading", { created_at: at(300) });
    expect(dockSummary([fresh, slow], now, () => ({ median_s: 200, p90_s: 400 }))!.top.id).toBe("fresh");
    expect(dockSummary([fresh, slow], now)!.top.id).toBe("slow");
  });
});

describe("dock alert", () => {
  it("marks a failed delivery as an alert on the narrow bar like on the wide summary", async () => {
    const list = [delivery("bad", "failed", { image_title: "Nachtcafé" })];
    for (const size of ["wide", "narrow"] as PanelSize[]) {
      const { dock } = await mount(list, size);
      expect(dock.shadowRoot!.querySelector(".phase")?.classList.contains("alert"), size).toBe(true);
      dock.parentElement!.remove();
    }
  });
});

describe("ticket", () => {
  it("names the expected range once, under the timer, not again in the sentence", async () => {
    setLanguage("de");
    const store = new Store();
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    document.body.append(host);
    const el = document.createElement("af-ticket") as AfTicket;
    el.delivery = delivery("c", "confirming", { updated_at: new Date().toISOString() });
    host.append(el);
    await el.updateComplete;
    const text = el.shadowRoot!.textContent ?? "";
    expect(text.match(/10[\s\u00a0]bis[\s\u00a0]\d+[\s\u00a0]s/gi)).toHaveLength(1);
    expect(el.shadowRoot!.querySelector(".time .usually")).not.toBeNull();
    host.remove();
  });
});

describe("dock summary: the same lines on every width, also with long timers", () => {
  const at = (s: number) => new Date(Date.now() - s * 1000).toISOString();
  const lines = (dock: AfDock) => {
    const root = dock.shadowRoot!;
    return {
      title: root.querySelector(".title")?.textContent ?? "",
      more: root.querySelector(".more")?.textContent ?? "",
      phase: (root.querySelector(".phase")?.textContent ?? "").trim(),
      time: root.querySelector(".time")?.textContent ?? "",
    };
  };

  for (const size of ["wide", "medium", "narrow"] as PanelSize[]) {
    it(`${size}: the top job's full title on the first line, +N beside it, its state below`, async () => {
      const list = [
        delivery("a", "uploading", { image_title: "Spiegelung im Teich am frühen Morgen", created_at: at(2 * 3600 + 19 * 60) }),
        delivery("b", "queued", { image_title: "Birnen", created_at: at(3) }),
        delivery("c", "queued", { image_title: "Äpfel", created_at: at(2) }),
      ];
      const { dock } = await mount(list, size);
      const l = lines(dock);
      expect(l.title).toBe("Spiegelung im Teich am frühen Morgen");
      expect(l.more).toBe("+2");
      expect(l.phase).toBe("Dauert zu lang");
      expect(l.time).toMatch(size === "narrow" ? /^2\s+Std\. 19\s+Min\.$/ : /^seit 2\s+Std\. 19\s+Min\.$/);
      dock.parentElement!.remove();
    });
  }

  it("one job: no +N", async () => {
    const { dock } = await mount([delivery("a", "uploading", { created_at: at(5) })]);
    expect(lines(dock).more).toBe("");
    dock.parentElement!.remove();
  });
});

describe("dock state colours are readable", () => {
  const at = (s: number) => new Date(Date.now() - s * 1000).toISOString();
  const cases: [string, DeliveryEntry, string][] = [
    ["stuck", delivery("s", "uploading", { created_at: at(3600) }), "stuck"],
    ["failed", delivery("f", "failed"), "alert"],
    ["unconfirmed", delivery("u", "unconfirmed"), "unconfirmed"],
    ["running", delivery("r", "uploading", { created_at: at(5) }), ""],
  ];
  for (const size of ["wide", "narrow"] as PanelSize[])
    for (const [name, d, tone] of cases)
      it(`${size} ${name}: neutral text, the state colour only as the marker`, async () => {
        const { dock } = await mount([d], size);
        const phase = dock.shadowRoot!.querySelector(".phase")!;
        expect(phase.className.trim()).toBe(`phase ${tone}`.trim());
        expect(!!phase.querySelector(".swatch")).toBe(tone !== "");
        dock.parentElement!.remove();
      });

  it("never sets the phase text in the warning or danger ink", async () => {
    const { AfDock } = await import("../src/components/af-dock");
    const css = [AfDock.styles]
      .flat(Infinity)
      .map((x) => (x as { cssText?: string }).cssText ?? "")
      .join("\n");
    const rule = /\.phase\.alert,\s*\.phase\.unconfirmed,\s*\.phase\.stuck \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toMatch(/color: var\(--af-text\)/);
    expect(css).not.toMatch(/color: var\(--af-(warning|danger)-text\)/);
    expect(css).toMatch(/\.phase\.stuck \.swatch \{[^}]*--swatch: var\(--af-warning\)/);
    expect(css).toMatch(/\.phase\.alert \.swatch \{[^}]*--swatch: var\(--af-danger\)/);
    // "Nicht bestätigt" is grey like the activity row (phaseSwatch), never danger
    expect(css).toMatch(/\.phase\.unconfirmed \.swatch \{[^}]*--swatch: var\(--af-line-strong\)/);
  });
});

describe("dock: a short grace above p90 before 'Dauert zu lang'", () => {
  const at = (s: number) => new Date(Date.now() - s * 1000).toISOString();
  it.each([
    [40, "Hochladen"],
    [55, "Hochladen"],
    [66, "Hochladen"],
    [70, "Dauert zu lang"],
  ])("default range, %i s: %s", async (seconds, label) => {
    const { dock } = await mount([delivery("a", "uploading", { created_at: at(seconds) })]);
    expect(dock.shadowRoot!.querySelector(".phase")?.textContent?.trim()).toBe(label);
    dock.parentElement!.remove();
  });
});
