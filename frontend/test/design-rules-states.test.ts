// @vitest-environment happy-dom
import { ContextProvider } from "@lit/context";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FINAL_PHASES, type DeliveryEntry } from "../src/api/contract";
import { AfIconButton } from "../src/components/af-icon-button";
import { formatElapsed, type AfTicket } from "../src/components/af-ticket";
import type { AfDock } from "../src/components/af-dock";
import { sizeContext, type PanelSize } from "../src/data/layout";
import { Store, storeContext } from "../src/data/store";
import { setLanguage, t } from "../src/i18n";
import { SECTIONS } from "../src/nav";
import "../src/components/af-dock";

const cssOf = (styles: unknown): string =>
  [styles]
    .flat(Infinity)
    .map((s) => (s as { cssText?: string }).cssText ?? "")
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  setLanguage("de");
});

describe("icon button current page (LOOK-2)", () => {
  const css = cssOf(AfIconButton.styles);

  it("draws the red rule for aria-current=page by a pseudo-element that only fades", () => {
    expect(css).toMatch(/button::before \{[^}]*position: absolute[^}]*background: var\(--af-selected-rule\)[^}]*opacity: 0[^}]*transition: opacity var\(--af-dur-state\) var\(--af-ease-state\)/);
    expect(css).toMatch(/button\[aria-current="page"\]::before \{ opacity: 1; \}/);
    // the square never shifts: no border, width, height or box-shadow change for the current page
    const currentRules = css.match(/[^{}]*aria-current="page"[^{}]*\{[^}]*\}/g) ?? [];
    expect(currentRules.length).toBeGreaterThan(0);
    for (const rule of currentRules) expect(rule, rule).not.toMatch(/border|width|height|box-shadow|padding|margin/);
  });

  const combos: { current: boolean; pressed: boolean; toggle: boolean; disabled: boolean }[] = [];
  for (const current of [false, true])
    for (const pressed of [false, true]) for (const toggle of [false, true]) for (const disabled of [false, true]) combos.push({ current, pressed, toggle, disabled });

  it.each(combos)("renders current=$current pressed=$pressed toggle=$toggle disabled=$disabled", async (c) => {
    const b = document.createElement("af-icon-button") as AfIconButton;
    Object.assign(b, { icon: "settings", label: "Einstellungen", ...c });
    document.body.append(b);
    await b.updateComplete;
    const btn = b.shadowRoot!.querySelector("button")!;
    expect(btn.getAttribute("aria-current")).toBe(c.current ? "page" : null);
    expect(btn.getAttribute("aria-pressed")).toBe(c.toggle || c.pressed ? String(c.pressed) : null);
    expect(btn.getAttribute("aria-disabled")).toBe(String(c.disabled));
    expect(b.hasAttribute("current")).toBe(c.current);
  });

  it("keeps the rule on both sizes and leaves the on-image tone alone", () => {
    expect(css).not.toMatch(/:host\(\[size="sm"\]\) button::before/);
    expect(css).not.toMatch(/:host\(\[tone="on-image"\]\) button::before/);
  });
});

function delivery(phase: DeliveryEntry["phase"], ageS: number, overrides: Partial<DeliveryEntry> = {}): DeliveryEntry {
  const now = Date.now();
  return {
    id: `d-${phase}`,
    device_id: "AA0000000001",
    image_id: "img-0001",
    variant_key: "v",
    priority: 0,
    phase,
    created_at: new Date(now - ageS * 1000).toISOString(),
    updated_at: new Date(now).toISOString(),
    source: "manual",
    fit: "cover",
    temporary_seconds: null,
    error: null,
    timings: {},
    image_title: "Nebel am See",
    image_thumb_url: null,
    image_avg_color: null,
    ...overrides,
  };
}

const PHASES: DeliveryEntry["phase"][] = ["queued", "preparing", "evicting", "uploading", "confirming", "shown", "replaced", "unconfirmed", "failed", "cancelled", "expired"];

