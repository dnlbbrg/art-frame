// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { DeliveryEntry, FrameEntry } from "../src/api/contract";
import { formatClock, setLanguage } from "../src/i18n";
import { createMockTransport } from "../src/data/mock";
import type { FixtureName } from "../src/data/fixtures";
import { frameState } from "../src/data/frame-state";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { AfFrameDetail } from "../src/views/frames/frame-detail";
import type { AfFrameUnit } from "../src/views/frames/frame-unit";
import type { AfViewFrames } from "../src/views/frames/frames-view";
import { keepCompounds } from "../src/views/frames/logic";
import { flipped } from "../src/views/frames/frame-settings";
import type { AfTicket } from "../src/components/af-ticket";
import { AfDock } from "../src/components/af-dock";
import { isStuck } from "../src/data/delivery";
import { cssOf } from "./frames-css";
import "../src/views/frames/frames-view";
import "../src/views/frames/frame-detail";
import "../src/views/frames/frame-album";
import "../src/views/frames/frame-unit";
import "../src/components/af-ticket";
import "../src/components/af-dock";

const UPDATE = "artframe_studio/frame/update";
const GEN1 = "AA0000000001";
const GEN2 = "AA0000000003";

interface Rig {
  store: Store;
  host: HTMLElement;
  calls: { type: string; payload: unknown }[];
}

