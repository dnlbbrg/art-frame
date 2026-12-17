import { describe, expect, it } from "vitest";
import type { DeliveryEntry } from "../src/api/contract";
import { phaseText } from "../src/data/delivery";
import { setLanguage } from "../src/i18n";

const ctx = { frameName: "Flur", frameOnline: true, stats: null, nowMs: 0, clock: () => "10:00" };
const cancelled = (error: string | null): DeliveryEntry => ({
  id: "d1",
  device_id: "AA0000000001",
  image_id: "img-0001",
  variant_key: "v",
  priority: 10,
  phase: "cancelled",
  created_at: "2026-12-16T10:00:00.000Z",
  updated_at: "2026-12-16T10:00:05.000Z",
  source: "scheduler",
  fit: "cover",
  temporary_seconds: null,
  error,
  timings: {},
  image_title: null,
  image_thumb_url: null,
  image_avg_color: null,
});

describe("why a scheduled job was cancelled", () => {
  it("a cancel because the slideshow is not running says so", () => {
    setLanguage("de");
    expect(phaseText(cancelled("not_active"), ctx)).toBe("Die Diashow läuft gerade nicht. Der geplante Auftrag wurde deshalb nicht gesendet.");
    setLanguage("en");
    expect(phaseText(cancelled("not_active"), ctx)).toBe("The slideshow is not running right now, so the scheduled job was not sent.");
  });

  it("a cancel for sleep still names sleep", () => {
    setLanguage("de");
    expect(phaseText(cancelled("asleep"), ctx)).toBe("Flur ruht. Der geplante Auftrag wurde deshalb nicht gesendet.");
    expect(phaseText(cancelled("cancelled"), ctx)).toBe("Du hast den Auftrag abgebrochen.");
    setLanguage("en");
    expect(phaseText(cancelled("asleep"), ctx)).toBe("Flur is asleep, so the scheduled job was not sent.");
  });
});