describe("elapsed time is marked as a span (LOOK-4)", () => {
  const NN = "\u00a0";
  const NB = "\u00a0";
  const cases: [lang: "de" | "en", ageS: number, running: string, ended: string][] = [
    ["de", 32, `seit 32${NN}s`, `Dauer 32${NN}s`],
    ["de", 65, `seit 1${NN}Min.`, `Dauer 1${NN}Min.`],
    ["de", 3729, `seit 1${NB}Std. 2${NB}Min.`, `Dauer 1${NB}Std. 2${NB}Min.`],
    ["de", 8359, `seit 2${NB}Std. 19${NB}Min.`, `Dauer 2${NB}Std. 19${NB}Min.`],
    ["en", 32, `for 32${NN}s`, `took 32${NN}s`],
    ["en", 65, `for 1${NN}min`, `took 1${NN}min`],
    ["en", 3729, `for 1${NB}h 2${NB}min`, `took 1${NB}h 2${NB}min`],
    ["en", 8359, `for 2${NB}h 19${NB}min`, `took 2${NB}h 19${NB}min`],
  ];
  for (const phase of PHASES) {
    it.each(cases)(`${phase}: %s %i s`, (lang, ageS, running, ended) => {
      setLanguage(lang);
      const d = delivery(phase, ageS);
      expect(formatElapsed(d, Date.now())).toBe(FINAL_PHASES.has(phase) ? ended : running);
    });
  }

  async function mountTicket(d: DeliveryEntry, lang: "de" | "en"): Promise<AfTicket> {
    setLanguage(lang);
    const store = new Store();
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    document.body.append(host);
    const ticket = document.createElement("af-ticket") as AfTicket;
    Object.assign(ticket, { delivery: d, static: true });
    host.append(ticket);
    await ticket.updateComplete;
    return ticket;
  }

  for (const lang of ["de", "en"] as const) {
    it.each(PHASES)(`ticket figure in %s (${lang}) is marked and keeps the usual range hint`, async (phase) => {
      const d = delivery(phase, 32);
      const ticket = await mountTicket(d, lang);
      const root = ticket.shadowRoot!;
      const final = FINAL_PHASES.has(phase);
      expect(root.querySelector(".figure")?.textContent).toBe(lang === "de" ? (final ? `Dauer 32${NN}s` : `seit 32${NN}s`) : final ? `took 32${NN}s` : `for 32${NN}s`);
      const usually = root.querySelector(".time .usually")?.textContent ?? null;
      if (final || phase === "queued") expect(usually).toBeNull();
      else expect(usually).toBe(t("delivery.usually", { min: 10, max: 52 }));
    });

    it(`receipt names the seconds once (${lang})`, async () => {
      const ticket = await mountTicket(delivery("shown", 32), lang);
      ticket.receipt = true;
      await ticket.updateComplete;
      const text = ticket.shadowRoot!.querySelector(".result")?.textContent?.trim();
      expect(text).toBe(lang === "de" ? "Angezeigt auf AA0000000001, 32 s" : "Showing on AA0000000001, 32 s");
    });
  }

  async function mountDock(d: DeliveryEntry, size: PanelSize, lang: "de" | "en"): Promise<AfDock> {
    setLanguage(lang);
    const store = new Store();
    const host = document.createElement("div");
    new ContextProvider(host, { context: storeContext, initialValue: store });
    new ContextProvider(host, { context: sizeContext, initialValue: size });
    document.body.append(host);
    const dock = document.createElement("af-dock") as AfDock;
    host.append(dock);
    store.applyDelivery(d);
    await dock.updateComplete;
    (store as unknown as { set(patch: object): void }).set({ status: "ready" });
    await dock.updateComplete;
    return dock;
  }

  for (const size of ["wide", "narrow"] as const)
    for (const lang of ["de", "en"] as const)
      it.each(["uploading", "confirming", "failed", "unconfirmed"] as const)(`dock ${size} ${lang}: %s`, async (phase) => {
        const dock = await mountDock(delivery(phase, 65), size, lang);
        const time = dock.shadowRoot!.querySelector(".time")?.textContent;
        const final = FINAL_PHASES.has(phase);
        // the compact bar drops the "seit" of a running job so the picture's name keeps the room; an ended job still says "Dauer"
        const running = size === "narrow" ? (lang === "de" ? `1${NN}Min.` : `1${NN}min`) : lang === "de" ? `seit 1${NN}Min.` : `for 1${NN}min`;
        expect(time).toBe(final ? (lang === "de" ? `Dauer 1${NN}Min.` : `took 1${NN}min`) : running);
      });
});
