// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { AfBanner, BANNER_EVENT, bannerBottom } from "../src/components/af-banner";
import { AfSheet } from "../src/components/af-sheet";
import { raisesKeyboard, returnTarget } from "../src/components/sheet-focus";
import { AfButton } from "../src/components/af-button";
import "../src/components/af-banner";
import "../src/components/af-sheet";
import "../src/components/af-icon-button";
import { AfMenu } from "../src/components/af-menu";
import { deepActiveElement } from "../src/styles/focus";
import { AfToastHost } from "../src/components/af-toast";
import { panelBox, panelHost, topLayers } from "../src/components/top-layer";
import type { PanelSize } from "../src/data/layout";
import { DOCK_EVENT } from "../src/data/layout";
import { made, PANEL, panel } from "./sheet-rig";

// no animation engine: sheets open and close at once, as under the motion helpers' fallback
(HTMLElement.prototype as { animate?: unknown }).animate = undefined;

afterEach(() => {
  for (const el of made.splice(0)) el.remove();
  topLayers.clear();
});

async function settle(...els: { updateComplete: Promise<unknown> }[]): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    await Promise.all(els.map((s) => s.updateComplete));
    await new Promise((ok) => setTimeout(ok, 0));
  }
}

async function openSheet(size: PanelSize, setup: (s: AfSheet) => void = () => {}): Promise<{ sheet: AfSheet; layer: HTMLElement }> {
  const { root } = panel(size);
  const sheet = document.createElement("af-sheet") as AfSheet;
  sheet.heading = "Bild wählen";
  setup(sheet);
  root.append(sheet);
  sheet.open = true;
  await settle(sheet);
  const layer = sheet.shadowRoot?.querySelector<HTMLElement>(".layer");
  if (!layer) throw new Error("no layer");
  return { sheet, layer };
}

const cssText = [AfSheet.styles]
  .flat(Infinity)
  .map((s) => (s as { cssText?: string }).cssText ?? "")
  .join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ");
const rule = (selector: string): string => {
  const at = cssText.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return cssText.slice(at, cssText.indexOf("}", at));
};

