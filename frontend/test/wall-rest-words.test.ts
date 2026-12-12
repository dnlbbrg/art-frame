// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from "vitest";
import { setLanguage } from "../src/i18n";
import { holdDate } from "../src/views/schedules/sleep-logic";
import { restWords } from "../src/views/wall/wall-panels";

describe("restWords", () => {
  beforeAll(() => setLanguage("de", "24"));
  const on = new Date(2026, 0, 8);

  it("names an open hold with the schedules page wording", () => {
    expect(restWords({ until: null, hold: "open" })).toBe("Ruhemodus bis zum Aufwecken");
  });

  it("names a hold that ends at a clock time as the wall's rest line, and a hold until a date as the schedules banner does", () => {
    expect(restWords({ until: "18:30", hold: "time" })).toBe("Ruht bis 18:30");
    expect(restWords({ until: null, hold: "date", on })).toBe("Ruhemodus ist an");
  });

  it("names the away hold with its return date", () => {
    expect(restWords({ until: null, hold: "date", on, away: true })).toBe("Abwesend bis Donnerstag, 8. Januar");
  });

  it("reads every hold kind in English", () => {
    setLanguage("en", "24");
    expect(restWords({ until: null, hold: "open" })).toBe("Sleep until woken");
    expect(restWords({ until: "18:30", hold: "time" })).toBe("Rests until 18:30");
    expect(restWords({ until: null, hold: "date", on })).toBe("Sleep is on");
    expect(restWords({ until: null, hold: "date", on, away: true })).toBe("Away until Thursday, January 8");
    setLanguage("de", "24");
  });

  it("keeps the plan wording", () => {
    expect(restWords({ until: "7:00" })).toBe("Ruht bis 7:00");
    expect(restWords({ until: null })).toBe("Ruht den ganzen Tag");
  });

  it("formats the hold date as weekday, day and month", () => {
    expect(holdDate(on)).toBe("Donnerstag, 8. Januar");
  });
});
