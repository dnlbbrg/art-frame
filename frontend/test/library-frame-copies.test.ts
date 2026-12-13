import { afterEach, describe, expect, it } from "vitest";
import type { FrameEntry, ImageEntry } from "../src/api/contract";
import { frameOnly } from "../src/data/frame-copies";
import { buildFixture } from "../src/data/fixtures";
import { createMockTransport } from "../src/data/mock";
import { setLanguage } from "../src/i18n";
import { frameChip, type Scope } from "../src/views/library/logic";
import { trashNote } from "../src/views/library/strings";

afterEach(() => setLanguage("de"));

const NOW = Date.parse("2026-12-13T09:30:00Z");
const frames: FrameEntry[] = buildFixture("default", NOW).bootstrap.frames.map((f) => ({ ...f, current_image_id: null }));
const ALL: Scope = { view: "all", album: null, source: null };
const IMPORTS: Scope = { view: "imports", album: null, source: null };
const dev = (i: number): string => frames[i]!.info.device_id;
const at = (device: string, removed: string | null = null) => ({ device_id: device, album_id: 4, object_key: null, added_at: "2026-12-01T00:00:00Z", removed_at: removed });
const picture = (source: string, origins: ImageEntry["origins"]): ImageEntry => ({ id: "img-x", title: "Lagune", source, origins }) as unknown as ImageEntry;

describe("one library entry per picture", () => {
  it("only a picture a frame alone has belongs to Von Rahmen", () => {
    const original = picture("upload", [at(dev(0))]);
    const copy = picture("frame_import", [at(dev(0))]);
    expect(frameOnly(original)).toBe(false);
    expect(frameOnly(original, dev(0))).toBe(false);
    expect(frameOnly(copy)).toBe(true);
    expect(frameOnly(copy, dev(0))).toBe(true);
    expect(frameOnly(copy, dev(1))).toBe(false);
    // an older copy carries only its source
    expect(frameOnly(picture("frame_import", []))).toBe(true);
  });

  it("an original in a frame's album carries a quiet auf mark", () => {
    const name = frames[0]!.info.name;
    expect(frameChip(picture("upload", [at(dev(0))]), frames, ALL)).toEqual({ text: `auf ${name}`, hint: `Liegt im Album von ${name}` });
    const two = frameChip(picture("upload", [at(dev(0)), at(dev(1))]), frames, ALL)!;
    expect(two.text).toBe(`auf ${name} +1`);
    expect(two.hint).toBe(`Liegt im Album von ${name} und ${frames[1]!.info.name}`);
    setLanguage("en");
    expect(frameChip(picture("upload", [at(dev(0))]), frames, ALL)).toEqual({ text: `on ${name}`, hint: `In the album of ${name}` });
  });

  it("the mark leaves with the album entry, gives way to the frame showing it and stays out of Von Rahmen", () => {
    expect(frameChip(picture("upload", [at(dev(0), "2026-12-10T00:00:00Z")]), frames, ALL)).toBeNull();
    expect(frameChip(picture("upload", []), frames, ALL)).toBeNull();
    const showing = frames.map((f, i) => ({ ...f, current_image_id: i === 1 ? "img-x" : null }));
    expect(frameChip(picture("upload", [at(dev(0))]), showing, ALL)!.text).toBe(frames[1]!.info.name);
    expect(frameChip(picture("frame_import", [at(dev(0))]), frames, IMPORTS)).toBeNull();
  });

  it("the mock lists originals in the library and only frame copies in Von Rahmen", async () => {
    const mock = createMockTransport({ delayScale: 0, fixture: "copiesAfter" });
    const all = await mock.call("artframe_studio/library/list", { view: "all", limit: 500 });
    const imports = await mock.call("artframe_studio/library/list", { view: "imports", limit: 500 });
    const trash = await mock.call("artframe_studio/library/list", { view: "trash", limit: 500 });
    const marked = all.images.filter((i) => i.source !== "frame_import" && i.origins.length > 0);
    expect(marked.length).toBeGreaterThan(0);
    expect(imports.images.length).toBeGreaterThan(0);
    expect(imports.images.every((i) => i.source === "frame_import")).toBe(true);
    expect(imports.images.some((i) => marked.some((m) => m.id === i.id))).toBe(false);
    expect(trash.images.filter((i) => i.id.startsWith("img-copy-")).length).toBe(marked.filter((m) => m.origins.some((o) => o.album_id! >= 900)).length);
  });

  it("before the merge the same picture shows twice, after it once", async () => {
    const before = await createMockTransport({ delayScale: 0, fixture: "copiesBefore" }).call("artframe_studio/library/list", { view: "all", limit: 500 });
    const after = await createMockTransport({ delayScale: 0, fixture: "copiesAfter" }).call("artframe_studio/library/list", { view: "all", limit: 500 });
    const thumbs = (rows: ImageEntry[]): number => new Set(rows.map((i) => i.thumb_url)).size;
    expect(before.images.length).toBeGreaterThan(thumbs(before.images));
    expect(after.images.length).toBe(thumbs(after.images));
  });

  it("the trash says why frame copies lie in it, in German and English", () => {
    const copy = { ...picture("frame_import", [at(dev(0))]), protected: true };
    const upload = picture("upload", []);
    expect(trashNote([upload])).toBe("Bilder im Papierkorb werden nach 30 Tagen endgültig gelöscht.");
    expect(trashNote([upload, copy])).toMatch(/Kopien von Rahmen liegen hier, weil ihr Bild schon in der Bibliothek ist\.$/);
    setLanguage("en");
    expect(trashNote([copy])).toMatch(/Copies from frames lie here because their image is already in the library\.$/);
  });
});