describe("sheet modes (DIALOGS-1)", () => {
  const cases: { name: string; size: PanelSize; setup: (s: AfSheet) => void; mode: string }[] = [
    { name: "sheet on wide docks", size: "wide", setup: () => {}, mode: "docked" },
    { name: "sheet on wide that may not dock overlays", size: "wide", setup: (s) => (s.dockable = false), mode: "side" },
    { name: "sheet on medium overlays", size: "medium", setup: () => {}, mode: "side" },
    { name: "sheet on narrow is a bottom sheet", size: "narrow", setup: () => {}, mode: "bottom" },
    { name: "dialog on wide", size: "wide", setup: (s) => (s.variant = "dialog"), mode: "dialog" },
    { name: "dialog on medium", size: "medium", setup: (s) => (s.variant = "dialog"), mode: "dialog" },
    { name: "dialog on narrow is a bottom sheet", size: "narrow", setup: (s) => (s.variant = "dialog"), mode: "bottom" },
    { name: "sized dialog on wide", size: "wide", setup: (s) => ((s.variant = "dialog"), (s.dialogSize = "xl")), mode: "dialog" },
  ];
  for (const c of cases) {
    it(`${c.name}: covers the panel's box, never the viewport or a page box`, async () => {
      const { layer } = await openSheet(c.size, c.setup);
      expect(layer.classList.contains(`mode-${c.mode}`)).toBe(true);
      expect(layer.getAttribute("popover")).toBe("manual");
      expect(layer.style.top).toBe(`${PANEL.top}px`);
      expect(layer.style.left).toBe(`${PANEL.left}px`);
      expect(layer.style.width).toBe(`${PANEL.width}px`);
      expect(layer.style.height).toBe(`${PANEL.height}px`);
      // the scrim belongs to every modal mode and fills the layer; the docked sheet has none
      expect(!!layer.querySelector(".scrim")).toBe(c.mode !== "docked");
    });
  }

  it("gives side sheets and dialogs the same gap on every side, below the banner edge", () => {
    for (const sel of [".layer.mode-side, .layer.mode-dialog"]) {
      expect(rule(sel)).toContain("padding: calc(var(--_top, 0px) + var(--_gap)) var(--_gap) var(--_gap)");
    }
    expect(rule(".layer")).toContain("--_gap: var(--af-space-6)");
  });

  it("docks below the toolbar or the banner, with the same gap", () => {
    expect(rule(".layer.mode-docked")).toContain("padding: calc(max(var(--af-toolbar-h), var(--_top, 0px)) + var(--_gap)) var(--_gap) var(--_gap)");
  });

  it("rounds a desktop panel like a dialog (radius-md) and only the top of a bottom sheet with radius-lg", () => {
    expect(rule(".mode-side .panel, .mode-docked .panel")).toContain("border-radius: var(--af-radius-md)");
    expect(rule(".mode-dialog .panel")).toContain("border-radius: var(--af-radius-md)");
    expect(rule(".mode-side .panel, .mode-docked .panel")).not.toContain("radius-lg");
    expect(rule(".mode-dialog .panel")).not.toContain("radius-lg");
    expect(rule(".mode-bottom .panel")).toContain("border-radius: var(--af-radius-lg) var(--af-radius-lg) 0 0");
    expect(rule(".mode-bottom .panel")).toContain("padding-bottom: var(--af-safe-bottom)");
  });

  it("never sizes a panel past the layer's padded box (margin top and bottom)", () => {
    expect(rule(".mode-dialog .panel")).toContain("max-height: 100%");
    expect(rule(".framed.mode-dialog .panel")).toContain("max-height: min(var(--_h), 100%)");
    expect(rule(".mode-side .panel, .mode-docked .panel")).toContain("height: 100%");
    expect(cssText).not.toMatch(/100% - (32|64)px/);
  });

  // every option a bottom sheet has on narrow: sheet as tall as its content, at peek or full, dialog plain or sized
  const heights: { name: string; setup: (s: AfSheet) => void; full: boolean; fit: boolean }[] = [
    { name: "sheet without a detent (filter, frame settings)", setup: () => {}, full: false, fit: true },
    { name: "sheet at peek", setup: (s) => (s.detent = "peek"), full: false, fit: false },
    { name: "sheet at full", setup: (s) => (s.detent = "full"), full: true, fit: false },
    { name: "plain dialog (confirm)", setup: (s) => (s.variant = "dialog"), full: false, fit: true },
    { name: "small dialog", setup: (s) => ((s.variant = "dialog"), (s.dialogSize = "sm")), full: false, fit: true },
    { name: "medium dialog", setup: (s) => ((s.variant = "dialog"), (s.dialogSize = "md")), full: true, fit: false },
    { name: "dialog set to full", setup: (s) => ((s.variant = "dialog"), (s.detent = "full")), full: true, fit: false },
  ];
  for (const c of heights) {
    it(`sizes a ${c.name} on narrow: ${c.full ? "full height" : c.fit ? "as tall as its content" : "peek"}`, async () => {
      const { layer } = await openSheet("narrow", c.setup);
      const box = layer.querySelector(".panel");
      expect(box?.classList.contains("full")).toBe(c.full);
      expect(box?.classList.contains("fit")).toBe(c.fit);
    });
  }

  it("caps a peek sheet at half the panel; fitting and full sheets keep one top inset (64 px, more below a notch)", () => {
    expect(rule(".mode-bottom .panel")).toContain("max-height: 50%");
    expect(rule(".mode-bottom .panel")).toContain("--_inset: max(var(--af-space-16), calc(var(--af-safe-top) + var(--af-space-12)))");
    expect(rule(".mode-bottom .panel.fit")).toContain("max-height: calc(100% - var(--_inset))");
    expect(rule(".mode-bottom .panel.full")).toContain("max-height: calc(100% - var(--_inset))");
    expect(rule(".mode-bottom .panel.full")).toContain("height: calc(100% - var(--_inset))");
    expect(cssText).not.toContain("100% - 24px");
  });

  it("drags a peek sheet up to full, and leaves a sheet without a detent as it is", async () => {
    for (const detent of ["peek", ""] as const) {
      const { sheet, layer } = await openSheet("narrow", (s) => (s.detent = detent));
      const grip = layer.querySelector<HTMLElement>(".grip")!;
      grip.setPointerCapture = () => {};
      const at = (type: string, y: number, t: number) => {
        const e = new PointerEvent(type, { bubbles: true, clientY: y, pointerId: 1 });
        Object.defineProperty(e, "timeStamp", { value: t });
        grip.dispatchEvent(e);
      };
      at("pointerdown", 600, 0);
      at("pointermove", 500, 100);
      at("pointerup", 480, 200);
      await settle(sheet);
      expect(sheet.detent, detent || "none").toBe(detent === "peek" ? "full" : "");
    }
  });

  it("one footer on a phone: equal halves that wrap to full rows, text and a lone action span the row, cancel gets a line", () => {
    const foot = rule(".mode-bottom footer, .framed.mode-bottom footer");
    expect(foot).toContain("display: flex");
    expect(foot).toContain("flex-wrap: wrap");
    expect(foot).toContain("--af-button-quiet-line: var(--af-line-strong)");
    expect(rule(".mode-bottom footer ::slotted(*)")).toContain("flex: 1 1 100%");
    const button = rule(".mode-bottom footer ::slotted(af-button)");
    expect(button).toContain("flex: 1 1 calc((100% - var(--af-space-3)) / 2)");
    expect(button).toContain("min-width: fit-content");
    expect(foot).not.toContain("column");
    expect(cssText).not.toContain(".narrow-stack");
  });

  it("gives a quiet button its line only where a footer asks for it", () => {
    const own = ([AfButton.styles].flat(Infinity) as { cssText?: string }[])
      .map((x) => x.cssText ?? "")
      .join(" ")
      .replace(/\s+/g, " ");
    expect(own).toMatch(/:host\(:is\(\[variant="quiet"\][^)]*\)\) \.btn \{[^}]*border-color: var\(--af-button-quiet-line, transparent\);/);
  });

  it("raises every register list row to the touch target inside a bottom sheet", () => {
    expect(rule(".mode-bottom .body")).toContain("--af-register-row: var(--af-target-min)");
  });

  it("makes the page room for the docked width plus its gap", async () => {
    const seen: number[] = [];
    const { host } = panel("wide");
    host.addEventListener(DOCK_EVENT, (e) => seen.push((e as CustomEvent<number>).detail));
    const sheet = document.createElement("af-sheet") as AfSheet;
    host.shadowRoot?.append(sheet);
    sheet.open = true;
    await settle(sheet);
    expect(seen.at(-1)).toBe(420 + 24);
    sheet.open = false;
    await settle(sheet);
    expect(seen.at(-1)).toBe(0);
  });

  it("shows the meta line on any sheet that sets it, not only sized dialogs", async () => {
    const { sheet } = await openSheet("narrow", (s) => (s.sub = "Für Sofa, hängt im Hochformat"));
    expect(sheet.shadowRoot?.querySelector(".sub")?.textContent).toBe("Für Sofa, hängt im Hochformat");
    expect(rule(".sub")).not.toContain("nowrap");
  });
});

