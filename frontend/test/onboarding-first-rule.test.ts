import { describe, expect, it } from "vitest";
import { dailyRotation } from "../src/views/onboarding/logic";
import { haToday } from "../src/data/store-rules";

describe("the first run's quick slideshow", () => {
  it("first run builds a daily rule from today", () => {
    // 23:30 UTC on 2026-12-16 is already the 17th in Home Assistant's Berlin: the rule starts on the date Home Assistant has
    const today = haToday("Europe/Berlin", Date.UTC(2026, 11, 16, 23, 30));
    const r = dailyRotation("album-natur", { type: "place", id: "p1" }, 7, today);
    expect(r.rules).toEqual([
      {
        id: "first",
        repeat: "daily",
        every: 1,
        weekdays: [],
        month_day: null,
        month_week: null,
        month_weekday: null,
        start_date: "2026-12-17",
        end_date: null,
        start: "07:00",
        end: "07:30",
        end_day: 0,
        skip: [],
        add: [],
        album_id: "",
      },
    ]);
    expect([r.outside, r.conditions, r.interval_minutes, r.album_ids, r.target_id]).toEqual(["hold", [], 60, ["album-natur"], "p1"]);
    // the hour is padded: 6 o'clock reads 06:00 to 06:30
    expect(dailyRotation("a", { type: "frame", id: "f" }, 6, today).rules?.[0]).toMatchObject({ start: "06:00", end: "06:30" });
  });
});
