// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FrameEntry, Home, HomeArea, HomeFloor } from "../src/api/contract";
import { AfFrameTargets, roomLine, targetGroups } from "../src/components/af-frame-targets";
import { buildFixture } from "../src/data/fixtures";
import { houseOf } from "../src/data/house";
import { setLanguage } from "../src/i18n";

const template: FrameEntry = buildFixture("default", Date.UTC(2026, 11, 10, 12)).bootstrap.frames[0] as FrameEntry;
const frame = (id: string, name: string, area: string | null, orientation: "portrait" | "landscape" = "portrait", online = true): FrameEntry => ({
  ...template,
  info: { ...template.info, device_id: id, name, area_id: area, orientation },
  status: template.status ? { ...template.status, online } : null,
});
const floor = (id: string, name = id): HomeFloor => ({ floor_id: id, name, icon: null, level: 0 });
const area = (id: string, floorId: string | null, name = id): HomeArea => ({ area_id: id, name, icon: null, picture: null, floor_id: floorId });
const HOME: Home = { floors: [floor("eg", "Erdgeschoss"), floor("og", "Obergeschoss")], areas: [area("buero", "og", "Büro"), area("wz", "eg", "Wohnzimmer"), area("flur", "eg", "Flur")], labels: [] };
const FRAMES = [
  frame("1", "Büro links", "buero"),
  frame("2", "Sofa", "wz", "landscape"),
  frame("3", "Garderobe", "flur"),
  frame("4", "Ohne Raum", null),
  frame("5", "Fenster", "wz", "landscape", false),
];

beforeEach(() => setLanguage("de"));
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

async function mount(props: Partial<AfFrameTargets> = {}): Promise<AfFrameTargets> {
  const el = document.createElement("af-frame-targets") as AfFrameTargets;
  Object.assign(el, { frames: FRAMES, home: HOME, open: true, ...props });
  document.body.append(el);
  await el.updateComplete;
  return el;
}
const rows = (el: AfFrameTargets) => [...el.shadowRoot!.querySelectorAll<HTMLElement>(".row")];
const text = (row: HTMLElement, cls: string) => row.querySelector(cls)?.textContent?.trim() ?? null;

describe("room line", () => {
  it("leaves the area out when the frame name already says it, case-insensitive", () => {
    expect(roomLine(frame("1", "Büro links", "buero"), HOME, false)).toBe("");
    expect(roomLine(frame("1", "büro rechts", "buero"), HOME, false)).toBe("");
    expect(roomLine(frame("1", "Links", "buero"), HOME, false)).toBe("Büro");
  });

  it("adds the floor only when the frames span more than one floor", () => {
    expect(roomLine(frame("1", "Links", "buero"), HOME, true)).toBe("Büro, Obergeschoss");
    expect(roomLine(frame("1", "Links", "buero"), HOME, false)).toBe("Büro");
  });

  it("is empty without an area and for an area Home Assistant no longer has", () => {
    expect(roomLine(frame("1", "Sofa", null), HOME, true)).toBe("");
    expect(roomLine(frame("1", "Sofa", "gone"), HOME, true)).toBe("");
  });

  it("never translates area or floor names", () => {
    setLanguage("en");
    expect(roomLine(frame("1", "Links", "buero"), HOME, true)).toBe("Büro, Obergeschoss");
  });
});

describe("order and groups", () => {
  it("lists portrait before landscape, each in house order: floor, room, name", () => {
    const groups = targetGroups(houseOf(FRAMES, HOME, "de"));
    expect(groups.map((g) => g.aspect)).toEqual(["portrait", "landscape"]);
    // eg (Wohnzimmer is first in HA's area order only after Büro, so the floor wins): eg rooms, then og, then the room-less frame
    expect(groups[0]!.frames.map((f) => f.info.name)).toEqual(["Garderobe", "Büro links", "Ohne Raum"]);
    expect(groups[1]!.frames.map((f) => f.info.name)).toEqual(["Fenster", "Sofa"]);
  });

  it("renders one labelled group per aspect and says whose crop it is", async () => {
    const el = await mount({ stage: "portrait" });
    const groups = [...el.shadowRoot!.querySelectorAll<HTMLElement>(".group")];
    expect(groups.map((g) => g.getAttribute("aria-label"))).toEqual(["Hochformat 3\u00a0:\u00a04", "Querformat 4\u00a0:\u00a03"]);
    expect(groups.map((g) => g.querySelector(".group-line span:last-child")!.textContent)).toEqual(["dein Zuschnitt", "automatischer Zuschnitt"]);
  });

  it("shows the room line under the name, floors only because two floors are in play", async () => {
    const el = await mount();
    const byName = Object.fromEntries(rows(el).map((r) => [text(r, ".name"), text(r, ".meta")]));
    expect(byName["Garderobe"]).toBe("Flur, Erdgeschoss");
    // the area is left out ("Büro links" says it), the floor stays
    expect(byName["Büro links"]).toBe("Obergeschoss");
    expect(byName["Sofa"]).toBe("Wohnzimmer, Erdgeschoss");
    expect(byName["Ohne Raum"]).toBeNull();
  });

  it("appends the caller's own meta line without editing the component", async () => {
    const el = await mount({ meta: (f) => (f.info.device_id === "3" ? "Ruht bis 7:00" : "") });
    const byName = Object.fromEntries(rows(el).map((r) => [text(r, ".name"), text(r, ".meta")]));
    expect(byName["Garderobe"]).toBe("Flur, Erdgeschoss · Ruht bis 7:00");
    expect(byName["Büro links"]).toBe("Obergeschoss");
  });

  it("lets the meta line wrap to the token's line count instead of one ellipsis line", () => {
    const css = ([AfFrameTargets.styles].flat(Infinity) as { cssText?: string }[]).map((c) => c.cssText ?? "").join("\n");
    const meta = css.match(/\.meta\s*\{[^}]*\}/)![0];
    expect(meta).toMatch(/line-clamp:\s*var\(--af-meta-lines\)/);
    expect(meta).not.toMatch(/white-space:\s*nowrap/);
  });

  it("marks an offline frame dimmed with the word", async () => {
    const el = await mount();
    const off = rows(el).filter((r) => r.classList.contains("off"));
    expect(off.map((r) => text(r, ".name"))).toEqual(["Fenster"]);
    expect(text(off[0]!, ".offline")).toBe("offline");
  });
});

