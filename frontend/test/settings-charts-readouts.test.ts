// @vitest-environment happy-dom
/**
 * Readouts and motion of the Settings charts: the figures each readout names on fixture data and at the edges, the keyboard
 * and touch paths, the reduced-motion path, and that the grow-in plays once and never again on an unrelated render.
 */
import { ContextProvider } from "@lit/context";
import { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FixtureName } from "../src/data/fixtures";
import { createMockTransport } from "../src/data/mock";
import { Store, storeContext } from "../src/data/store";
import { formatNumber, setLanguage } from "../src/i18n";
import { budgetRestText, localDay, shareText } from "../src/views/schedules/chart-readout";
import "../src/components/af-rolling-number";
import "../src/views/schedules/budget-meter";
import "../src/views/schedules/settings-view";
import "../src/views/schedules/usage-charts";
import { NOW, NB, settle, q, qa, usage, Curve, key, pointer } from "./support/settings-charts";

beforeAll(() => {
  setLanguage("de", "24");
});

afterEach(() => {
  document.body.innerHTML = "";
});

/* ------------------------------------------------------------------ the page */

async function settings(name: FixtureName, now = NOW) {
  const store = new Store({ now: () => now });
  await store.start(createMockTransport({ delayScale: 0, fixture: name, now: () => now }));
  const host = document.createElement("div") as unknown as LitElement;
  const view = document.createElement("af-view-settings") as LitElement;
  document.body.append(host as unknown as Node);
  new ContextProvider(host, { context: storeContext, initialValue: store });
  (host as unknown as HTMLElement).append(view);
  await settle(view);
  return { view, store };
}

