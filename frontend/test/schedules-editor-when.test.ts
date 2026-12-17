// @vitest-environment happy-dom
import type { LitElement } from "lit";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Rotation } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { previewRules } from "../src/data/mock-rules-serve";
import { editor, NOW } from "./support/editor-direct";
import { wired } from "./support/rules";
import { q, qa, settle, text } from "./support/schedules-components";
import { answered, rulesEditor, slideshowNamed } from "./support/schedules-editor-rules";

beforeAll(() => setLanguage("de", "24"));
afterEach(() => {
  document.body.innerHTML = "";
});

const draftOf = (el: LitElement): Rotation => (el as unknown as { draft: Rotation }).draft;
const when = (el: LitElement): LitElement => q<LitElement>(el, "af-schedule-when")!;
const choose = async (el: LitElement, key: "always" | "rules"): Promise<void> => {
  q(when(el), `[data-key="${key}"]`)!.dispatchEvent(new CustomEvent("af-activate"));
  await settle(el);
  await settle(when(el));
};

describe("schedule editor, Wann?", () => {
  it("immer is the default", async () => {
    const { el } = await editor();
    expect(draftOf(el).rules).toEqual([]);
    expect(q(when(el), '[data-key="always"]')!.hasAttribute("selected")).toBe(true);
    expect(qa(when(el), "af-rule-card")).toHaveLength(0);
  });

  it("nach zeitplan adds one rule for home assistants today 8 to 20 and expands it", async () => {
    const { el } = await editor();
    await choose(el, "rules");
    const [rule] = draftOf(el).rules;
    expect(draftOf(el).rules).toHaveLength(1);
    expect([rule!.start_date, rule!.start, rule!.end]).toEqual(["2026-12-10", "08:00", "20:00"]);
    expect(qa<HTMLElement & { expanded: boolean }>(when(el), "af-rule-card")[0]!.expanded).toBe(true);
  });

  it("immer with rules keeps them in the draft, says what saving does and sends none", async () => {
    const { el, saved } = await editor();
    await choose(el, "rules");
    await choose(el, "always");
    expect(draftOf(el).rules).toHaveLength(1);
    expect(when(el).shadowRoot!.textContent).toContain("Beim Speichern wird der Zeitplan gelöscht.");
    await choose(el, "rules");
    expect(when(el).shadowRoot!.textContent).not.toContain("Beim Speichern");
    await choose(el, "always");
    qa<HTMLElement>(el, "af-button[variant='primary']")[0]!.click();
    await settle(el);
    expect((saved[0] as Rotation).rules).toEqual([]);
  });

  it("a second rule collapses the first and none is added past ten", async () => {
    const { el } = await editor();
    await choose(el, "rules");
    const add = (): HTMLElement | null => q(when(el), 'af-button[icon="plus"]');
    for (let i = 0; i < 9; i += 1) {
      add()!.click();
      await settle(el);
      await settle(when(el));
    }
    expect(draftOf(el).rules).toHaveLength(10);
    expect(add()).toBeNull();
    expect(qa<HTMLElement & { expanded: boolean }>(when(el), "af-rule-card").filter((c) => c.expanded)).toHaveLength(1);
  });

  it("next lines come from the preview in words and every rule appears", async () => {
    const { el } = await rulesEditor("Kinderzimmer");
    await answered(el);
    const lines = qa(when(el), ".next li").map((li) => li.textContent!.trim());
    // the Wednesday rule is not the first of the weekend rule's times: each of the two shows at least once
    expect(lines).toContain("Heute 14:00 bis 18:00");
    expect(lines.some((l) => l.startsWith("Sonntag, 13. Dezember, 16:00 bis Dienstag, 15. Dezember, 18:00"))).toBe(true);
    expect(q(when(el), ".next-block .sub")!.textContent).toBe("Die nächsten Male");
    expect(lines.every((l) => l.length > 0)).toBe(true);
  });

  it("outside choice is shown and disabled until a rule has an album", async () => {
    const { el } = await rulesEditor("Kinderzimmer");
    await answered(el);
    const row = (): HTMLElement => q(when(el), '[data-key="source"]')!;
    expect(q(when(el), '[data-key="hold"]')!.hasAttribute("selected")).toBe(true);
    expect(row().hasAttribute("disabled")).toBe(true);
    expect(row().textContent).toContain("Bilder aus dem Album „Kinderzimmer“");
    expect(row().textContent).toContain("Geht, sobald ein Zeitplan unter „Album in dieser Zeit“ ein eigenes Album hat.");
    const first = qa(when(el), "af-rule-card")[0]!;
    q(first, ".head")!.dispatchEvent(new CustomEvent("af-expand", { detail: { expanded: true } }));
    await answered(el);
    q(first, "af-menu.album")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: "album-kinderzimmer" } }));
    await answered(el);
    expect(row().hasAttribute("disabled")).toBe(false);
    expect(row().textContent).toContain("In den Zeiten eines Zeitplans mit eigenem Album kommt dessen Album dran.");
    row().dispatchEvent(new CustomEvent("af-activate"));
    await answered(el);
    expect(draftOf(el).outside).toBe("source");
    expect(row().hasAttribute("selected")).toBe(true);
  });

  it("a rule can take any album, not only the slideshow's own: Kim's album in Kim's time", async () => {
    const { el } = await rulesEditor("Kinderzimmer");
    await answered(el);
    const first = qa(when(el), "af-rule-card")[0]!;
    q(first, ".head")!.dispatchEvent(new CustomEvent("af-expand", { detail: { expanded: true } }));
    await answered(el);
    const names = ((q(first, "af-menu.album") as unknown as { items: { label: string }[] }).items ?? []).map((i) => i.label);
    expect(draftOf(el).album_ids).toEqual(["album-kinderzimmer"]);
    expect(names).toEqual(expect.arrayContaining(["Wie die Diashow", "Kinderzimmer", "Kim", "Familie"]));
    q(first, "af-menu.album")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: "album-kim" } }));
    await answered(el);
    expect(draftOf(el).rules[0]!.album_id).toBe("album-kim");
    expect(text(first)).toContain("Album: Kim");
  });

  it("removing the last rule album resets outside and says so", async () => {
    const own = slideshowNamed("Kinderzimmer");
    own.rules[0]!.album_id = "album-kinderzimmer";
    own.outside = "source";
    const { el } = await rulesEditor(null, { rotation: own });
    await answered(el);
    expect(draftOf(el).outside).toBe("source");
    const first = qa(when(el), "af-rule-card")[0]!;
    q(first, ".head")!.dispatchEvent(new CustomEvent("af-expand", { detail: { expanded: true } }));
    await answered(el);
    q(first, "af-menu.album")!.dispatchEvent(new CustomEvent("af-select", { detail: { id: "" } }));
    await answered(el);
    expect(draftOf(el).outside).toBe("hold");
    expect(text(when(el))).toContain("Außerhalb der Zeiten bleibt das Bild jetzt stehen.");
    expect(q(when(el), '[data-key="hold"]')!.hasAttribute("selected")).toBe(true);
  });

  it("the rules preview is asked with the draft's outside, hold while no rule has an album of its own", async () => {
    const asked: (string | undefined)[] = [];
    const deps = {
      previewRules: async (rules: Rotation["rules"], _source: string, month: string, count?: number, outside?: string) => (
        asked.push(outside),
        previewRules(rules, month, count ?? 5, NOW, "Europe/Berlin", outside === "source" ? "source" : "hold")
      ),
    };
    const own = slideshowNamed("Kinderzimmer");
    own.rules[0]!.album_id = "album-kinderzimmer";
    own.outside = "source";
    const { el } = await rulesEditor(null, { rotation: own, deps });
    await answered(el);
    expect(asked.at(-1)).toBe("source");
    // the same draft without an album of its own in any rule runs nowhere outside its times: the backend is asked for hold
    own.rules[0]!.album_id = "";
    document.body.innerHTML = "";
    asked.length = 0;
    const plain = await rulesEditor(null, { rotation: own, deps });
    await answered(plain.el);
    expect(asked.at(-1)).toBe("hold");
  });

  it("a slideshow that keeps running outside its times is not told that all times are over", async () => {
    const own = slideshowNamed("Kinderzimmer");
    own.rules = own.rules.map((r) => ({ ...r, album_id: "album-kinderzimmer", start_date: "2026-01-05", end_date: "2026-02-01" }));
    own.outside = "hold";
    const held = await rulesEditor(null, { rotation: own });
    await answered(held.el);
    expect(text(held.el)).toContain("Alle Zeitpläne sind vorbei.");
    document.body.innerHTML = "";
    const { el } = await rulesEditor(null, { rotation: { ...own, outside: "source" } });
    await answered(el);
    expect(text(el)).not.toContain("Alle Zeitpläne sind vorbei.");
  });

  it("ends now line when the edit ends the running time", async () => {
    const running = wired({
      ...slideshowNamed("Kinderzimmer"),
      rules: [{ ...slideshowNamed("Kinderzimmer").rules[1]!, id: "all", weekdays: [0, 1, 2, 3, 4, 5, 6], start: "00:00", end: "00:00", end_day: 1 }],
    });
    const { el } = await rulesEditor(null, { rotation: running });
    await answered(el);
    expect(text(when(el))).not.toContain("endet die laufende Zeit sofort");
    const [rule] = draftOf(el).rules;
    when(el).dispatchEvent(new CustomEvent("af-rules", { detail: { rules: [{ ...rule!, start: "20:00", end: "22:00", end_day: 0 }], outside: "hold", immediate: true } }));
    await answered(el);
    expect(text(when(el))).toContain("Wenn du speicherst, endet die laufende Zeit sofort.");
  });

  it("zone line only when the zones differ", async () => {
    const browser = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const other = browser === "Pacific/Auckland" ? "America/Lima" : "Pacific/Auckland";
    const different = await rulesEditor("Kinderzimmer", { deps: { timeZone: other } });
    await answered(different.el);
    expect(text(when(different.el))).toContain(`Zeiten gelten in der Zeitzone von Home Assistant (${other}).`);
    document.body.innerHTML = "";
    const same = await rulesEditor("Kinderzimmer", { deps: { timeZone: browser } });
    await answered(same.el);
    expect(text(when(same.el))).not.toContain("Zeitzone von Home Assistant");
  });

  it("live sentence shows for a new slideshow", async () => {
    const { el } = await editor();
    const sentence = (): string => q(el, ".sentence")!.textContent!.trim();
    expect(sentence()).toMatch(/^Wechselt alle 3 Stunden|^Wechselt /);
    expect(q(el, ".sentence")!.getAttribute("aria-live")).toBe("polite");
    await choose(el, "rules");
    expect(sentence()).toContain("von 8:00 bis 20:00");
  });

  it("a slideshow of the frame's own pictures can still get a schedule", async () => {
    const own = { ...slideshowNamed("Kinderzimmer"), source: "frame" as const, rules: [], album_id: "", album_ids: [] };
    const { el } = await rulesEditor(null, { rotation: own });
    expect(when(el)).not.toBeNull();
    expect(q(when(el), '[data-key="rules"]')).not.toBeNull();
    await choose(el, "rules");
    expect(draftOf(el).rules).toHaveLength(1);
    expect(qa(when(el), "af-rule-card")).toHaveLength(1);
    // no pictures of its own outside the times and no album of the rule's own for this source
    expect(q(when(el), '[data-key="source"]')).toBeNull();
    expect(q(qa(when(el), "af-rule-card")[0]!, "af-menu.album")).toBeNull();
    expect(draftOf(el).outside).toBe("hold");
  });
});