describe("ticking", () => {
  it("ticks with real checkboxes, emits the new ids and never fills a row at rest or when ticked", async () => {
    const el = await mount({ selected: ["1"] });
    const seen: string[][] = [];
    el.addEventListener("af-change", (e) => seen.push((e as CustomEvent<string[]>).detail));
    const boxes = rows(el).map((r) => r.querySelector<HTMLInputElement>("input[type=checkbox]")!);
    expect(boxes.filter((b) => b.checked)).toHaveLength(1);
    const garderobe = rows(el)
      .find((r) => text(r, ".name") === "Garderobe")!
      .querySelector<HTMLInputElement>("input")!;
    garderobe.checked = true;
    garderobe.dispatchEvent(new Event("change", { bubbles: true }));
    expect(seen).toEqual([["1", "3"]]);
    const css = [(AfFrameTargets.styles as unknown[]).flat(Infinity)]
      .flat()
      .map((s) => (s as { cssText?: string }).cssText ?? "")
      .join(" ");
    // only the hover state layer may paint a row (and only under a fine pointer)
    for (const m of css.matchAll(/([^{}]*\.row[^{}]*)\{([^{}]*background[^{}]*)\}/g)) expect(m[1]!.trim(), m[2]).toMatch(/\.row:hover$/);
  });

  it("says why nothing is sent, why a crop is its own and when a frame is offline", async () => {
    expect((await mount({ selected: [] })).shadowRoot!.querySelector(".note")!.textContent).toBe("Kein Rahmen gewählt. Speichern legt das Bild nur in die Bibliothek.");
    const library = (await mount({ selected: [], context: "library" })).shadowRoot!.querySelector(".note")!.textContent;
    expect(library).toBe("Wähle mindestens einen Rahmen.");
    expect((await mount({ selected: ["1", "2"], stage: "portrait" })).shadowRoot!.querySelector(".note")!.textContent).toContain("Sofa hängt quer");
    expect((await mount({ selected: ["3"], stage: "landscape" })).shadowRoot!.querySelector(".note")!.textContent).toContain("Garderobe hängt hoch und bekommt");
    expect((await mount({ selected: ["5"], stage: "landscape" })).shadowRoot!.querySelector(".note")!.textContent).toBe("Fenster ist offline. Das Bild erscheint, sobald sich der Rahmen meldet.");
    expect((await mount({ selected: ["1"], stage: "portrait" })).shadowRoot!.querySelector(".note")).toBeNull();
  });
});

describe("open and close", () => {
  it("is a labelled dialog that holds its focus start on the first checkbox", async () => {
    const el = await mount();
    const pop = el.shadowRoot!.querySelector(".pop")!;
    expect(pop.getAttribute("role")).toBe("dialog");
    expect(pop.getAttribute("aria-label")).toBe("Senden an");
    expect(el.shadowRoot!.activeElement).toBe(el.shadowRoot!.querySelector("input"));
  });

  it("closes on Escape and gives the focus back to the chevron that opened it", async () => {
    const anchor = document.createElement("button");
    anchor.setAttribute("aria-haspopup", "dialog");
    document.body.append(anchor);
    const el = await mount({ anchor });
    let closed = 0;
    el.addEventListener("af-close", () => closed++);
    el.shadowRoot!.querySelector(".pop")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }));
    expect(closed).toBe(1);
    expect(document.activeElement).toBe(anchor);
  });

  it("renders nothing while closed", async () => {
    const el = await mount({ open: false });
    expect(el.shadowRoot!.querySelector(".pop")).toBeNull();
  });
});