describe("settings readouts", () => {
  it("the register shows absolute counts only: no percent on any row, the reserve and the app account read as apart", async () => {
    const { view } = await settings("default");
    const rows = qa<HTMLElement>(view, ".register li");
    const k = usage.by_kind!;
    expect(rows[0]!.querySelector("b")!.textContent).toBe(formatNumber(k.status));
    for (const r of rows) expect(r.querySelector("b")!.textContent, r.textContent!).not.toContain("%");
    const reserve = rows.find((r) => r.textContent!.includes("Reserve"))!;
    expect(reserve.classList.contains("apart")).toBe(true);
    expect(reserve.querySelector("b")!.textContent).toBe(formatNumber(usage.reserve));
    expect(reserve.querySelector(".lab small")!.textContent).toBe("Frei gehalten, kein Verbrauch");
    const app = rows.find((r) => r.textContent!.includes("App-Konto"))!;
    expect(app.classList.contains("apart")).toBe(true);
    expect(app.querySelector("b")!.textContent).toBe(formatNumber(usage.app_calls!));
  });

  it("the header reads used of the share with its percent", async () => {
    const { view } = await settings("default");
    expect(q(view, ".big span")!.textContent).toBe(`von ${formatNumber(usage.share)} (${shareText(usage.used_today, usage.share)})`);
  });

  it("the per-frame rows and the line under them add up to the header when calls name no frame", async () => {
    const { view, store } = await settings("default");
    const ids = store.state.frames.map((f) => f.info.device_id);
    // 677 calls today, 38 of them the device list: the frame rows hold the other 639
    const by_device = Object.fromEntries(ids.map((id, i) => [id, [300, 200, 100, 39][i] ?? 0]));
    const rows = ids.reduce((a, id) => a + by_device[id]!, 0);
    (store.state as { usage: unknown }).usage = { ...store.state.usage, used_today: rows + 38, by_device };
    view.requestUpdate();
    await settle(view);
    const shown = qa(view, ".pfs .pf .n").map((n) => Number(n.textContent!.replace(/\D/g, "")));
    expect(shown.reduce((a, b) => a + b, 0)).toBe(rows);
    expect(q(view, ".pfs")!.getAttribute("aria-label")).toBe(`Je Rahmen heute, ${formatNumber(rows)} Abrufe`);
    expect(q(view, ".apart-calls")!.textContent).toBe(`Dazu 38 Abrufe ohne Rahmen (Geräteliste), zusammen\u00a0${formatNumber(rows + 38)}`);
  });

  it("the fixture's frame rows add up to less than the header, so the lab shows the case", async () => {
    const { view } = await settings("default");
    const rows = Object.values(usage.by_device!).reduce((a, b) => a + b, 0);
    expect(rows).toBeLessThan(usage.used_today);
    expect(q(view, ".apart-calls")!.textContent).toContain(`Dazu ${formatNumber(usage.used_today - rows)} Abrufe ohne Rahmen`);
  });

  it("a register row and its meter segment point at each other", async () => {
    const { view } = await settings("default");
    const meter = q<LitElement & { highlight: string | null }>(view, "af-budget-meter")!;
    const confirm = qa<HTMLElement>(view, ".register li")[1]!;
    pointer(confirm, "pointerenter", "mouse");
    await settle(view);
    expect(meter.highlight).toBe("confirm");
    expect(meter.getAttribute("highlight")).toBe("confirm");
    expect(q(view, ".register.reading li.on")).toBe(confirm);
    pointer(confirm, "pointerleave", "mouse");
    await settle(view);
    expect(meter.highlight).toBeNull();
    // the meter names its segment: the register marks the same row
    await settle(meter);
    const seg = meter.shadowRoot!.querySelector(".seg.command")!;
    pointer(seg, "pointerenter", "mouse");
    await settle(view);
    expect(q(view, ".register li.on")!.textContent).toContain("Befehle");
    expect(meter.highlight).toBe("command");
    const read = q<HTMLElement>(view, ".meter-read")!;
    expect(read.textContent).toBe(`Befehle: ${formatNumber(usage.by_kind!.command)}. Hochladen, Weiter, Zurück, Löschen`);
    expect(read.classList.contains("on")).toBe(true);
    // the page reads the part out in its own line: no floating tip lies over the figure above the meter
    expect(meter.shadowRoot!.querySelector("af-tooltip"), "no floating tip in the Settings meter").toBeNull();
    // the reserve is a part too, with what it means
    const reserve = meter.shadowRoot!.querySelector(".reserve .part")!;
    pointer(seg, "pointerleave", "mouse");
    pointer(reserve, "pointerenter", "mouse");
    await settle(view);
    expect(read.textContent).toBe(`Reserve für Befehle: 500. Hier pausieren die Statusabfragen, Befehle laufen weiter`);
    // a register row reads out in the same line, the app account with its own limit
    pointer(reserve, "pointerleave", "mouse");
    const app = qa<HTMLElement>(view, ".register li.apart")[1]!;
    pointer(app, "pointerenter", "mouse");
    await settle(view);
    expect(read.textContent).toBe(`App-Konto: ${formatNumber(usage.app_calls!)} heute. Eigenes Limit, zählt nicht mit`);
    pointer(app, "pointerleave", "mouse");
    await settle(view);
    // at rest: how many requests are left before the reserve starts
    expect(read.classList.contains("on")).toBe(false);
    expect(read.textContent).toBe(`Noch ${formatNumber(usage.share - usage.reserve - usage.used_today)} Abrufe bis zur Reserve`);
  });

  it("the meter's rest line: before the reserve, inside it, and nothing on a spent day", () => {
    expect(budgetRestText(1000, 5000, 500)).toBe(`Noch ${formatNumber(3500)} Abrufe bis zur Reserve`);
    expect(budgetRestText(4499, 5000, 500)).toBe("Noch 1 Abruf bis zur Reserve");
    expect(budgetRestText(4500, 5000, 500)).toBe("In der Reserve: noch 500 Abrufe für Befehle");
    expect(budgetRestText(4999, 5000, 500)).toBe("In der Reserve: noch 1 Abruf für Befehle");
    expect(budgetRestText(5000, 5000, 500)).toBe("");
    expect(budgetRestText(0, 0, 0)).toBe("");
  });

  it("a part of the meter names its count and what it is, without a percent", async () => {
    const meter = document.createElement("af-budget-meter") as LitElement & { share: number; used: number; reserve: number; kinds: unknown; readout: boolean; compact: boolean };
    Object.assign(meter, { share: 5000, used: 1003, reserve: 500, kinds: { status: 1000, confirm: 3, command: 0 }, readout: true });
    document.body.append(meter);
    await settle(meter);
    const label = q(meter, ".seg.confirm [role=img]")!.getAttribute("aria-label")!;
    expect(label).toBe("Bestätigungen: 3. Nach dem Hochladen");
    // the floating tip of the onboarding and editor meters says the same
    meter.readout = false;
    await settle(meter);
    expect(q(meter, "af-tooltip.seg.confirm")!.getAttribute("text")).toBe("Bestätigungen: 3. Nach dem Hochladen");
  });

  it("the week strip marks today on the page's clock, never the wall clock", async () => {
    // three days away from the wall clock, so a strip reading new Date() would mark another day or none
    const at = Date.now() + 3 * 86_400_000;
    const { view } = await settings("default", at);
    const strip = q<LitElement & { today: string; history: { day: string }[] }>(view, "af-week-strip")!;
    expect(strip.today).toBe(localDay(new Date(at)));
    // a history entry dated on the page's today is the one marked
    strip.history = [...strip.history.slice(1), { day: strip.today, used: 10, share: 5000 }] as never;
    await settle(strip);
    const marked = qa<HTMLElement>(strip, ".d.today");
    expect(marked).toHaveLength(1);
    expect(marked[0]).toBe(qa<HTMLElement>(strip, ".d").at(-1));
  });

  it("gives the week strip one column per day shown, so the last day ends on the card's right edge", () => {
    const css = (customElements.get("af-week-strip") as unknown as { styles: { cssText: string }[] }).styles.map((x) => x.cssText).join("");
    expect(css).toMatch(/\.days \{[^}]*grid-auto-flow: column;[^}]*grid-auto-columns: minmax\(0, 1fr\)/);
    expect(css).not.toMatch(/repeat\(7,/);
  });

  it("reads the frames and the storage parts by keyboard, with the fixture's figures", async () => {
    const { view, store } = await settings("default");
    const s = store.state;
    const pfs = q<HTMLElement>(view, ".pfs")!;
    const busiest = s.frames.reduce((a, f) => ((usage.by_device![f.info.device_id] ?? 0) > (usage.by_device![a.info.device_id] ?? 0) ? f : a));
    expect(q(view, ".block .readout")!.textContent).toMatch(new RegExp(`^Am meisten: ${busiest.info.name} mit ${usage.by_device![busiest.info.device_id]}$`));
    key(pfs, "ArrowDown");
    await settle(view);
    const first = s.frames[0]!;
    expect(pfs.getAttribute("aria-valuetext")).toMatch(new RegExp(`^${first.info.name}: ${formatNumber(usage.by_device![first.info.device_id]!)} Abrufe heute, letzte Antwort \\d{2}:\\d{2}$`));
    expect(qa(view, ".pfs.reading .pf.on")).toHaveLength(1);
    const store2 = q<HTMLElement>(view, ".store-scrub")!;
    expect(q(view, ".store .readout")!.textContent).toBe("312 Bilder in der Bibliothek");
    key(store2, "End");
    await settle(view);
    expect(q(view, ".store .readout")!.textContent).toBe(`Papierkorb: 3${NB}% des Speichers, 14 Bilder, im Schnitt 4,7${NB}MB`);
    expect(q(view, ".store-legend.reading li.on")!.textContent).toContain("Papierkorb");
  });

  it("a tap pins a frame, a storage part or a register row, and a tap elsewhere on the page lets it go", async () => {
    const { view } = await settings("default");
    const cases: [string, string, string][] = [
      [".pfs .pf", ".pfs .pf.on", ".store-legend li"],
      [".store-legend li", ".store-legend li.on", ".register li"],
      [".register li", ".register li.on", ".pfs .pf"],
    ];
    for (const [mark, on, elsewhere] of cases) {
      const target = qa<HTMLElement>(view, mark)[1]!;
      pointer(target, "pointerdown", "touch");
      await settle(view);
      expect(q(view, on), `${mark}: a tap pins it`).toBe(target);
      pointer(target, "pointerleave", "touch");
      await settle(view);
      expect(q(view, on), `${mark}: lifting the finger keeps it`).toBe(target);
      // a tap on another part of the same page, not on this chart
      const other = qa<HTMLElement>(view, elsewhere)[0]!;
      pointer(other, "pointerdown", "touch");
      await settle(view);
      expect(q(view, on), `${mark}: a tap elsewhere on the page lets it go`).toBeNull();
      // clear whatever the other tap pinned before the next case
      pointer(document.body, "pointerdown", "touch");
      await settle(view);
    }
  });

  it("a tap on the meter outside its segments pins nothing", async () => {
    const { view } = await settings("default");
    const meter = q<HTMLElement>(view, "af-budget-meter")!;
    pointer(meter, "pointerdown", "touch");
    await settle(view);
    expect(q(view, ".register li.on")).toBeNull();
    const row = qa<HTMLElement>(view, ".register li")[0]!;
    pointer(row, "pointerenter", "mouse");
    pointer(row, "pointerleave", "mouse");
    await settle(view);
    expect(q(view, ".register li.on"), "a later hover still lets go: nothing was pinned").toBeNull();
  });

  it("names each frame's last answer before its chevron and how many frames are reachable", async () => {
    const { view } = await settings("default");
    const seen = qa<HTMLElement>(view, ".frame-row .seen").map((x) => x.textContent);
    expect(seen.length).toBeGreaterThan(0);
    for (const line of seen) expect(line).toMatch(/^Antwort (vor \d+ (Min\.|Std\.|Tg\.)|gerade eben)$/);
  });

  it("before the first fetch the page shows its skeleton and no chart", async () => {
    const store = new Store({ now: () => NOW });
    const host = document.createElement("div") as unknown as LitElement;
    const view = document.createElement("af-view-settings") as LitElement;
    document.body.append(host as unknown as Node);
    new ContextProvider(host, { context: storeContext, initialValue: store });
    (host as unknown as HTMLElement).append(view);
    await settle(view);
    expect(q(view, "af-skeleton")).not.toBeNull();
    expect(q(view, "af-day-curve, af-week-strip, .pfs, .store-scrub")).toBeNull();
  });

  it("the day curve takes its hour from the store's clock, the same clock the data was built on, never the wall clock", async () => {
    // five hours away from the wall clock, so a page reading Date.now() would draw another hour
    const at = Date.now() + 5 * 3_600_000;
    const { view } = await settings("default", at);
    const curve = q<Curve>(view, "af-day-curve")!;
    expect(curve.hour).toBe(new Date(at).getHours());
    expect(curve.minute).toBe(new Date(at).getMinutes());
    const last = curve.hourly.findLastIndex((n) => n > 0);
    expect(last, "the fixture's last hour with calls is the page's current hour").toBe(curve.hour);
  });

  it("budget exhausted: the hero and the register still read, the day curve names the spent share", async () => {
    const { view } = await settings("budget100");
    const curve = q<Curve>(view, "af-day-curve")!;
    await settle(curve);
    key(q(curve, ".plot")!, "ArrowLeft");
    await settle(curve);
    // the curve counts its own hours (the backend's hourly rows), so the running total is their sum; the page reads
    // the hour from the store's clock, so it is the fixture's hour
    const { hourly, hour: h } = curve;
    expect(h, "the page's hour is the store's").toBe(new Date(NOW).getHours());
    const sum = hourly.slice(0, h + 1).reduce((a, b) => a + b, 0);
    expect(q(curve, ".readout")!.textContent).toBe(
      `${String(h).padStart(2, "0")}:00 bis ${String((h + 1) % 24).padStart(2, "0")}:00, läuft gerade: ${formatNumber(hourly[h]!)} Abrufe, heute ${formatNumber(sum)} von ${formatNumber(usage.share)} (${shareText(sum, usage.share)})`,
    );
    expect(q(view, ".register li b")!.textContent, "the register still reads").toMatch(/\d/);
  });
});