async function rig(options: { size?: PanelSize; fixture?: FixtureName; updateError?: string } = {}): Promise<Rig> {
  const mock = createMockTransport({ delayScale: 0, fixture: options.fixture });
  const calls: Rig["calls"] = [];
  const transport: Transport = {
    call: (async (type: string, payload: unknown) => {
      calls.push({ type, payload });
      if (type === UPDATE && options.updateError) throw new Error(options.updateError);
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
    subscribe: (h) => mock.subscribe(h),
    upload: (f, o) => mock.upload(f, o),
    uploadBackground: (f, n, o) => mock.uploadBackground(f, n, o),
  };
  const store = new Store();
  await store.start(transport);
  const host = document.createElement("div");
  new ContextProvider(host, { context: storeContext, initialValue: store });
  new ContextProvider(host, { context: sizeContext, initialValue: options.size ?? "wide" });
  document.body.append(host);
  return { store, host, calls };
}

async function mount<T extends HTMLElement & { updateComplete: Promise<unknown> }>(r: Rig, tag: string, props: Record<string, unknown>): Promise<T> {
  const el = document.createElement(tag) as T;
  Object.assign(el, props);
  r.host.append(el);
  await el.updateComplete.then(() => new Promise((ok) => requestAnimationFrame(ok))); // the titles are fitted in that frame
  return el;
}

async function settled(el: HTMLElement & { updateComplete: Promise<unknown> }): Promise<void> {
  await vi.waitFor(() => expect((el as unknown as { settled: boolean }).settled).toBe(true));
  await el.updateComplete;
}

function patchFrame(r: Rig, id: string, change: (f: FrameEntry) => FrameEntry): FrameEntry {
  const frames = r.store.state.frames.map((f) => (f.info.device_id === id ? change(structuredClone(f)) : f));
  r.store.state = { ...r.store.state, frames };
  return r.store.frame(id)!;
}

const text = (el: Element | null | undefined): string => el?.textContent?.replace(/\s+/g, " ").trim() ?? "";

/** The detail at a given container width (the resize observer does not run in happy-dom). */
async function detailAt(r: Rig, id: string, width: number): Promise<AfFrameDetail> {
  const el = await mount<AfFrameDetail>(r, "af-frame-detail", { deviceId: id, basePath: "/af" });
  const inner = el as unknown as { width: number; resize: ResizeObserver };
  inner.resize.disconnect();
  inner.width = width;
  await el.updateComplete;
  await settled(el);
  return el;
}

function delivery(phase: DeliveryEntry["phase"], deviceId: string, ageS: number): DeliveryEntry {
  return {
    id: `d-${phase}`,
    device_id: deviceId,
    image_id: "img-0001",
    variant_key: "v",
    priority: 0,
    phase,
    created_at: new Date(Date.now() - ageS * 1000).toISOString(),
    updated_at: new Date(Date.now() - 5_000).toISOString(),
    source: "manual",
    fit: "cover",
    temporary_seconds: null,
    error: null,
    timings: {},
    image_title: "Morgenlicht über dem Fjord",
    image_thumb_url: null,
    image_avg_color: null,
  };
}

beforeAll(() => setLanguage("de"));

afterEach(() => {
  document.body.innerHTML = "";
  setLanguage("de");
  vi.restoreAllMocks();
});

/* ------------------------------------------------------------------ FRAMES-POS-GAP */

describe("control bar without a position: the chevrons sit together", () => {
  const album = (r: Rig, el: AfFrameDetail, load: unknown): Promise<unknown> => {
    (el as unknown as { album: unknown }).album = load;
    return el.updateComplete;
  };
  const noneShown = { status: "ready", capacity: 10, entries: [{ image_index: 1, on_frame: false, title: null, proxied_thumb_url: "/a" }] };
  const shown = {
    status: "ready",
    capacity: 10,
    entries: [
      { image_index: 1, on_frame: false, title: null, proxied_thumb_url: "/a" },
      { image_index: 2, on_frame: true, title: null, proxied_thumb_url: "/b" },
    ],
  };

  for (const [layout, width] of [
    ["desktop", 1440],
    ["mobile", 390],
  ] as const) {
    for (const [name, load] of [
      ["no picture of the list shown", noneShown],
      ["album not available", { status: "error", code: "unknown" }],
    ] as const) {
      it(`${layout}, ${name}: no position element, next follows previous`, async () => {
        const r = await rig({ size: width < 600 ? "narrow" : "wide" });
        const el = await detailAt(r, GEN1, width);
        await album(r, el, load);
        const root = el.shadowRoot!;
        expect(root.querySelector(".pos")).toBeNull();
        const prev = root.querySelector('.control af-icon-button[icon="previous"]');
        expect(prev?.nextElementSibling?.getAttribute("icon")).toBe("next");
      });
    }

    it(`${layout}, album still loading: the position keeps its place, hidden, so the bar does not grow later`, async () => {
      const r = await rig({ size: width < 600 ? "narrow" : "wide" });
      const el = await detailAt(r, GEN1, width);
      await album(r, el, { status: "loading" });
      const pos = el.shadowRoot!.querySelector(".pos");
      expect(pos?.classList.contains("pending")).toBe(true);
      expect(pos?.getAttribute("aria-hidden")).toBe("true");
      expect(pos?.previousElementSibling?.getAttribute("icon")).toBe("previous");
      expect(pos?.nextElementSibling?.getAttribute("icon")).toBe("next");
    });

    it(`${layout}, Gen 1 without the album list: no position, the chevrons stay`, async () => {
      const r = await rig({ size: width < 600 ? "narrow" : "wide" });
      patchFrame(r, GEN1, (f) => ({ ...f, info: { ...f.info, capabilities: { ...f.info.capabilities, album_list: "unsupported" } } }));
      const el = await detailAt(r, GEN1, width);
      const root = el.shadowRoot!;
      expect(root.querySelector(".pos")).toBeNull();
      expect(root.querySelectorAll('.control af-icon-button[icon="previous"], .control af-icon-button[icon="next"]')).toHaveLength(2);
    });

    it(`${layout}, a picture of the list shown: the position sits between the chevrons`, async () => {
      const r = await rig({ size: width < 600 ? "narrow" : "wide" });
      const el = await detailAt(r, GEN2, width);
      await album(r, el, shown);
      const pos = el.shadowRoot!.querySelector(".pos");
      expect(text(pos)).toBe(width < 600 ? "2 / 2" : "Bild 2 von 2");
      expect(pos?.previousElementSibling?.getAttribute("icon")).toBe("previous");
      expect(pos?.nextElementSibling?.getAttribute("icon")).toBe("next");
    });
  }

  it("mobile: without a position the chevrons move to the end of the bar", () => {
    expect(cssOf(AfFrameDetail)).toMatch(/\.one \.control:not\(:has\(\.pos\)\) :is\(\.pick, \.edit\) \+ \.sep\s*\{[^}]*margin-left:\s*auto/);
  });
});

/* ------------------------------------------------------------------ FRAMES-APP-PICTURE-HEADLINE, TITLE-WRAP, META-ROW, GEN1-HONESTY */

describe("frame card label", () => {
  const unitOf = (r: Rig, id: string): Promise<AfFrameUnit> => mount<AfFrameUnit>(r, "af-frame-unit", { deviceId: id });
  // the rows of the text, top to bottom: the name line is its own children (name, state word), then the rest
  const rows = (u: AfFrameUnit): string[] =>
    [...(u.shadowRoot?.querySelector(".label")?.children ?? [])].flatMap((c) =>
      c.classList.contains("head") ? [...c.children].map((k) => k.className.split(" ")[0]!) : [c.className.split(" ")[0] === "line" ? c.className.split(" ")[1]! : c.className.split(" ")[0]!],
    );

  for (const lang of ["de", "en"] as const) {
    it(`${lang}: the frame's name heads every card, the app as a picture source is not repeated`, async () => {
      setLanguage(lang);
      const r = await rig();
      const units: AfFrameUnit[] = [];
      for (const f of r.store.state.frames) {
        patchFrame(r, f.info.device_id, (e) => ({ ...e, current_title: null }));
        units.push(await unitOf(r, f.info.device_id));
      }
      const heads = units.map((u) => text(u.shadowRoot?.querySelector(".art")));
      // four cards, four different headlines: each the frame's name
      expect(new Set(heads).size).toBe(units.length);
      expect(heads).toEqual(r.store.state.frames.map((f) => keepCompounds(f.info.name)));
      for (const u of units) {
        // no "Bild aus der SwitchBot-App" on every card: the source is said in the detail only
        expect(u.shadowRoot?.querySelector(".sub")).toBeNull();
        expect(text(u.shadowRoot?.querySelector(".label"))).not.toMatch(/SwitchBot/);
        expect(u.shadowRoot?.querySelector(".art")).not.toBeNull();
      }
    });

    it(`${lang}: a library picture's title follows the name, never above it`, async () => {
      setLanguage(lang);
      const r = await rig();
      const entry = r.store.frame(GEN2)!;
      const u = await unitOf(r, GEN2);
      expect(text(u.shadowRoot?.querySelector(".art"))).toBe(keepCompounds(entry.info.name));
      const sub = u.shadowRoot?.querySelector(".sub");
      expect(text(sub)).toBe(keepCompounds(entry.current_title!));
      expect(sub?.getAttribute("title")).toBe(entry.current_title);
      expect(
        rows(u)
          .filter((x) => x !== "state")
          .slice(0, 2),
      ).toEqual(["art", "sub"]);
    });

    it(`${lang}: no picture at all: no empty row under the name`, async () => {
      setLanguage(lang);
      const r = await rig();
      patchFrame(r, GEN2, (e) => ({ ...e, current_title: null, current_url: null }));
      const u = await unitOf(r, GEN2);
      expect(text(u.shadowRoot?.querySelector(".art"))).toBe(keepCompounds(r.store.frame(GEN2)!.info.name));
      expect(u.shadowRoot?.querySelector(".sub")).toBeNull();
    });

    it(`${lang}: a frame that never reported a picture says so once, on the state line, with no blank rows`, async () => {
      setLanguage(lang);
      const r = await rig({ fixture: "unknown" });
      const u = await unitOf(r, "AA0000000005");
      const none = lang === "de" ? "Noch ohne Bild" : "No picture yet";
      expect(text(u.shadowRoot?.querySelector(".art"))).toBe("Anrichte");
      expect(text(u.shadowRoot?.querySelector(".state"))).toBe(none);
      // "Anrichte", blank, "Noch ohne Bild", blank, "Keine Diashow. Der Rahmen kann selbst wechseln." no more: empty rows collapse
      for (const row of u.shadowRoot?.querySelector(".label")?.children ?? []) {
        if (!row.classList.contains("target")) expect(text(row), row.className).not.toBe("");
      }
      expect(rows(u)).not.toContain("sub");
    });

    it(`${lang}: a picture from the app on a Gen 1 frame: the name alone heads the card`, async () => {
      setLanguage(lang);
      const r = await rig({ fixture: "unknown" });
      const u = await unitOf(r, "AA0000000006");
      expect(text(u.shadowRoot?.querySelector(".art"))).toBe("Treppenhaus");
      expect(u.shadowRoot?.querySelector(".sub")).toBeNull();
    });

    for (const [gen, id] of [
      [1, GEN1],
      [2, GEN2],
    ] as const) {
      it(`${lang}, Gen ${gen}: the same rows in the same order, no battery above 20 %`, async () => {
        setLanguage(lang);
        const r = await rig();
        patchFrame(r, id, (e) => ({ ...e, current_title: "Dünen bei Sylt", status: e.status && { ...e.status, online: true, battery: 80 } }));
        const u = await unitOf(r, id);
        expect(rows(u).filter((x) => x !== "state")).toEqual(["art", "sub", "fact", "target", "actions"]);
        expect(u.shadowRoot?.querySelector(".fact.battery")).toBeNull();
      });
    }

    it(`${lang}: the one fact is the battery at 20 % or below, in the warning ink`, async () => {
      setLanguage(lang);
      const r = await rig();
      for (const [battery, low] of [
        [20, true],
        [21, false],
      ] as const) {
        patchFrame(r, GEN2, (e) => ({ ...e, status: e.status && { ...e.status, online: true, battery } }));
        const u = await unitOf(r, GEN2);
        const fact = u.shadowRoot?.querySelector(".fact");
        expect(fact?.classList.contains("battery"), `${battery} %`).toBe(low);
        if (low) expect(text(fact)).toBe(lang === "de" ? "Akku 20 %, bald aufladen" : "Battery 20%, charge soon");
      }
    });

    it(`${lang}: offline: the state word names since when, the fact says new pictures wait`, async () => {
      setLanguage(lang);
      const r = await rig();
      patchFrame(r, GEN2, (e) => ({ ...e, status: e.status && { ...e.status, online: false, battery: 9 } }));
      const u = await unitOf(r, GEN2);
      expect(u.shadowRoot?.querySelector(".state.offline")).toBeTruthy();
      expect(u.shadowRoot?.querySelector(".fact")?.classList.contains("waiting")).toBe(true);
      expect(text(u.shadowRoot?.querySelector(".fact"))).toBe(lang === "de" ? "Neue Bilder erscheinen, sobald sich der Rahmen meldet." : "New images appear as soon as the frame checks in.");
    });

    it(`${lang}: the next change and its schedule are two lines, no middle dot`, async () => {
      setLanguage(lang);
      const r = await rig();
      patchFrame(r, GEN2, (e) => ({
        ...e,
        status: e.status && { ...e.status, online: true },
        next_change: { at: new Date(Date.now() + 3_600_000).toISOString(), title: "Natur" } as NonNullable<typeof e.next_change>,
      }));
      const u = await unitOf(r, GEN2);
      const next = u.shadowRoot?.querySelector(".fact.next");
      expect(text(next)).not.toContain("·");
      expect(text(next)).toContain(lang === "de" ? "Diashow Natur" : "Slideshow Natur");
    });

    it(`${lang}, Gen 1 lagging report: no state word on the card, the long one stays in the detail`, async () => {
      setLanguage(lang);
      const r = await rig();
      r.store.state = { ...r.store.state, deliveries: [] };
      const entry = patchFrame(r, GEN1, (e) => ({ ...e, status: e.status && { ...e.status, online: true, observed_at: new Date().toISOString() } }));
      expect(frameState({ entry, nowMs: Date.now() }).kind).toBe("reported");
      const u = await unitOf(r, GEN1);
      // nothing is going on: no state word (the detail says when the cloud last reported)
      expect(u.shadowRoot?.querySelector(".state")).toBeNull();
    });

    for (const lag of [true, false]) {
      it(`${lang}, ${lag ? "Gen 1 (report may lag)" : "Gen 2"} without a schedule: ${lag ? "own slideshow possible" : "the picture stays"}`, async () => {
        setLanguage(lang);
        const r = await rig();
        patchFrame(r, GEN2, (e) => ({ ...e, next_change: null, reported_may_lag: lag, status: e.status && { ...e.status, online: true } }));
        const u = await unitOf(r, GEN2);
        const expected = lag
          ? lang === "de"
            ? "Keine Diashow. Der Rahmen kann selbst wechseln."
            : "No slideshow. The frame may change the picture itself."
          : lang === "de"
            ? "Bleibt, bis du wechselst"
            : "Stays until you change it";
        expect(text(u.shadowRoot?.querySelector(".fact"))).toBe(expected);
      });
    }
  }

  it("hyphenated compounds never break at their hyphen", () => {
    expect(keepCompounds("Bild aus der SwitchBot-App")).toBe("Bild aus der SwitchBot‑App");
    expect(keepCompounds("Büro-Links - Wand")).toBe("Büro‑Links - Wand");
    expect(keepCompounds("Morgenlicht über dem Fjord")).toBe("Morgenlicht über dem Fjord");
  });

  it("the name and the picture title are fitted on whole words (fitTitles)", async () => {
    const r = await rig();
    const u = await unitOf(r, GEN2);
    const art = u.shadowRoot?.querySelector<HTMLElement>(".art");
    expect(art?.dataset.title).toBe(keepCompounds(r.store.frame(GEN2)!.info.name));
    expect(text(art)).toBe(art?.dataset.title);
    const sub = u.shadowRoot?.querySelector<HTMLElement>(".sub");
    expect(sub?.dataset.title).toBe(keepCompounds(r.store.frame(GEN2)!.current_title!));
    expect(text(sub)).toBe(sub?.dataset.title);
  });
});

/* ------------------------------------------------------------------ FRAMES-APP-PICTURE-HEADLINE (detail) */

describe("detail caption: an unknown picture is a plain line", () => {
  for (const tag of ["af-frame-detail"]) {
    for (const lang of ["de", "en"] as const) {
      it(`${tag}, ${lang}`, async () => {
        setLanguage(lang);
        const r = await rig();
        patchFrame(r, GEN2, (e) => ({ ...e, current_title: null }));
        const el = await mount<HTMLElement & { updateComplete: Promise<unknown>; requestUpdate(): void }>(r, tag, { deviceId: GEN2, basePath: "/af" });
        const root = el.shadowRoot!;
        expect(root.querySelector(".caption .picture, .caption .pic")).toBeNull();
        expect(text(root.querySelector(".caption .source"))).toBe(lang === "de" ? "Bild aus der SwitchBot-App" : "Image from the SwitchBot app");
        patchFrame(r, GEN2, (e) => ({ ...e, current_title: "Dünen bei Sylt" }));
        el.requestUpdate();
        await el.updateComplete;
        expect(text(root.querySelector(".caption .picture, .caption .pic"))).toBe("Dünen bei Sylt");
        expect(root.querySelector(".caption .source")).toBeNull();
      });
    }
  }
});

/* ------------------------------------------------------------------ FRAMES-FRESHNESS-WORDING */

describe("one freshness wording in both layouts", () => {
  for (const tag of ["af-frame-detail"]) {
    for (const lang of ["de", "en"] as const) {
      for (const age of [10_000, 5 * 60_000]) {
        it(`${tag}, ${lang}, status ${age / 1000} s old: the header names when it was checked, as a clock time`, async () => {
          setLanguage(lang);
          const r = await rig();
          const observed = new Date(Date.now() - age).toISOString();
          patchFrame(r, GEN2, (e) => ({ ...e, status: e.status && { ...e.status, observed_at: observed } }));
          const el = await mount<HTMLElement & { updateComplete: Promise<unknown> }>(r, tag, { deviceId: GEN2, basePath: "/af" });
          const facts = text(el.shadowRoot?.querySelector(".facts"));
          const time = formatClock(observed).replaceAll("\u00a0", " ");
          expect(facts).toContain(lang === "de" ? `Zuletzt abgefragt um ${time}` : `Last checked at ${time}`);
          expect(facts).not.toMatch(/Gerade aktualisiert|Just updated|Stand vor|Status vor|Status gerade|ago/);
        });
      }
    }
  }
});

/* ------------------------------------------------------------------ FRAMES-STAGE-SEAM */

describe("wide detail: no seam under the dock", () => {
  it("the wall and the page ground run under the shell's dock padding", () => {
    const css = cssOf(AfFrameDetail);
    const wide = css.match(/\.detail\.wide\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(wide).toMatch(/margin-bottom:\s*calc\(-1 \* var\(--af-dock-h, 0px\)\)/);
    expect(wide).toMatch(/min-height:\s*calc\(var\(--_fill, 0px\) \+ var\(--af-dock-h, 0px\)\)/);
    expect(css).toMatch(/\.wide \.side\s*\{[^}]*padding:[^;]*var\(--af-dock-h, 0px\)/);
  });
});

/* ------------------------------------------------------------------ FRAMES-DETAIL-DEFER */

describe("detail: the shell first, the sections after the first frame", () => {
  for (const size of ["wide", "narrow"] as const) {
    it(`af-frame-detail, ${size}`, async () => {
      const r = await rig({ size });
      const el = await mount<AfFrameDetail>(r, "af-frame-detail", { deviceId: GEN2, basePath: "/af" });
      const root = el.shadowRoot!;
      // the first render: picture, name, control bar; no section yet
      expect(root.querySelector(".stage af-frame")).toBeTruthy();
      expect(root.querySelector("h1")?.textContent).toBe(r.store.frame(GEN2)!.info.name);
      expect(root.querySelector(".control")).toBeTruthy();
      expect(root.querySelector("section.sec")).toBeNull();
      await settled(el);
      expect(root.querySelectorAll("section.sec").length).toBeGreaterThan(2);
    });
  }

  it("another frame from the switcher keeps the sections in place (they no longer pop back in)", async () => {
    const r = await rig();
    const el = await mount<AfFrameDetail>(r, "af-frame-detail", { deviceId: GEN2, basePath: "/af" });
    await settled(el);
    el.deviceId = GEN1;
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector("section.sec")).toBeTruthy();
  });
});

/* ------------------------------------------------------------------ FRAMES-LIST-REGROUP */

describe("frames list: grouped from the known width in the first render", () => {
  for (const [width, narrow, wide] of [
    [390, true, false],
    [560, true, false],
    [900, false, false],
    [1440, false, true],
  ] as const) {
    it(`${width} px: grouped before the first paint, no observer needed`, async () => {
      const r = await rig();
      // happy-dom has no layout and its observer never answers: the view must measure on its own
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width, height: 900, top: 0, left: 0, right: width, bottom: 900, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
      const view = await mount<AfViewFrames>(r, "af-view-frames", { route: { section: "frames", params: [], path: "/frames", query: {} }, basePath: "/af" });
      await view.updateComplete;
      expect(view.hasAttribute("narrow")).toBe(narrow);
      expect(view.hasAttribute("wide")).toBe(wide);
      // the phone page paints no library tray, not even for one frame
      expect(view.shadowRoot?.querySelector("af-frames-tray") === null).toBe(narrow);
    });
  }

  it("a hidden list (no width yet) is left to the observer", async () => {
    const r = await rig();
    const view = await mount<AfViewFrames>(r, "af-view-frames", { route: { section: "frames", params: [], path: "/frames", query: {} }, basePath: "/af" });
    await view.updateComplete;
    expect(view.hasAttribute("narrow")).toBe(false);
  });
});

/* ------------------------------------------------------------------ FRAMES-DOCK-COVERS-TICKET */

describe("phone detail: the control bar never floats over the job ticket", () => {
  it("is a full-width bar on the page ground pinned to the bottom, not a floating card", () => {
    const css = cssOf(AfFrameDetail);
    const dock = css.match(/\.one \.control-dock\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(dock).toMatch(/position:\s*sticky/);
    expect(dock).toMatch(/bottom:\s*0/);
    expect(dock).toMatch(/background:\s*var\(--af-surface-ground\)/);
    const control = css.match(/\.one \.control\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(control).toMatch(/box-shadow:\s*none/);
  });

  for (const lang of ["de", "en"] as const) {
    it(`${lang}: a job running for two hours reads as stuck, in hours and minutes`, async () => {
      setLanguage(lang);
      const r = await rig({ size: "narrow" });
      const d = delivery("preparing", GEN2, 2 * 3600 + 19 * 60 + 19);
      const ticket = await mount<AfTicket>(r, "af-ticket", { delivery: d, static: true });
      const figure = ticket.shadowRoot?.querySelector(".figure");
      expect(figure?.textContent?.trim()).toBe(lang === "de" ? "seit 2 Std. 19 Min." : "for 2 h 19 min");
      expect(figure?.classList.contains("stuck")).toBe(true);
      expect(text(ticket.shadowRoot?.querySelector(".usually.stuck"))).toBe(lang === "de" ? "Dauert ungewöhnlich lang" : "Taking unusually long");
      expect(ticket.shadowRoot?.querySelector(".time .usually")).toBeNull();
    });

    it(`${lang}: a job within its range keeps the plain figure`, async () => {
      setLanguage(lang);
      const r = await rig({ size: "narrow" });
      const ticket = await mount<AfTicket>(r, "af-ticket", { delivery: delivery("preparing", GEN2, 20), static: true });
      expect(ticket.shadowRoot?.querySelector(".figure")?.classList.contains("stuck")).toBe(false);
      expect(ticket.shadowRoot?.querySelector(".time .usually")).toBeTruthy();
    });
  }
});

describe("stuck follows the range the ticket prints, on every surface", () => {
  it("a job is stuck once it runs past the printed upper end (p90) plus a short grace, not after a fixed ten minutes", () => {
    const stats = { median_s: 23, p90_s: 52 };
    expect(isStuck(delivery("preparing", GEN2, 50), stats, Date.now())).toBe(false);
    // p90 52 s plus the 15 s grace: a normal slow job never flashes "Dauert zu lang"
    expect(isStuck(delivery("preparing", GEN2, 60), stats, Date.now())).toBe(false);
    expect(isStuck(delivery("preparing", GEN2, 66), stats, Date.now())).toBe(false);
    expect(isStuck(delivery("preparing", GEN2, 69), stats, Date.now())).toBe(true);
    expect(isStuck(delivery("confirming", GEN2, 5 * 60), stats, Date.now())).toBe(true);
    expect(isStuck(delivery("preparing", GEN2, 5 * 60), { median_s: 200, p90_s: 400 }, Date.now())).toBe(false);
    // without history the default range applies
    expect(isStuck(delivery("uploading", GEN2, 60), null, Date.now())).toBe(false);
    expect(isStuck(delivery("uploading", GEN2, 90), null, Date.now())).toBe(true);
    // waiting in the queue and final phases are never stuck
    expect(isStuck(delivery("queued", GEN2, 3600), stats, Date.now())).toBe(false);
    expect(isStuck(delivery("shown", GEN2, 3600), stats, Date.now())).toBe(false);
    expect(isStuck(delivery("failed", GEN2, 3600), stats, Date.now())).toBe(false);
  });

  for (const lang of ["de", "en"] as const) {
    it(`${lang}: a job at five minutes drops "usually 10 to 52 s" on the ticket`, async () => {
      setLanguage(lang);
      const r = await rig({ size: "narrow" });
      const ticket = await mount<AfTicket>(r, "af-ticket", { delivery: delivery("preparing", GEN2, 5 * 60), static: true });
      expect(ticket.shadowRoot?.querySelector(".figure")?.classList.contains("stuck")).toBe(true);
      expect(ticket.shadowRoot?.querySelector(".time .usually")).toBeNull();
    });

    it(`${lang}: frame state on card and detail names a stuck job, a running one keeps its phase`, async () => {
      setLanguage(lang);
      const r = await rig();
      const entry = r.store.frame(GEN2)!;
      const stuck = frameState({ entry, delivery: delivery("preparing", GEN2, 2 * 3600), nowMs: Date.now() });
      expect(stuck.text).toBe(lang === "de" ? "Dauert zu lang" : "Taking too long");
      expect(stuck.color).toBe("var(--af-warning-text)");
      expect(stuck.swatch).toBe("var(--af-warning)");
      const running = frameState({ entry, delivery: delivery("preparing", GEN2, 20), nowMs: Date.now() });
      expect(running.text).toBe(lang === "de" ? "Vorbereiten" : "Preparing");
      expect(running.color).toBe("var(--af-text-2)");
    });

    for (const size of ["narrow", "wide"] as const) {
      it(`${lang} ${size}: the dock shows the stuck label with a warning marker, a running job its phase`, async () => {
        setLanguage(lang);
        const r = await rig({ size });
        r.store.state = { ...r.store.state, deliveries: [delivery("preparing", GEN2, 2 * 3600)] };
        const dock = await mount<AfDock>(r, "af-dock", {});
        // deliveries present at start never pop the dock; re-render once primed
        dock.requestUpdate();
        await dock.updateComplete;
        let phase = dock.shadowRoot?.querySelector(".phase");
        expect(text(phase)).toBe(lang === "de" ? "Dauert zu lang" : "Taking too long");
        expect(phase?.classList.contains("stuck")).toBe(true);
        expect(phase?.querySelector(".swatch")).toBeTruthy();
        expect(text(dock.shadowRoot?.querySelector(".time"))).toBe(`${size === "narrow" ? "" : lang === "de" ? "seit " : "for "}${lang === "de" ? "2 Std. 0 Min." : "2 h 0 min"}`);
        // the phase sits under the title on every width, so the long timer never squeezes the title
        expect(dock.shadowRoot?.querySelector(`${size === "narrow" ? ".bar" : ".summary"} .text > .title-row + .phase`)).toBeTruthy();

        r.store.state = { ...r.store.state, deliveries: [delivery("preparing", GEN2, 20)] };
        dock.requestUpdate();
        await dock.updateComplete;
        phase = dock.shadowRoot?.querySelector(".phase");
        expect(text(phase)).toBe(lang === "de" ? "Vorbereiten" : "Preparing");
        expect(phase?.classList.contains("stuck")).toBe(false);
        expect(phase?.querySelector(".swatch")).toBeNull();
        dock.remove();
      });
    }
  }
});

describe("detail without a schedule: Gen 1 never promises the picture stays", () => {
  for (const lang of ["de", "en"] as const) {
    for (const [gen, id] of [
      [1, GEN1],
      [2, GEN2],
    ] as const) {
      it(`${lang}, Gen ${gen}`, async () => {
        setLanguage(lang);
        const r = await rig();
        patchFrame(r, id, (e) => ({ ...e, next_change: null }));
        r.store.state = { ...r.store.state, rotations: [] };
        const el = await detailAt(r, id, 1200);
        const none = text(el.shadowRoot?.querySelector("af-frame-shows")?.shadowRoot?.querySelector(".sentence"));
        const stays = lang === "de" ? "Keine Diashow. Das Bild bleibt, bis du ein anderes schickst." : "No slideshow. The picture stays until you send another one.";
        const own =
          lang === "de"
            ? "Keine Diashow aus Home Assistant. Die eigene Diashow des Rahmens kann das Bild trotzdem wechseln."
            : "No slideshow from Home Assistant. The frame's own slideshow may still change the picture.";
        if (gen === 1) {
          expect(none).toContain(own);
          expect(none).not.toContain(stays);
        } else {
          expect(none).toContain(stays);
        }
      });
    }
  }
});

/* ------------------------------------------------------------------ FRAMES-TICKET-TITLE-CUT */

describe("ticket: the picture title wraps to two lines on whole words", () => {
  it("no ellipsis cut and no single line, on every width", async () => {
    const { AfTicket } = await import("../src/components/af-ticket");
    const css = cssOf(AfTicket);
    const title = css.match(/\n\s*\.title\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(title).toMatch(/max-height:\s*2lh/);
    expect(title).toMatch(/text-wrap:\s*balance/);
    expect(title).not.toMatch(/nowrap|ellipsis|anywhere|line-clamp/);
  });

  for (const narrow of [false, true]) {
    it(`${narrow ? "narrow" : "wide"}: the title is fitted by whole words (fitTitles)`, async () => {
      const r = await rig();
      const ticket = await mount<AfTicket>(r, "af-ticket", { delivery: delivery("uploading", GEN2, 20), static: true, narrow });
      const title = ticket.shadowRoot?.querySelector<HTMLElement>(".title");
      expect(title?.dataset.title).toBe("Morgenlicht über dem Fjord");
      expect(text(title)).toBe("Morgenlicht über dem Fjord");
    });
  }
});

/* ------------------------------------------------------------------ FRAMES-TIME-UNITS */

describe("temporary show: the label names what comes back and when", () => {
  for (const [lang, word] of [
    ["de", "Voriges Bild um"],
    ["en", "Previous picture at"],
  ] as const) {
    it(lang, async () => {
      setLanguage(lang);
      const r = await rig();
      const until = new Date(Date.now() + 12 * 60_000).toISOString();
      const entry = patchFrame(r, GEN2, (e) => ({ ...e, temporary: { until, restores_title: "Dünen bei Sylt" } }));
      const st = frameState({ entry, nowMs: Date.now() });
      expect(st.kind).toBe("temporary");
      expect(st.text).toBe(`${word} ${formatClock(until)}`);
      expect(st.text[0]).toBe(st.text[0]!.toUpperCase());
    });
  }
});

/* ------------------------------------------------------------------ FRAMES-TRAY-EMPTY */

describe("library tray with an empty library", () => {
  const list = (r: Rig): Promise<AfViewFrames> => mount<AfViewFrames>(r, "af-view-frames", { route: { section: "frames", params: [], path: "/frames", query: {} }, basePath: "/af" });
  const empty = (r: Rig): void => {
    r.store.state = { ...r.store.state, libraries: { "view:all": { key: "view:all", images: [], cursor: null, total: 0, loading: false, done: true, error: null } } };
  };
  /** The tray's content, after the tray (its own element) rendered the store's current state. */
  const trayEl = (v: AfViewFrames) => v.shadowRoot!.querySelector<HTMLElement & { updateComplete: Promise<unknown>; requestUpdate(): void }>("af-frames-tray")!;
  const tray = (v: AfViewFrames): ShadowRoot | null => trayEl(v)?.shadowRoot ?? null;
  const settle = async (v: AfViewFrames): Promise<void> => {
    v.requestUpdate();
    await v.updateComplete;
    trayEl(v).requestUpdate();
    await trayEl(v).updateComplete;
  };

  for (const lang of ["de", "en"] as const) {
    it(`${lang}: no drag hint, no "show all", one sentence and the upload in its row`, async () => {
      setLanguage(lang);
      const r = await rig();
      const v = await list(r);
      vi.spyOn(r.store, "library").mockReturnValue({ key: "x", images: [], cursor: null, total: 0, loading: false, done: true, error: null });
      empty(r);
      await settle(v);
      expect(tray(v)?.querySelector(".hint")).toBeNull();
      expect(tray(v)?.querySelector(".more")).toBeNull();
      const up = tray(v)?.querySelector("af-empty") as (HTMLElement & { headline: string; tier: string }) | null;
      expect(up?.tier).toBe("section");
      expect(up?.headline).toBe(
        lang === "de"
          ? "Noch keine Bilder in der Bibliothek. Lade welche hoch, dann sendest du sie von hier an einen Rahmen."
          : "No images in the library yet. Upload some, then send them from here to a frame.",
      );
      expect(tray(v)?.querySelector(".state af-button.upload")?.getAttribute("icon")).toBe("upload");
    });
  }

  it("budget used up and empty: the budget reason stays, the sentence too", async () => {
    const r = await rig();
    const v = await list(r);
    vi.spyOn(r.store, "library").mockReturnValue({ key: "x", images: [], cursor: null, total: 0, loading: false, done: true, error: null });
    vi.spyOn(r.store, "budgetExhausted").mockReturnValue(true);
    await settle(v);
    expect(tray(v)?.querySelector(".hint.warning")).toBeTruthy();
    expect(tray(v)?.querySelector("af-empty")).toBeTruthy();
  });

  it("pictures in the library: the hint, the link and the tiles, no upload zone", async () => {
    const r = await rig();
    const v = await list(r);
    await vi.waitFor(() => expect(tray(v)?.querySelector("af-thumb.tile")).toBeTruthy());
    expect(tray(v)?.querySelector(".hint")).toBeTruthy();
    expect(tray(v)?.querySelector(".more")).toBeTruthy();
    expect(tray(v)?.querySelector("af-empty")).toBeNull();
  });

  it("loading and failed: the hint stays, no upload zone (loading draws skeletons, failing the inline error)", async () => {
    const r = await rig();
    const v = await list(r);
    const lib = vi.spyOn(r.store, "library");
    for (const cache of [undefined, { key: "x", images: [], cursor: null, total: null, loading: false, done: false, error: "down" }]) {
      lib.mockReturnValue(cache);
      await settle(v);
      expect(tray(v)?.querySelector(".hint")).toBeTruthy();
      expect(tray(v)?.querySelector("af-empty")).toBeNull();
    }
  });
});
