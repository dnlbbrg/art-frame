import { beforeAll, describe, expect, it } from "vitest";
import type { DeliveryEntry, FrameEntry } from "../src/api/contract";
import { buildFixture } from "../src/data/fixtures";
import { setLanguage } from "../src/i18n";
import { activityFact, automationExamples, canResend, countByResult, durationText, filterDeliveries, groupByDay, phaseSpans, resultOf, slug, sourceLabel } from "../src/views/frames/logic";

const NOW = Date.parse("2026-12-10T15:00:00");
const fixture = buildFixture("default", NOW);
const frames = fixture.bootstrap.frames;
const deliveries = fixture.bootstrap.deliveries;
const frame = (id: string): FrameEntry => frames.find((f) => f.info.device_id === id)!;

function delivery(over: Partial<DeliveryEntry>): DeliveryEntry {
  return { ...deliveries[0]!, ...over };
}

beforeAll(() => setLanguage("de", "24"));

describe("activity", () => {
  it("sorts deliveries into result registers", () => {
    expect(resultOf(delivery({ phase: "confirming" }))).toBe("active");
    expect(resultOf(delivery({ phase: "expired" }))).toBe("failed");
    expect(resultOf(delivery({ phase: "cancelled", error: "superseded" }))).toBe("cancelled");
    expect(resultOf(delivery({ phase: "shown" }))).toBe("shown");
    const counts = countByResult(deliveries);
    expect(counts.all).toBe(deliveries.length);
    // every entry has exactly one option besides "all": the options add up to "all", so the menu never hides entries
    expect(counts.active + counts.shown + counts.replaced + counts.unconfirmed + counts.failed + counts.cancelled).toBe(deliveries.length);
    expect(counts.active).toBeGreaterThan(0);
    const running = filterDeliveries(deliveries, { result: "active", frame: "all", query: "" });
    expect(running).toHaveLength(counts.active);
  });

  it("filters by result, frame and title", () => {
    const all = { result: "all", frame: "all", query: "" } as const;
    expect(filterDeliveries(deliveries, all)).toHaveLength(deliveries.length);
    const failed = filterDeliveries(deliveries, { ...all, result: "failed" });
    expect(failed.length).toBeGreaterThan(0);
    expect(failed.every((d) => resultOf(d) === "failed")).toBe(true);
    const mine = filterDeliveries(deliveries, { ...all, frame: "AA0000000001" });
    expect(mine.every((d) => d.device_id === "AA0000000001")).toBe(true);
    const title = deliveries.find((d) => d.image_title)!.image_title!;
    expect(filterDeliveries(deliveries, { ...all, query: ` ${title.toUpperCase().slice(0, 5)} ` }).length).toBeGreaterThan(0);
    expect(filterDeliveries(deliveries, { ...all, query: "gibt es nicht" })).toEqual([]);
  });

  it("groups by day with Heute, Gestern and a long date, and takes a live insert at the top", () => {
    const at = (offsetDays: number, id: string): DeliveryEntry => delivery({ id, created_at: new Date(NOW - offsetDays * 86_400_000).toISOString() });
    const list = [at(0, "a"), at(0.01, "b"), at(1, "c"), at(3, "d")];
    const groups = groupByDay(list, NOW);
    expect(groups.map((g) => g.label.split(",")[0])).toEqual(["Heute", "Gestern", "Montag"]);
    expect(groups[0]!.items.map((d) => d.id)).toEqual(["a", "b"]);
    expect(groups[2]!.label).toBe("Montag, 7. Dezember");
    // a delivery that arrives live is newest and lands first in today's group
    const live = at(0, "live");
    live.created_at = new Date(NOW + 1000).toISOString();
    const after = groupByDay([live, ...list], NOW);
    expect(after[0]!.items[0]!.id).toBe("live");
    expect(after).toHaveLength(3);
  });

  it("writes the fact line in plain words", () => {
    const today = (phase: DeliveryEntry["phase"], id: string): DeliveryEntry => delivery({ id, phase, created_at: new Date(NOW - 3600_000).toISOString() });
    expect(activityFact([], NOW)).toEqual({ text: "", problem: false });
    expect(activityFact([today("shown", "a"), today("shown", "b")], NOW).text).toBe("Heute 2 Wechsel, alle bestätigt");
    expect(activityFact([today("shown", "a"), today("failed", "b")], NOW)).toEqual({ text: "Heute 2 Wechsel, 1 mit Problem", problem: true });
    expect(activityFact([today("shown", "a"), today("unconfirmed", "b")], NOW).problem).toBe(false);
    expect(activityFact([delivery({ created_at: new Date(NOW - 3 * 86_400_000).toISOString() })], NOW).text).toBe("Heute noch nichts gesendet");
  });

  it("explains duration, source and phase timings", () => {
    const base = { created_at: "2026-12-10T10:00:00.000Z" };
    expect(durationText(delivery({ ...base, phase: "shown", updated_at: "2026-12-10T10:00:23.000Z" }))).toBe("Dauer 23\u00a0s");
    expect(durationText(delivery({ ...base, phase: "unconfirmed", updated_at: "2026-12-10T10:03:00.000Z" }))).toBe("Dauer 3\u00a0Min.");
    expect(durationText(delivery({ ...base, phase: "uploading", updated_at: "2026-12-10T10:00:23.000Z" }))).toBe("");
    expect(sourceLabel("panel")).toBe("von Hand");
    expect(sourceLabel("schedule")).toBe("Diashow");
    expect(sourceLabel("restore")).toBe("Wiederherstellung");
    expect(sourceLabel("turn")).toBe("Nach dem Drehen neu gesendet");
    expect(sourceLabel("mqtt")).toBe("mqtt");
    // progress and skipped are not spans, zero is dropped, order follows the pipeline
    const spans = phaseSpans(delivery({ timings: { confirm: 18.1, prepare: 1.2, upload: 3.8, progress: 0.4, skipped: 1, evict: 0 } }));
    expect(spans).toEqual([
      { id: "preparing", seconds: 1.2 },
      { id: "uploading", seconds: 3.8 },
      { id: "confirming", seconds: 18.1 },
    ]);
    expect(canResend(delivery({ phase: "failed" }))).toBe(true);
    expect(canResend(delivery({ phase: "shown" }))).toBe(false);
    expect(canResend(delivery({ phase: "uploading" }))).toBe(false);
  });

  it("prefills the automation examples with the real ids", () => {
    const f = frame("AA0000000003");
    const [temporary, random, event] = automationExamples(f, fixture.albums[1], "img-0007");
    expect(temporary!.yaml).toContain("entity_id: image.sofa");
    expect(temporary!.yaml).toContain("image: img-0007");
    expect(random!.yaml).toContain(`album: ${fixture.albums[1]!.id}`);
    expect(event!.yaml).toContain("event_type: artframe_studio_image_shown");
    expect(event!.yaml).toContain("device_id: AA0000000003");
    expect(slug("Büro links")).toBe("buro_links");
    expect(slug("Große Küche")).toBe("grosse_kuche");
  });
});