describe("top layer", () => {
  it("finds the outermost panel host and its box; the viewport without one", () => {
    const { host, root } = panel("wide");
    const inner = document.createElement("div");
    const innerRoot = inner.attachShadow({ mode: "open" });
    const leaf = document.createElement("span");
    innerRoot.append(leaf);
    root.append(inner);
    expect(panelHost(leaf)).toBe(host);
    expect(panelBox(leaf)).toEqual(PANEL);
    const loose = document.createElement("span");
    document.body.append(loose);
    made.push(loose);
    expect(panelHost(loose)).toBeNull();
    expect(panelBox(loose)).toEqual({ top: 0, left: 0, width: innerWidth, height: innerHeight });
  });

  it("puts an open sheet into the top layer, and takes it out again on close", async () => {
    const shown: Element[] = [];
    const proto = HTMLElement.prototype as unknown as { showPopover?: () => void; hidePopover?: () => void };
    proto.showPopover = function (this: HTMLElement) {
      shown.push(this);
    };
    try {
      const { sheet, layer } = await openSheet("wide", (s) => (s.variant = "dialog"));
      expect(shown).toContain(layer);
      expect(topLayers.has(layer)).toBe(true);
      sheet.open = false;
      await settle(sheet);
      expect(topLayers.has(layer)).toBe(false);
    } finally {
      delete proto.showPopover;
    }
  });
});

