import { describe, expect, it } from "vitest";
import type { DeliveryEntry, DeliveryPhase, FrameEntry } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { wallLabelState } from "../src/views/wall/wall-label-state";

setLanguage("de", "24");

const frame = (over: { online?: boolean; temporary?: boolean; stale?: boolean } = {}): FrameEntry =>
  ({
    info: { device_id: "AA0000000001", name: "Rahmen 1" },
    poll_interval_s: 60,
    temporary: over.temporary ? { until: "2026-12-11T20:00:00Z" } : null,
    status: { online: over.online ?? true, observed_at: over.stale ? "2026-12-01T10:00:00Z" : "2026-12-11T14:20:00Z" },
  }) as unknown as FrameEntry;
const delivery = (phase: DeliveryPhase, id = "d1"): DeliveryEntry => ({ id, device_id: "AA0000000001", phase }) as DeliveryEntry;

describe("wallLabelState", () => {
  it("offline beats an active delivery", () => {
    const s = wallLabelState(frame({ online: false }), delivery("uploading"), undefined, []);
    expect(s.kind).toBe("offline");
    expect(s.text).toMatch(/^Offline seit /);
  });

  it("queued is waiting", () => {
    expect(wallLabelState(frame(), delivery("queued"), undefined, [])).toEqual({ kind: "waiting", text: "Wartet" });
  });

  it.each([
    ["preparing", "Vorbereiten"],
    ["uploading", "Hochladen"],
    ["confirming", "Rahmen holt ab"],
  ] as const)("%s is sending with its phase word", (phase, text) => {
    expect(wallLabelState(frame(), delivery(phase), undefined, [])).toEqual({ kind: "sending", text });
  });

  it("a failed last delivery that is not dismissed is failed", () => {
    expect(wallLabelState(frame(), undefined, delivery("failed"), [])).toEqual({ kind: "failed", text: "Senden fehlgeschlagen" });
  });

  it("clears when the user dismissed it or a newer delivery exists", () => {
    expect(wallLabelState(frame(), undefined, delivery("failed", "d1"), ["d1"]).kind).toBe("");
    expect(wallLabelState(frame(), undefined, delivery("shown", "d2"), []).kind).toBe("");
  });

  it("leaves temporary shows, stale data and idle frames without a word", () => {
    expect(wallLabelState(frame({ temporary: true }), undefined, undefined, [])).toEqual({ kind: "", text: "" });
    expect(wallLabelState(frame({ stale: true }), undefined, undefined, [])).toEqual({ kind: "", text: "" });
  });
});
