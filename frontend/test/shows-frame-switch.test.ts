// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { setLanguage } from "../src/i18n";
import { times, window } from "./support/rules";
import { BUERO, editor, mode, patchRotation, rig, save, SOFA, text, upserts, type Rig } from "./support/shows-rig";

beforeAll(() => setLanguage("de"));
afterEach(() => document.body.replaceChildren());

/** The Büro frame gets an own setting next to the Sofa's, so both have a draft to start from. */
function withBuero(r: Rig): void {
  const own = r.store.state.rotations.find((x) => x.id === "own-1")!;
  r.store.state = {
    ...r.store.state,
    rotations: [
      ...r.store.state.rotations,
      { ...own, id: "own-2", target_id: BUERO, interval_minutes: 720, album_id: "album-abstrakt", album_ids: ["album-abstrakt"], ...times(window([0], "08:00", "10:00")) },
    ],
  };
}

describe("the shows editor while the frame page switches frames", () => {
  it("shows editor follows a frame switch when clean", async () => {
    const r = await rig("sourceOwnAlbums");
    withBuero(r);
    const { el, root } = await editor(r);
    expect(root.querySelector('af-list-item[radio][selected][data-key="180"]')).toBeTruthy();
    el.deviceId = BUERO;
    await el.updateComplete;
    await vi.waitFor(() => expect(root.querySelector('af-list-item[radio][selected][data-key="720"]')).toBeTruthy());
    expect(root.querySelector("af-sheet")!.getAttribute("heading")).toBe(`Diashow auf ${r.store.frameName(BUERO)}`);
    expect(text(root.querySelector('fieldset.when af-list-item[data-key="when"]'))).toBe("Jeden Montag von 8:00 bis 10:00");
    // the draft is the Büro's: it is clean, and saving goes to the Büro's own setting
    save(root).click();
    await vi.waitFor(() => expect(upserts(r)).toHaveLength(1));
    expect(upserts(r)[0]).toMatchObject({ id: "own-2", target_id: BUERO, interval_minutes: 720 });
    expect(r.store.state.toasts.some((x) => x.text.includes("nicht gespeichert"))).toBe(false);
  });

  it("shows editor closes and says so when dirty", async () => {
    const r = await rig("sourceOwnAlbums");
    withBuero(r);
    const { el, root } = await editor(r);
    const closed = vi.fn();
    el.addEventListener("af-close", closed);
    mode(root, "static");
    await el.updateComplete;
    el.deviceId = BUERO;
    await el.updateComplete;
    expect(closed).toHaveBeenCalledTimes(1);
    expect(r.store.state.toasts.at(-1)?.text).toBe(`Änderungen an der Diashow von ${r.store.frameName(SOFA)} nicht gespeichert.`);
    // nothing was sent, and what is left on screen is still the Sofa's draft
    expect(upserts(r)).toHaveLength(0);
    expect(root.querySelector("af-sheet")!.getAttribute("heading")).toBe(`Diashow auf ${r.store.frameName(SOFA)}`);
  });

  it("a draft that is still on screen saves for the frame it began for", async () => {
    const r = await rig("sourceOwnAlbums");
    withBuero(r);
    patchRotation(r, "own-1", { interval_minutes: 360 });
    const { el, root } = await editor(r);
    mode(root, "static");
    await el.updateComplete;
    // a host that ignores af-close keeps the editor open: the dropped draft must not be sent to the other frame
    el.deviceId = BUERO;
    await el.updateComplete;
    mode(root, "shuffle");
    await el.updateComplete;
    await vi.waitFor(() => expect(r.calls.filter((c) => c.type === "artframe_studio/rotation/preview_usage").at(-1)?.payload.rotation).toMatchObject({ target_id: SOFA, mode: "rotate" }));
    save(root).click();
    await vi.waitFor(() => expect(upserts(r)).toHaveLength(1));
    expect(upserts(r)[0]).toMatchObject({ id: "own-1", target_id: SOFA, mode: "rotate" });
  });
});