describe("banner and sheets (DIALOGS-2)", () => {
  function banner(bottom: number, open = true): AfBanner {
    const b = document.createElement("af-banner") as AfBanner;
    b.text = "Verbindung zu Home Assistant unterbrochen. Neuer Versuch läuft.";
    b.open = open;
    b.getBoundingClientRect = () => ({ top: bottom - 40, bottom, left: 0, right: 0, width: 0, height: 40, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    document.body.append(b);
    made.push(b);
    return b;
  }

  it("reports the lowest edge of the open banners, nothing for closed ones", async () => {
    const changes: number[] = [];
    const count = () => changes.push(1);
    window.addEventListener(BANNER_EVENT, count);
    try {
      expect(bannerBottom()).toBe(0);
      const a = banner(136);
      const closed = banner(400, false);
      await settle(a, closed);
      expect(bannerBottom()).toBe(136);
      expect(changes.length).toBeGreaterThan(0);
      const b = banner(176);
      await settle(b);
      expect(bannerBottom()).toBe(176);
      b.open = false;
      await settle(b);
      expect(bannerBottom()).toBe(136);
      a.remove();
      expect(bannerBottom()).toBe(0);
    } finally {
      window.removeEventListener(BANNER_EVENT, count);
    }
  });

  for (const size of ["wide", "narrow"] as const) {
    it(`keeps every panel below an open banner (${size}): the banner is never cut by a sheet`, async () => {
      const b = banner(PANEL.top + 96);
      await settle(b);
      const { sheet, layer } = await openSheet(size, (s) => (s.variant = "dialog"));
      expect(layer.style.getPropertyValue("--_top")).toBe("96px");
      // a banner that opens while the sheet is open moves the panel too
      b.open = false;
      await settle(b, sheet);
      expect(layer.style.getPropertyValue("--_top")).toBe("0px");
    });
  }

  for (const size of ["wide", "narrow"] as const) {
    it(`leaves the banner band out of the scrim's dimming, and keeps catching clicks there (${size})`, async () => {
      const b = banner(PANEL.top + 96);
      await settle(b);
      const { sheet, layer } = await openSheet(size, (s) => (s.variant = "dialog"));
      // the band runs from the banner's top (40 px tall) to its bottom, inside the panel's box
      expect(layer.style.getPropertyValue("--_bt")).toBe("56px");
      expect(layer.style.getPropertyValue("--_top")).toBe("96px");
      expect(rule(".scrim::before")).toContain("background: var(--af-scrim)");
      expect(rule(".scrim::before").replace(/\s+/g, "")).toContain(
        "polygon(evenodd,00,100%0,100%100%,0100%,00,0var(--_bt,0px),100%var(--_bt,0px),100%var(--_top,0px),0var(--_top,0px),0var(--_bt,0px))",
      );
      // the scrim itself stays whole and clickable: a click on the banner band closes the sheet, as anywhere outside
      expect(rule(".scrim")).toContain("pointer-events: var(--_hit, auto)");
      expect(rule(".scrim")).not.toContain("background");
      let closed = 0;
      sheet.addEventListener("af-close", () => (closed += 1));
      layer.querySelector<HTMLElement>(".scrim")!.click();
      expect(closed).toBe(1);
      b.open = false;
      await settle(b, sheet);
      expect(layer.style.getPropertyValue("--_bt")).toBe("0px");
    });
  }

  it("dims the banner band like the rest when a full-screen view lies over the banner (library viewer)", async () => {
    const b = banner(PANEL.top + 96);
    await settle(b);
    const viewer = document.createElement("div");
    document.body.append(viewer);
    made.push(viewer);
    const hits: string[] = [];
    const original = document.elementFromPoint;
    document.elementFromPoint = () => {
      // the sheets' own scrims are out of the hit test while it looks for the banner
      hits.push([...topLayers].map((l) => l.style.getPropertyValue("--_hit")).join(","));
      return viewer;
    };
    try {
      const { layer } = await openSheet("narrow", (s) => (s.variant = "dialog"));
      // no band: it starts where it ends, so the whole scrim dims
      expect(layer.style.getPropertyValue("--_bt")).toBe("96px");
      expect(layer.style.getPropertyValue("--_top")).toBe("96px");
      expect(hits.length).toBeGreaterThan(0);
      for (const h of hits) expect(h.split(",").every((v) => v === "" || v === "none")).toBe(true);
      for (const l of topLayers) expect(l.style.getPropertyValue("--_hit")).toBe("");
      // the banner itself is what a person sees: the band opens
      document.elementFromPoint = () => b;
      window.dispatchEvent(new Event(BANNER_EVENT));
      await settle(b);
      expect(layer.style.getPropertyValue("--_bt")).toBe("56px");
    } finally {
      document.elementFromPoint = original;
    }
  });

  it("lets the banner text wrap instead of cutting it", () => {
    const own = ([AfBanner.styles].flat(Infinity) as { cssText?: string }[]).at(-1)?.cssText ?? "";
    const css = own.replace(/\s+/g, " ");
    expect(css).toMatch(/\.text \{[^}]*min-width: 0/);
    expect(css).not.toMatch(/text-overflow|white-space: nowrap/);
  });

  it("lifts toasts above an open sheet", async () => {
    const host = new AfToastHost();
    const store = { state: { toasts: [{ id: 1, text: "Senden fehlgeschlagen", tone: "red" }] } };
    Object.defineProperty(host, "store", { value: { value: store } });
    let raised = 0;
    (host as unknown as { showPopover: () => void }).showPopover = () => (raised += 1);
    (host as unknown as { hidePopover: () => void }).hidePopover = () => {};
    document.body.append(host);
    made.push(host);
    topLayers.add(document.createElement("div"));
    window.dispatchEvent(new Event("af-top-layer"));
    expect(host.getAttribute("popover")).toBe("manual");
    expect(raised).toBe(1);
    // without toasts nothing joins the top layer
    store.state.toasts = [];
    window.dispatchEvent(new Event("af-top-layer"));
    expect(raised).toBe(1);
  });
});

describe("focus back after close (DIALOGS-7)", () => {
  it("goes back to the opener while it is there", () => {
    const b = document.createElement("button");
    document.body.append(b);
    made.push(b);
    expect(returnTarget(b, [])).toBe(b);
    expect(returnTarget(null, [])).toBeNull();
  });

  it("finds the menu trigger when the opener was an item of a closed menu", () => {
    const menu = document.createElement("div");
    const root = menu.attachShadow({ mode: "open" });
    const trigger = document.createElement("button");
    trigger.textContent = "⋯";
    root.append(trigger);
    const pop = document.createElement("div");
    const item = document.createElement("button");
    pop.append(item);
    root.append(pop);
    document.body.append(menu);
    made.push(menu);
    const path: ParentNode[] = [pop, root];
    pop.remove();
    expect(returnTarget(item, path)).toBe(trigger);
  });

  it("finds the tile when the opener was a hover action that went away", () => {
    const grid = document.createElement("div");
    const root = grid.attachShadow({ mode: "open" });
    const cell = document.createElement("div");
    const tile = document.createElement("button");
    const actions = document.createElement("div");
    const send = document.createElement("button");
    actions.append(send);
    cell.append(tile, actions);
    root.append(cell);
    document.body.append(grid);
    made.push(grid);
    // the opener is the button inside a hover action's own shadow root (af-icon-button)
    const iconHost = document.createElement("span");
    const iconRoot = iconHost.attachShadow({ mode: "open" });
    iconRoot.append(send);
    actions.replaceChildren(iconHost);
    const path: ParentNode[] = [iconRoot, iconHost, actions, cell, root];
    actions.remove();
    expect(returnTarget(send, path)).toBe(tile);
  });

  it("never reaches past the opener's own component", () => {
    const outside = document.createElement("button");
    const comp = document.createElement("div");
    const root = comp.attachShadow({ mode: "open" });
    const gone = document.createElement("div");
    const opener = document.createElement("button");
    gone.append(opener);
    root.append(gone);
    document.body.append(outside, comp);
    made.push(outside, comp);
    const path: ParentNode[] = [gone, root, document.body];
    gone.remove();
    expect(returnTarget(opener, path)).toBeNull();
  });
});

describe("menu hands focus back to its trigger", () => {
  for (const pick of [true, false]) {
    it(`focuses the control inside the trigger host after ${pick ? "picking an item" : "closing"}, so a sheet opened from an item can return there`, async () => {
      const menu = new AfMenu();
      menu.items = [{ id: "settings", label: "Rahmeneinstellungen" }];
      const trigger = document.createElement("af-icon-button");
      trigger.setAttribute("slot", "trigger");
      trigger.setAttribute("icon", "more");
      trigger.setAttribute("label", "Mehr");
      menu.append(trigger);
      document.body.append(menu);
      made.push(menu);
      await menu.updateComplete;
      await (trigger as unknown as { updateComplete: Promise<unknown> }).updateComplete;
      (menu as unknown as { open: boolean }).open = true;
      await menu.updateComplete;
      if (pick) (menu as unknown as { select(i: unknown): void }).select(menu.items[0]);
      else menu.close();
      const inner = trigger.shadowRoot?.querySelector("button");
      expect(inner).toBeTruthy();
      expect(deepActiveElement()).toBe(inner);
    });
  }
});

describe("bottom sheet drag dismiss", () => {
  /** Drag the grip down by `dy` px and let go; returns the grip. */
  async function throwDown(sheet: AfSheet, dy: number): Promise<void> {
    const grip = sheet.shadowRoot!.querySelector<HTMLElement>(".grip")!;
    grip.setPointerCapture = () => {};
    const panelEl = sheet.shadowRoot!.querySelector<HTMLElement>(".panel")!;
    Object.defineProperty(panelEl, "offsetHeight", { value: 400, configurable: true });
    const ev = (type: string, y: number) => new PointerEvent(type, { clientY: y, pointerId: 1, bubbles: true });
    grip.dispatchEvent(ev("pointerdown", 100));
    // a slow drag (about 0.3 px/ms): only the distance decides
    await new Promise((ok) => setTimeout(ok, 60));
    grip.dispatchEvent(ev("pointermove", 100 + dy / 2));
    await new Promise((ok) => setTimeout(ok, 60));
    grip.dispatchEvent(ev("pointermove", 100 + dy));
    grip.dispatchEvent(ev("pointerup", 100 + dy));
    await settle(sheet);
  }

  it("a thrown sheet stays out until it is gone: it never comes back to the top to close again", async () => {
    const { sheet } = await openSheet("narrow");
    const panelEl = () => sheet.shadowRoot!.querySelector<HTMLElement>(".panel");
    const seen: string[] = [];
    sheet.addEventListener("af-close", () => {
      // the owner closes it; until the sheet is gone its panel must stay off screen
      seen.push(panelEl()?.style.transform ?? "gone");
      sheet.open = false;
    });
    await throwDown(sheet, 300);
    expect(seen).toEqual(["translateY(100%)"]);
    await settle(sheet);
    expect(sheet.shadowRoot!.querySelector(".panel"), "closed and unrendered").toBeNull();
  });

  it("a sheet whose owner keeps it open comes back", async () => {
    const { sheet } = await openSheet("narrow");
    let closes = 0;
    sheet.addEventListener("af-close", () => (closes += 1));
    await throwDown(sheet, 300);
    expect(closes).toBe(1);
    expect(sheet.open).toBe(true);
    expect(sheet.shadowRoot!.querySelector<HTMLElement>(".panel")!.style.transform).toBe("");
  });

  it("a short drag snaps back and never closes", async () => {
    const { sheet } = await openSheet("narrow");
    let closes = 0;
    sheet.addEventListener("af-close", () => (closes += 1));
    await throwDown(sheet, 40);
    expect(closes).toBe(0);
    expect(sheet.shadowRoot!.querySelector<HTMLElement>(".panel")!.style.transform).toBe("");
  });
});

describe("first focus in a sheet (SHEETS-NO-TOUCH-AUTOFOCUS)", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** Main pointer: a finger (coarse) or a mouse (fine). */
  const pointer = (coarse: boolean): void => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: coarse && q.includes("pointer: coarse"), media: q, addEventListener() {}, removeEventListener() {} }));
  };

  /** A sheet with a text field and a button in its body; `mark` sets autofocus on one of them. */
  async function formSheet(size: PanelSize, mark: "" | "field" | "button" = ""): Promise<{ sheet: AfSheet; input: HTMLInputElement; button: HTMLButtonElement }> {
    const input = document.createElement("input");
    input.type = "text";
    const button = document.createElement("button");
    button.textContent = "Behalten";
    if (mark === "field") input.setAttribute("autofocus", "");
    if (mark === "button") button.setAttribute("autofocus", "");
    const { sheet } = await openSheet(size, (s) => s.append(input, button));
    return { sheet, input, button };
  }
  const title = (sheet: AfSheet) => sheet.shadowRoot!.querySelector("h2");

  const cases: { size: PanelSize; coarse: boolean; mark: "" | "field" | "button"; focus: "title" | "input" | "button" }[] = [
    { size: "medium", coarse: false, mark: "", focus: "input" },
    { size: "wide", coarse: false, mark: "", focus: "input" },
    { size: "medium", coarse: true, mark: "", focus: "title" },
    { size: "wide", coarse: true, mark: "", focus: "title" },
    { size: "narrow", coarse: false, mark: "", focus: "title" },
    { size: "narrow", coarse: true, mark: "", focus: "title" },
    { size: "medium", coarse: false, mark: "field", focus: "input" },
    { size: "medium", coarse: true, mark: "field", focus: "title" },
    { size: "narrow", coarse: true, mark: "field", focus: "title" },
    { size: "medium", coarse: false, mark: "button", focus: "button" },
    { size: "medium", coarse: true, mark: "button", focus: "button" },
    { size: "narrow", coarse: true, mark: "button", focus: "button" },
  ];
  for (const c of cases) {
    it(`${c.size}, ${c.coarse ? "finger" : "mouse"}${c.mark ? `, ${c.mark} marked autofocus` : ""}: starts on the ${c.focus}`, async () => {
      pointer(c.coarse);
      const { sheet, input, button } = await formSheet(c.size, c.mark);
      const want = c.focus === "title" ? title(sheet) : c.focus === "input" ? input : button;
      expect(deepActiveElement()).toBe(want);
    });
  }

  it("keeps starting on the title when the owner asks for it, whatever the pointer", async () => {
    for (const coarse of [false, true]) {
      pointer(coarse);
      const input = document.createElement("input");
      const { sheet } = await openSheet("medium", (s) => ((s.focusTitle = true), s.append(input)));
      expect(deepActiveElement()).toBe(title(sheet));
    }
  });

  it("knows which controls raise the on-screen keyboard", () => {
    const input = (type: string) => Object.assign(document.createElement("input"), { type });
    for (const type of ["text", "search", "email", "number", "password", "tel", "url"]) expect(raisesKeyboard(input(type)), type).toBe(true);
    for (const type of ["checkbox", "radio", "range", "button", "submit", "file", "color"]) expect(raisesKeyboard(input(type)), type).toBe(false);
    expect(raisesKeyboard(document.createElement("textarea"))).toBe(true);
    expect(raisesKeyboard(document.createElement("button"))).toBe(false);
  });
});
