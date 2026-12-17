// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ImageEntry, TidyGroup, TidyStatus, TidySummary } from "../../src/api/contract";
import { setLanguage } from "../../src/i18n";
import { ALL_SCOPE } from "../../src/views/library/logic";
import {
  announceKey,
  announcement,
  failedDetail,
  groupFigures,
  isEdited,
  isTidyScope,
  keeperFirst,
  nearPairs,
  noticeCovered,
  opensWithCheck,
  planIsEmpty,
  progressValue,
  progressWords,
  tidyNotice,
} from "../../src/views/library/tidy-logic";
import "../../src/views/library/strings";
import "../../src/views/library/tidy-strings";

beforeAll(() => setLanguage("de"));
afterEach(() => setLanguage("de"));

const SUMMARY: TidySummary = { pictures: 40, bytes_before: 125_829_120, bytes_after: 26_214_400, smaller: 34, titled: 31, groups: 3, merged: 4, held: 0, failed: 0 };
const status = (over: Partial<TidyStatus> = {}): TidyStatus => ({
  state: "idle",
  phase: null,
  done: 0,
  total: 0,
  started_at: null,
  finished_at: null,
  error: null,
  pending: 12,
  plan: null,
  result: null,
  ...over,
});
const image = (id: string, over: Partial<ImageEntry> = {}): ImageEntry =>
  ({ id, title: id, width: 100, height: 100, source: "upload", adjustments: {}, focal: [0.5, 0.5], created_at: "2026-01-01T00:00:00Z", ...over }) as ImageEntry;

describe("the tidy notice per state", () => {
  it("offers the tidy while pictures are pending and none was tidied", () => {
    expect(tidyNotice(status(), null)).toEqual({
      tone: "neutral",
      text: "Die Bibliothek lässt sich aufräumen.",
      detail: "Fotos brauchen weniger Platz, Titel zeigen Ort und Datum, doppelte Bilder werden zusammengeführt.",
      action: "preview",
    });
  });

  it("counts the pending pictures once a tidy ran before", () => {
    expect(tidyNotice(status({ pending: 1, result: SUMMARY }), null)).toMatchObject({ text: "Ein Bild ist noch nicht aufgeräumt.", detail: "", action: "preview" });
    expect(tidyNotice(status({ pending: 5, result: SUMMARY }), null)?.text).toBe("5 Bilder sind noch nicht aufgeräumt.");
  });

  it("shows nothing for a tidy library, or before the status is known", () => {
    expect(tidyNotice(status({ pending: 0 }), null)).toBeNull();
    expect(tidyNotice(null, null)).toBeNull();
  });

  it.each([
    ["checking", "neutral", "Die Bibliothek wird geprüft.", "3 von 22", "show"],
    ["running", "neutral", "Die Bibliothek wird aufgeräumt.", "3 von 22", "show"],
    ["paused", "warning", "Aufräumen angehalten.", "3 von 22", "resume"],
  ] as const)("%s: %s notice with the count and its action", (state, tone, text, detail, action) => {
    expect(tidyNotice(status({ state, phase: "pixels", done: 3, total: 22 }), null)).toEqual({ tone, text, detail, action });
  });

  it("shows the finished preview only while the sheet is closed", () => {
    const checked = status({ state: "checked", plan: { made_at: "", summary: SUMMARY, titles: [], groups: [] } });
    expect(tidyNotice(checked, null)).toMatchObject({ tone: "neutral", text: "Die Vorschau zum Aufräumen ist fertig.", detail: "", action: "show" });
    expect([noticeCovered(checked, false), noticeCovered(checked, true), noticeCovered(status({ state: "running" }), true)]).toEqual([false, true, false]);
  });

  it("names the stopped run and its reason", () => {
    expect(tidyNotice(status({ state: "failed", error: "disk_full" }), null)).toEqual({
      tone: "danger",
      text: "Das Aufräumen ist stehen geblieben.",
      detail: "Auf dem Server ist nicht genug Platz frei. Schaffe Platz und versuche es erneut.",
      action: "show",
    });
  });

  it("reports a finished tidy until this user dismissed that very run", () => {
    const done = status({ state: "done", finished_at: "2026-12-16T10:00:00Z", pending: 0, result: SUMMARY });
    expect(tidyNotice(done, null)).toEqual({
      tone: "ok",
      text: "Aufgeräumt: 126\u00a0MB sind jetzt 26,2\u00a0MB.",
      detail: "34 Fotos kleiner gespeichert, 31 Titel gesetzt, 4 doppelte Bilder im Papierkorb.",
      action: "dismiss",
    });
    expect(tidyNotice(done, "2026-12-15T10:00:00Z")?.action).toBe("dismiss");
    expect(tidyNotice(done, "2026-12-16T10:00:00Z")).toBeNull();
  });

  it("falls back to the pending row once a finished tidy was seen and new pictures wait", () => {
    const seen = status({ state: "done", finished_at: "x", pending: 2, result: SUMMARY });
    expect(tidyNotice(seen, "x")).toMatchObject({ text: "2 Bilder sind noch nicht aufgeräumt.", action: "preview" });
  });

  it("speaks English with the English copy", () => {
    setLanguage("en");
    expect(tidyNotice(status(), null)?.text).toBe("The library can be tidied.");
  });
});

