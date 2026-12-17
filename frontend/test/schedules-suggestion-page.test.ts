// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { LitElement } from "lit";
import { setLanguage } from "../src/i18n";
import { PICK_ALL, suggestionAlbum } from "../src/views/schedules/suggestion-logic";
import type { AfScheduleSuggestion } from "../src/views/schedules/suggestion";
import { label, mount, q, qa, settle } from "./support/schedules-suggestion-mount";
import { times } from "./support/rules";

beforeAll(() => {
  setLanguage("de", "24");
  (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("empty schedules page with the suggestion", () => {
  it("one album: Vorschlag übernehmen stores the quiet time and one schedule per answering frame", async () => {
    const { view, store, sent } = await mount("schedSuggestOne");
    expect(q(view, "af-schedule-suggestion")).not.toBeNull();
    expect(q(view, ".none af-empty")!.getAttribute("headline")).toBe("Noch wechselt kein Rahmen von selbst");
    const buttons = qa(view, ".sug-actions af-button");
    expect(buttons.map(label)).toEqual(["Vorschlag übernehmen", "Selbst einstellen"]);
    const online = store.state.frames.filter((f) => f.status?.online !== false).map((f) => f.info.device_id);
    const offline = store.state.frames.filter((f) => f.status?.online === false);
    expect(offline.length).toBeGreaterThan(0);
    expect(
      qa(view, ".sug-note")
        .map((n) => n.textContent)
        .join(" "),
    ).toContain(offline[0]!.info.name);
    sent.length = 0;
    buttons[0]!.click();
    await settle(view);
    const plans = sent.filter((c) => c.type === "artframe_studio/sleep/plan_upsert");
    expect(plans).toHaveLength(1);
    expect(plans[0]!.payload.plan).toMatchObject({ target_type: "home", target_id: null, windows: [{ days: [0, 1, 2, 3, 4, 5, 6], start: "22:00", end: "07:00" }], enabled: true });
    const rotations = sent.filter((c) => c.type === "artframe_studio/rotation/upsert").map((c) => c.payload.rotation);
    expect(rotations.map((r) => r.target_id)).toEqual(online);
    for (const r of rotations) expect(r).toMatchObject({ target_type: "frame", album_id: "album-natur", interval_minutes: 180, ...times(), enabled: true });
    expect(store.state.rotations).toHaveLength(online.length);
  });

  it("starts the statement and its way out on the page's left edge, where the title stands", async () => {
    for (const fixture of ["schedSuggestOne", "schedNone"] as const) {
      const { view } = await mount(fixture);
      const statements = qa(view, ".none af-empty, af-empty[start]");
      expect(statements.length, fixture).toBeGreaterThan(0);
      for (const s of statements) expect(s.hasAttribute("start"), `${fixture}: ${s.getAttribute("headline")}`).toBe(true);
      document.body.innerHTML = "";
    }
  });

  it("asks once for the saved crop of each previewed picture and hands the recipes to the tiles", async () => {
    const { view, sent } = await mount("schedSuggestMixed");
    const sug = q(view, "af-schedule-suggestion") as unknown as AfScheduleSuggestion;
    const shown = new Set(sug.lanes.flatMap((l) => l.slots.map((s) => s.image.id)));
    const asked = sent.filter((c) => c.type === "artframe_studio/library/get_edit").map((c) => c.payload.image_id as string);
    expect(asked.length).toBe(shown.size);
    expect(new Set(asked)).toEqual(shown);
    expect(new Set(Object.keys(sug.recipes))).toEqual(shown);
  });

  it("several albums: the user picks the album on the page and every answering frame gets it, never the editor", async () => {
    const { view, store, sent, navigated } = await mount("schedNone");
    const buttons = qa(view, ".sug-actions af-button");
    expect(buttons.map(label)).toEqual(["Vorschlag übernehmen", "Selbst einstellen"]);
    const menu = q(view, ".sug-album af-menu") as unknown as { items: { id: string; checked: boolean }[] } & HTMLElement;
    expect(menu).not.toBeNull();
    const second = menu.items[1]!.id;
    menu.dispatchEvent(new CustomEvent("af-select", { detail: { id: second } }));
    await settle(view);
    expect(label(q(view, ".sug-album af-button")!)).toBe(store.album(second)!.name);
    sent.length = 0;
    qa(view, ".sug-actions af-button")[0]!.click();
    await settle(view);
    expect(navigated).toEqual([]);
    expect(sent.filter((c) => c.type === "artframe_studio/sleep/plan_upsert")).toHaveLength(1);
    const rotations = sent.filter((c) => c.type === "artframe_studio/rotation/upsert").map((c) => c.payload.rotation);
    const online = store.state.frames.filter((f) => f.status?.online !== false).map((f) => f.info.device_id);
    expect(rotations.map((r) => r.target_id)).toEqual(online);
    for (const r of rotations) expect(r).toMatchObject({ target_type: "frame", album_id: second, interval_minutes: 180, ...times() });
  });

  it("no album: adopting makes the album of every library image first, then fills the frames from it", async () => {
    const { view, store, sent } = await mount("schedNoAlbums");
    expect(q(view, ".sug-album")!.textContent).toContain("„Alle Bilder“");
    sent.length = 0;
    qa(view, ".sug-actions af-button")[0]!.click();
    await settle(view, 30);
    const created = sent.find((c) => c.type === "artframe_studio/album/create");
    expect(created).toBeDefined();
    const album = store.state.albums.find((a) => a.name === "Alle Bilder")!;
    expect(album.image_ids.length).toBeGreaterThan(0);
    const rotations = sent.filter((c) => c.type === "artframe_studio/rotation/upsert").map((c) => c.payload.rotation);
    expect(rotations.length).toBeGreaterThan(0);
    for (const r of rotations) expect(r.album_id).toBe(album.id);
  });

  it("one small album and a larger library: the preview draws from the whole library and adopting stores that", async () => {
    const { view, store, sent } = await mount("schedNone");
    const small = { ...store.state.albums[0]!, image_ids: [store.state.albums[0]!.image_ids[0]!] };
    (store as unknown as { set(p: object): void }).set({ albums: [small] });
    await settle(view, 30);
    const preview = q(view, "af-schedule-suggestion") as unknown as AfScheduleSuggestion;
    // not the one picture of the small album in every slot
    expect(new Set(preview.lanes.flatMap((l) => l.slots.map((x) => x.image.id))).size).toBeGreaterThan(3);
    const menu = q(view, ".sug-album af-menu") as unknown as { items: { id: string; checked: boolean }[] };
    expect(menu.items.find((i) => i.checked)!.id).toBe(PICK_ALL);
    sent.length = 0;
    qa(view, ".sug-actions af-button")[0]!.click();
    await settle(view, 30);
    const all = store.state.albums.find((a) => a.name === "Alle Bilder")!;
    expect(all.image_ids.length).toBeGreaterThan(1);
    for (const r of sent.filter((c) => c.type === "artframe_studio/rotation/upsert")) expect(r.payload.rotation.album_id).toBe(all.id);
  });

  it("a spent budget: Vorschlag übernehmen waits until midnight and says so", async () => {
    const { view, store, sent } = await mount("schedNone");
    store.budgetExhausted = () => true;
    view.requestUpdate();
    await settle(view);
    const adopt = qa(view, ".sug-actions af-button")[0]! as HTMLElement & { disabled: boolean };
    expect(adopt.disabled).toBe(true);
    expect(
      qa(view, ".sug-note")
        .map((n) => n.textContent)
        .join(" "),
    ).toContain("Ab 0:00 kannst du den Vorschlag übernehmen.");
    sent.length = 0;
    adopt.click();
    await settle(view);
    expect(sent.filter((c) => c.type.includes("upsert"))).toHaveLength(0);
  });

  it("Selbst einstellen opens a blank editor", async () => {
    const { view } = await mount("schedNone", { path: "/schedules/new" });
    const editor = q(view, "af-schedule-editor") as unknown as { draft: { rules: unknown[] } };
    expect(editor.draft.rules).toEqual([]);
  });

  it("no admin rights: the preview and a sentence, no button", async () => {
    const { view, sent } = await mount("schedNoneNonAdmin");
    expect(q(view, "af-schedule-suggestion")).not.toBeNull();
    expect(qa(view, ".sug-actions")).toHaveLength(0);
    expect(
      qa(view, ".sug-note")
        .map((n) => n.textContent)
        .join(" "),
    ).toContain("Ein Admin legt Diashows an.");
    expect(sent.filter((c) => c.type.includes("upsert"))).toHaveLength(0);
  });

  it("an album whose pictures are all trashed is no suggestion source and does not claim an empty library", async () => {
    const { view, store } = await mount("schedNone");
    const first = suggestionAlbum(store.state.albums, "")!;
    const ids = (await store.loadLibrary({ album: first.id }, false, 500)).images.map((i) => i.id);
    expect(ids.length).toBeGreaterThan(0);
    await store.actions.trashImages(ids);
    await settle(view);
    expect(q(view, ".none af-empty")!.getAttribute("headline")).not.toBe("Diashows brauchen Bilder");
    expect(q(view, "af-schedule-suggestion")).not.toBeNull();
  });

  it("an empty library: a short statement with the way to the library and no preview", async () => {
    const { view, navigated } = await mount("nopictures");
    expect(q(view, "af-schedule-suggestion")).toBeNull();
    expect(q(view, ".none af-empty")!.getAttribute("headline")).toBe("Diashows brauchen Bilder");
    expect(q(view, ".none af-empty")!.hasAttribute("start")).toBe(true);
    const go = qa(view, ".none af-button")[0]!;
    expect(label(go)).toBe("Zur Bibliothek");
    go.click();
    expect(navigated).toEqual(["/library"]);
  });

  it("narrow: one strip per frame with the now image beside the name", async () => {
    const { view } = await mount("schedSuggestOne", { size: "narrow" });
    const sug = q(view, "af-schedule-suggestion")!;
    await settle(sug as unknown as LitElement, 2);
    expect(sug.hasAttribute("narrow")).toBe(true);
    expect(qa(sug, ".strip").length).toBeGreaterThan(0);
    expect(qa(sug, ".head-row .now af-image").length).toBe(qa(sug, ".lane").length);
    expect(qa(view, ".sug-actions af-button").every((b) => b.hasAttribute("block"))).toBe(true);
  });

  it("a schedule or a quiet time keeps the plain page: no preview", async () => {
    const { view } = await mount("default");
    expect(q(view, "af-schedule-suggestion")).toBeNull();
  });
});
