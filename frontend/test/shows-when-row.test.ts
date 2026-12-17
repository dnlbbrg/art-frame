// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { setLanguage } from "../src/i18n";
import { times, window } from "./support/rules";
import { editor, patchRotation, rig, save, section, SOFA, text, upserts } from "./support/shows-rig";

const WEDNESDAY = window([2], "14:00", "18:00");
const WEEKDAYS = window([0, 1, 2, 3, 4], "07:00", "09:00");

beforeAll(() => setLanguage("de"));
afterEach(() => document.body.replaceChildren());

describe("the Wann row of the frame page", () => {
  it("frame page shows the rule phrase or Immer", async () => {
    const r = await rig("sourceOwnAlbums");
    const { root } = await editor(r);
    expect(text(root.querySelector("fieldset.when legend"))).toContain("Wann");
    expect(text(root.querySelector('fieldset.when af-list-item[data-key="when"]'))).toBe("Immer");
  });

  it("the row and the sentence tell the rules of the slideshow", async () => {
    const r = await rig("sourceOwnAlbums");
    patchRotation(r, "own-1", times(WEDNESDAY, WEEKDAYS));
    const again = await editor(r);
    expect(text(again.root.querySelector('fieldset.when af-list-item[data-key="when"]'))).toBe("Jeden Mittwoch von 14:00 bis 18:00 und werktags von 7:00 bis 9:00");
    // the sentence on the page and in the editor tells the same times
    expect(text(again.root.querySelector(".live"))).toContain("zum nächsten Bild aus den Alben „Natur“ und „Abstrakt“, jeden Mittwoch von 14:00 bis 18:00 und werktags von 7:00 bis 9:00.");
    const page = await section(r);
    expect(text(page.root.querySelector(".sentence"))).toContain(", jeden Mittwoch von 14:00 bis 18:00 und werktags von 7:00 bis 9:00.");
  });

  it("the link opens the schedules editor of this rotation", async () => {
    const r = await rig("sourceOwnAlbums");
    const { el, root } = await editor(r);
    const navigated = vi.fn();
    el.addEventListener("af-navigate", (e) => navigated((e as CustomEvent<string>).detail));
    const link = root.querySelector<HTMLElement>("fieldset.when af-button.when-edit")!;
    expect(link.getAttribute("variant")).toBe("link");
    expect(text(link)).toBe("Im Diashow-Editor ändern");
    expect(root.querySelector('af-help[topic="help.schedules.when"]')).toBeTruthy();
    link.click();
    expect(navigated).toHaveBeenCalledExactlyOnceWith("/artframe/schedules/own-1");
  });

  it("a changed draft asks before the link leaves, and Weiter bearbeiten stays", async () => {
    const r = await rig("sourceOwnAlbums");
    const { el, root } = await editor(r);
    const navigated = vi.fn();
    const closed = vi.fn();
    el.addEventListener("af-navigate", (e) => navigated((e as CustomEvent<string>).detail));
    el.addEventListener("af-close", closed);
    root.querySelector('af-list-item[radio][data-key="60"]')!.dispatchEvent(new CustomEvent("af-activate", { bubbles: true, composed: true }));
    await el.updateComplete;
    root.querySelector<HTMLElement>("af-button.when-edit")!.click();
    await el.updateComplete;
    expect(root.querySelector("af-confirm")!.hasAttribute("open")).toBe(true);
    expect(navigated).not.toHaveBeenCalled();
    root.querySelector("af-confirm")!.dispatchEvent(new CustomEvent("af-cancel", { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(navigated).not.toHaveBeenCalled();
    root.querySelector<HTMLElement>("af-button.when-edit")!.click();
    await el.updateComplete;
    root.querySelector("af-confirm")!.dispatchEvent(new CustomEvent("af-confirm", { bubbles: true, composed: true }));
    expect(closed).toHaveBeenCalledTimes(1);
    expect(navigated).toHaveBeenCalledExactlyOnceWith("/artframe/schedules/own-1");
  });

  it("a setting that does not exist yet has no link to follow", async () => {
    const { root } = await editor(await rig("sourceWall"));
    expect(root.querySelector("af-button.when-edit")).toBeNull();
    expect(text(root.querySelector('fieldset.when af-list-item[data-key="when"]'))).toBe("Immer");
  });

  it("the frame editor has no time controls", async () => {
    const { root } = await editor(await rig("sourceOwnAlbums"));
    const labels = [...root.querySelectorAll("af-segmented")].map((s) => s.getAttribute("label"));
    expect(labels).toEqual(["Diashow"]);
    expect(text(root)).not.toMatch(/Zwischen|Ganztägig|Montag|Zeitfenster/);
    expect(root.querySelectorAll('input[type="time"], af-weekdays, [data-key^="window"]')).toHaveLength(0);
  });

  it("frame editor keeps rules outside and conditions in its payload", async () => {
    const r = await rig("sourceOwnAlbums");
    const conditions = [{ kind: "entity" as const, entity_id: "input_boolean.guests", persons: [], state: "on" as const }];
    patchRotation(r, "own-1", { ...times(WEDNESDAY), conditions });
    const { root } = await editor(r);
    save(root).click();
    await vi.waitFor(() => expect(upserts(r)).toHaveLength(1));
    const sent = upserts(r)[0]!;
    expect(sent).toMatchObject({ id: "own-1", rules: [{ ...WEDNESDAY, id: "w1" }], outside: "hold", conditions });
  });

  it("a new setting sends no rules and no conditions", async () => {
    const r = await rig("sourceWall");
    const { root } = await editor(r);
    save(root).click();
    await vi.waitFor(() => expect(upserts(r)).toHaveLength(1));
    expect(upserts(r)[0]).toMatchObject({ target_id: SOFA, rules: [], outside: "hold" });
    expect(upserts(r)[0]!.conditions ?? []).toEqual([]);
  });
});
