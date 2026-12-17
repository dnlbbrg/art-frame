import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { DeliveryEntry, FrameEntry } from "../../src/api/contract";
import { dictionaries, setLanguage } from "../../src/i18n";
import { STUDIO_KEYS } from "../../src/editor/strings";
import { studioTargets } from "../../src/editor/targets";
import { shownImageId } from "../../src/views/frames/logic";
import { parseStudioQuery, studioHref } from "../../src/views/library/logic";
import { parseRoute } from "../../src/nav";

const frame = (id: string, mounting: number, mat = 0): FrameEntry => ({ info: { device_id: id, name: `Rahmen ${id}`, mounting, mat_percent: mat } }) as unknown as FrameEntry;

describe("editor targets", () => {
  it("lists both generic orientations and every frame, nothing ticked without a frame context", () => {
    setLanguage("de");
    const { targets, active } = studioTargets([frame("a", 0), frame("b", 90, 6)], []);
    expect(targets.map((x) => x.id)).toEqual(["portrait", "landscape", "a", "b"]);
    expect(targets.find((x) => x.id === "b")).toMatchObject({ orient: "landscape", mat: 6, frame: true, send: false });
    expect(targets[0]).toMatchObject({ name: "Alle Hochformat-Rahmen", frame: false, send: false });
    expect(active).toBe("portrait");
  });
  it("opens on the orientation most frames hang in", () => {
    expect(studioTargets([frame("a", 90), frame("b", 270), frame("c", 0)], []).active).toBe("landscape");
    expect(studioTargets([frame("a", 90), frame("c", 0)], []).active).toBe("portrait");
  });
  it("opens on the picture's own shape without a frame context: a portrait picture is never cut to landscape", () => {
    const mostlyLandscape = [frame("a", 90), frame("b", 270), frame("c", 270), frame("d", 0)];
    expect(studioTargets(mostlyLandscape, [], { width: 1200, height: 1600 }).active).toBe("portrait");
    expect(studioTargets([frame("a", 0), frame("b", 0)], [], { width: 1600, height: 1200 }).active).toBe("landscape");
    // square or unmeasured: the majority of frames decides, a tie is portrait
    expect(studioTargets(mostlyLandscape, [], { width: 1000, height: 1000 }).active).toBe("landscape");
    expect(studioTargets(mostlyLandscape, [], { width: null, height: null }).active).toBe("landscape");
    expect(studioTargets([frame("a", 90), frame("c", 0)], [], {}).active).toBe("portrait");
    // a named frame still wins over the picture's shape
    expect(studioTargets(mostlyLandscape, ["a"], { width: 1200, height: 1600 }).active).toBe("a");
  });
  it("ticks and activates the frames it was opened for", () => {
    const { targets, active } = studioTargets([frame("a", 0), frame("b", 90)], ["b"]);
    expect(active).toBe("b");
    expect(targets.filter((x) => x.send).map((x) => x.id)).toEqual(["b"]);
  });
});

describe("editor route", () => {
  it("round trips targets, tool and return through the query", () => {
    const href = studioHref("/p", "img 1", { for: ["AA1", "landscape"], tool: "light", return: "frame" });
    expect(href).toBe("/p/library/image/img%201/studio?for=AA1%2Clandscape&tool=light&return=frame");
    const route = parseRoute(href.slice(2));
    expect(route.params).toEqual(["image", "img 1", "studio"]);
    expect(parseStudioQuery(route.query)).toEqual({ for: ["AA1", "landscape"], tool: "light", return: "frame" });
  });
  it("falls back to the defaults", () => {
    expect(studioHref("/p", "x")).toBe("/p/library/image/x/studio");
    expect(parseStudioQuery({ tool: "paint", return: "nowhere" })).toEqual({ for: [], tool: null, return: "back" });
    expect(parseRoute("/library").query).toEqual({});
  });
});

describe("frame detail entry", () => {
  it("finds the library image a frame shows now", () => {
    const d = (device_id: string, image_id: string, phase: string): DeliveryEntry => ({ device_id, image_id, phase }) as DeliveryEntry;
    const list = [d("A", "new", "uploading"), d("A", "cur", "shown"), d("B", "other", "shown"), d("A", "old", "replaced")];
    expect(shownImageId(list, "A")).toBe("cur");
    expect(shownImageId(list, "C")).toBeNull();
  });
});

describe("editor copy", () => {
  it("has every key the engine asks for in both languages", () => {
    expect(STUDIO_KEYS.de.sort()).toEqual(STUDIO_KEYS.en.sort());
    const src = readFileSync(new URL("../../src/editor/engine.ts", import.meta.url), "utf8");
    const used = new Set([...src.matchAll(/\bL\(\s*"([\w.]+)"/g)].map((m) => m[1]!));
    // the shortcut overview names its groups, rows and hints by key
    for (const m of src.matchAll(/"(k\.\w+)"/g)) used.add(m[1]!);
    for (const k of [
      "tool.crop",
      "tool.light",
      "tool.finish",
      "view.photo",
      "view.proof",
      "view.split",
      "viewSaid.photo",
      "viewSaid.proof",
      "viewSaid.split",
      "guide.thirds",
      "guide.golden",
      "guide.diag",
      "guide.off",
    ])
      used.add(k);
    for (const k of ["exposure", "contrast", "highlights", "shadows", "saturation", "warmth", "sharpness"]) used.add(`tone.${k}`).add(`toneTip.${k}`);
    for (const k of ["white", "black", "red", "yellow", "blue", "green"]) used.add(`mat.${k}`);
    for (const k of ["groupPortrait", "groupLandscape", "punchNote", "balanceNote", "helperNote", "hangs", "mountNote", "minusN", "plusN", "n", "viewProofTip", "viewTip"]) used.add(k);
    const missing = [...used].filter((k) => !(`studio.${k}` in dictionaries.de) || !(`studio.${k}` in dictionaries.en));
    expect(missing).toEqual([]);
  });
  it("writes German with umlauts and without dashes as punctuation", () => {
    const de = STUDIO_KEYS.de.map((k) => dictionaries.de[`studio.${k}`]!);
    for (const text of de) {
      expect(text).not.toMatch(/[–—]/);
      expect(text).not.toMatch(/(groess|aender|zurueck|schliess|ueber|fuer|waehl|loesch|hoehe)/i);
    }
  });
});
