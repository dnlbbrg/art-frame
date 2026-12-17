// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Rotation } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { flatCss } from "./support/css-text";
import { q, qa, settle } from "./support/schedules-components";
import { candidate, draftOf, rulesEditor } from "./support/schedules-editor-rules";

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.innerHTML = "";
});

type Menu = HTMLElement & { items: { id: string; label: string }[] };
const section = (el: LitElement): LitElement => q<LitElement>(el, "af-schedule-conditions")!;
const addMenu = (el: LitElement): Menu | null => q<Menu>(section(el), "af-menu.add-menu");
const pick = async (el: LitElement, kind: "presence" | "entity"): Promise<void> => {
  addMenu(el)!.dispatchEvent(new CustomEvent("af-select", { detail: { id: kind } }));
  await settle(el);
  await settle(section(el));
};
const save = (el: LitElement): HTMLElement => q<HTMLElement>(el, "af-button[variant='primary']")!;
const lights = {
  persons: [candidate("person.a", "Anna", { state: "home" })],
  switches: [candidate("light.flur", "Flur", { on_label: "an", off_label: "aus" }), candidate("input_boolean.gast", "Gästemodus")],
};

describe("schedule editor, Nur wenn", () => {
  it("add menu offers only unused kinds", async () => {
    const { el } = await rulesEditor("Kinderzimmer", { deps: { candidates: async () => lights } });
    expect(addMenu(el)!.items.map((i) => i.id)).toEqual(["presence", "entity"]);
    await pick(el, "presence");
    expect(addMenu(el)!.items.map((i) => i.id)).toEqual(["entity"]);
    await pick(el, "entity");
    expect(addMenu(el)).toBeNull();
    expect(draftOf(el).conditions!.map((c) => c.kind)).toEqual(["presence", "entity"]);
  });

  it("presence without persons blocks save with the reason", async () => {
    const { el } = await rulesEditor("Kinderzimmer", { deps: { candidates: async () => ({ persons: [], switches: [] }) } });
    await pick(el, "presence");
    await settle(el);
    expect(q(section(el), ".helper.err")!.textContent).toContain("Home Assistant kennt noch keine Person.");
    expect(save(el).hasAttribute("disabled")).toBe(true);
    expect(save(el).getAttribute("disabled-reason")).toBe("Für Zu Hause braucht Home Assistant mindestens eine Person.");
  });

  it("broken card blocks save with the reason", async () => {
    const { el } = await rulesEditor("Gästezimmer", {
      deps: { candidates: async () => lights, status: { holds: false, conditions: [{ index: 0, holds: false, broken: true, detail: null }] } },
    });
    expect(q(section(el), ".card .helper.err")!.textContent).toContain("fehlt in Home Assistant. Wähle etwas anderes oder entferne die Bedingung.");
    expect(save(el).getAttribute("disabled-reason")).toBe("Eine Bedingung fehlt in Home Assistant.");
    expect(q(el, ".sentence + .helper")!.textContent).toBe("Eine Bedingung fehlt in Home Assistant.");
  });

  it("a migrated light condition is a normal choice and saves", async () => {
    const { el, saved } = await rulesEditor("Flur", { deps: { candidates: async () => lights } });
    expect(q(section(el), ".card .helper.err")).toBeNull();
    expect(q<HTMLElement>(section(el), "af-entity-picker")!.hasAttribute("broken")).toBe(false);
    expect(save(el).hasAttribute("disabled")).toBe(false);
    save(el).click();
    await settle(el);
    expect((saved[0] as Rotation).conditions).toEqual([{ kind: "entity", entity_id: "light.flur", persons: [], state: "on" }]);
  });

  it("all applies line from one condition", async () => {
    const { el } = await rulesEditor("Kinderzimmer", { deps: { candidates: async () => lights } });
    const line = (): string[] => qa(section(el), ".helper").map((h) => h.textContent!.trim());
    expect(line().some((l) => l.startsWith("Die Diashow läuft nur, wenn alles zutrifft."))).toBe(false);
    await pick(el, "entity");
    expect(line()).toContain("Die Diashow läuft nur, wenn alles zutrifft. Sonst bleibt das Bild stehen und der Rahmen spart Akku.");
  });

  it("condition card uses the card tokens", async () => {
    const css = flatCss(readFileSync("src/views/schedules/editor-form-styles.ts", "utf8"));
    const card = /\.card \{([^}]*)\}/.exec(css)![1]!;
    expect(card).toContain("border: var(--af-border)");
    expect(card).toContain("border-radius: var(--af-radius-md)");
    expect(card).toContain("padding: var(--af-card-pad)");
    expect(card).toContain("gap: var(--af-space-3)");
    const { el } = await rulesEditor("Flur", { deps: { candidates: async () => lights } });
    expect(q(section(el), ".card")!.getAttribute("role")).toBe("group");
  });
});