describe("progress", () => {
  it("names the phase with the counts and fills as a fraction", () => {
    expect(progressWords({ phase: "pixels", done: 32, total: 128 })).toBe("Speichert Fotos kleiner: 32 von 128");
    expect(progressWords({ phase: null, done: 0, total: 0 })).toBe("Prüft Bilder: 0 von 0");
    expect([progressValue({ done: 32, total: 128 }), progressValue({ done: 0, total: 0 }), progressValue({ done: 9, total: 4 })]).toEqual([0.25, 0, 1]);
  });

  it("announces a phase change and each quarter, never every tick", () => {
    const at = (done: number, phase: TidyStatus["phase"] = "pixels") => announceKey({ state: "running", phase, done, total: 128 });
    expect(new Set([at(0), at(1), at(31)]).size).toBe(1);
    expect(at(32)).not.toBe(at(31));
    expect(at(0, "titles")).not.toBe(at(0));
  });

  it("says what a screen reader hears for a state", () => {
    expect(announcement(status({ state: "running", phase: "pixels", done: 32, total: 128 }))).toBe("Speichert Fotos kleiner: 32 von 128");
    expect(announcement(status({ state: "done" }))).toBe("Aufgeräumt.");
    expect(announcement(status())).toBe("");
  });

  it("reads an unknown failure reason as the unexpected error", () => {
    expect(failedDetail("surprise")).toBe(failedDetail("internal"));
    expect(failedDetail(null)).toContain("unerwarteter Fehler");
  });
});

describe("where the tidy is offered", () => {
  it("only on the page of all pictures", () => {
    expect(isTidyScope(ALL_SCOPE)).toBe(true);
    for (const scope of [
      { ...ALL_SCOPE, album: "a" },
      { ...ALL_SCOPE, source: "upload" as const },
      { ...ALL_SCOPE, view: "trash" as const },
      { ...ALL_SCOPE, view: "imports" as const },
    ])
      expect(isTidyScope(scope)).toBe(false);
  });
});

describe("the plan", () => {
  const group = (n: number): TidyGroup => ({ keeper: image("k"), others: Array.from({ length: n }, (_, i) => image(`o${i}`)), distance: 1 });

  it("counts the groups left and the copies in them, not the stored summary", () => {
    expect(groupFigures([group(1), group(2)])).toEqual({ n: 2, merged: 3 });
    expect(groupFigures([])).toEqual({ n: 0, merged: 0 });
  });

  it("is empty only when nothing is smaller, titled or merged", () => {
    const plan = (summary: Partial<TidySummary>, groups: TidyGroup[] = []) => ({ made_at: "", summary: { ...SUMMARY, ...summary }, titles: [], groups });
    expect(planIsEmpty(plan({ smaller: 0, titled: 0 }))).toBe(true);
    expect(planIsEmpty(plan({ smaller: 1, titled: 0 }))).toBe(false);
    expect(planIsEmpty(plan({ smaller: 0, titled: 1 }))).toBe(false);
    expect(planIsEmpty(plan({ smaller: 0, titled: 0 }, [group(1)]))).toBe(false);
  });
});

describe("which version a merge keeps", () => {
  it("prefers a picture that is no frame copy, then an edited one, more pixels, the older, the smaller id", () => {
    const frame = image("a", { source: "frame_import", width: 9000 });
    expect(keeperFirst(frame, image("b"))[0].id).toBe("b");
    expect(keeperFirst(image("a"), image("b", { adjustments: { exposure: 1 } }))[0].id).toBe("b");
    expect(keeperFirst(image("a"), image("b", { width: 200 }))[0].id).toBe("b");
    expect(keeperFirst(image("a"), image("b", { created_at: "2025-01-01T00:00:00Z" }))[0].id).toBe("b");
    expect(keeperFirst(image("b"), image("a"))[0].id).toBe("a");
  });

  it("counts a moved focal point as an edit", () => {
    expect(isEdited(image("a", { focal: [0.2, 0.5] }))).toBe(true);
    expect(isEdited(image("a"))).toBe(false);
  });
});

describe("near duplicates of an upload run", () => {
  const job = (id: string, near: ImageEntry | null | undefined) => ({ image: { ...image(id), near } as never });

  it("pairs each new picture with the library picture it looks like, once", () => {
    const lib = image("lib");
    const pairs = nearPairs([job("n1", lib), job("n2", null), job("n3", undefined), { image: null }, job("n1", lib)]);
    expect(pairs.map((p) => [p.image.id, p.near.id])).toEqual([["n1", "lib"]]);
  });

  it("adds to the pairs already known", () => {
    const first = nearPairs([job("n1", image("lib"))]);
    expect(nearPairs([job("n2", image("lib2"))], first).map((p) => p.image.id)).toEqual(["n1", "n2"]);
    expect(first).toHaveLength(1);
  });
});

describe("when opening the sheet starts a check", () => {
  it("from nothing known, from idle and after a finished run that left pictures held", () => {
    expect(opensWithCheck(null)).toBe(true);
    expect(opensWithCheck(status())).toBe(true);
    expect(opensWithCheck(status({ state: "done", pending: 2, result: SUMMARY }))).toBe(true);
  });

  it("never over a run, a preview, a stop or a finished run with nothing left", () => {
    for (const state of ["checking", "checked", "running", "paused", "failed"] as const) expect(opensWithCheck(status({ state })), state).toBe(false);
    expect(opensWithCheck(status({ state: "done", pending: 0, result: SUMMARY }))).toBe(false);
  });
});
