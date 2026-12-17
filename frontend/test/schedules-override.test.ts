import { beforeAll, describe, expect, it } from "vitest";
import type { FrameEntry, Place, Rotation } from "../src/api/contract";
import { buildFixture } from "../src/data/fixtures";
import { setLanguage } from "../src/i18n";
import { factOf } from "../src/views/frames/logic";
import { isRunning, ownFrameIds, targetFrameIds, validationProblem } from "../src/views/schedules/logic";
import { times } from "./support/rules";

const NOW = Date.UTC(2026, 11, 10, 12);
const data = buildFixture("default", NOW);
const places = data.bootstrap.places as Place[];
const sofa = data.bootstrap.frames.find((f) => f.info.device_id === "AA0000000003") as FrameEntry;

const own: Rotation = {
  id: "own",
  target_type: "frame",
  target_id: "AA0000000003",
  album_id: "",
  album_ids: [],
  source: "albums",
  mode: "static",
  replaces_place: true,
  interval_minutes: 60,
  ...times(),
  order: "shuffle",
  enabled: true,
};
const wall = data.bootstrap.rotations.find((r) => r.id === "rot-1") as Rotation;

beforeAll(() => setLanguage("de"));

describe("an own setting overrides the wall", () => {
  it("static never runs, enabled or not", () => {
    expect(isRunning(own)).toBe(false);
    expect(isRunning({ ...own, mode: "rotate" })).toBe(true);
    expect(isRunning({ ...own, mode: "rotate", enabled: false })).toBe(false);
  });
  it("the wall no longer reaches the frame, enabled or paused own setting alike", () => {
    expect(targetFrameIds(wall, places, [])).toContain("AA0000000003");
    for (const enabled of [true, false]) expect(targetFrameIds(wall, places, [{ ...own, enabled } as Rotation])).not.toContain("AA0000000003");
    expect(targetFrameIds(wall, places, [{ ...own, replaces_place: false }])).toContain("AA0000000003");
    expect([...ownFrameIds([own])]).toEqual(["AA0000000003"]);
  });
  it("a static setting needs no album, a running albums source does", () => {
    expect(validationProblem(own, 5)).toBeNull();
    expect(validationProblem({ ...own, mode: "rotate" }, 5)).toBe("album");
    expect(validationProblem({ ...own, mode: "rotate", source: "library" }, 5)).toBeNull();
  });
});

describe("the frame's fact line", () => {
  it("names what the setting does next to the next change", () => {
    const fact = factOf({ ...sofa, status: { ...sofa.status!, battery: 80 } }, NOW, "zufällig aus „Natur“");
    expect(fact).toMatchObject({ kind: "next", schedule: "zufällig aus „Natur“" });
  });
});
