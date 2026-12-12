import { describe, expect, it } from "vitest";
import type { FrameEntry, Home, HomeArea, HomeFloor } from "../src/api/contract";
import { buildFixture } from "../src/data/fixtures";
import { frameRef, houseOf, longRef, plainName } from "../src/data/house";

const NOW = Date.UTC(2026, 11, 10, 12);
const template: FrameEntry = buildFixture("default", NOW).bootstrap.frames[0] as FrameEntry;

const frame = (id: string, name: string, area: string | null = null): FrameEntry => ({
  ...template,
  info: { ...template.info, device_id: id, name, area_id: area },
});
const floor = (id: string, name = id): HomeFloor => ({ floor_id: id, name, icon: null, level: 0 });
const area = (id: string, floorId: string | null = null, name = id): HomeArea => ({ area_id: id, name, icon: null, picture: null, floor_id: floorId });
const home = (floors: HomeFloor[], areas: HomeArea[]): Home => ({ floors, areas, labels: [] });
const names = (frames: FrameEntry[]): string[] => frames.map(plainName);

describe("houseOf order", () => {
  it("puts numbers in numeric order: 9B before 51", () => {
    const frames = [frame("a", "Frame 51"), frame("b", "Frame 9B"), frame("c", "Frame 7C")];
    expect(names(houseOf(frames, home([], []), "de").flat)).toEqual(["Frame 7C", "Frame 9B", "Frame 51"]);
  });

  it("breaks a tie by code point order, then by device id", () => {
    const frames = [frame("z2", "Links"), frame("a1", "links"), frame("z1", "Links")];
    const flat = houseOf(frames, home([], []), "de").flat;
    // equal under the collator; "L" sorts before "l" by code point, then z1 before z2
    expect(flat.map((f) => f.info.device_id)).toEqual(["z1", "z2", "a1"]);
  });

  it("follows Home Assistant's floor order, not the level", () => {
    const floors = [floor("upper"), floor("ground")]; // the user dragged "upper" first
    floors[0]!.level = 0;
    floors[1]!.level = 5;
    const frames = [frame("1", "A", "kitchen"), frame("2", "B", "bed")];
    const h = home(floors, [area("kitchen", "ground"), area("bed", "upper")]);
    expect(houseOf(frames, h, "de").sections.map((s) => s.floor?.floor_id)).toEqual(["upper", "ground"]);
  });

  it("orders rooms by the global area order, filtered by floor, and hides rooms without a frame", () => {
    const h = home([floor("f")], [area("c", "f"), area("empty", "f"), area("a", "f"), area("b", "f")]);
    const frames = [frame("1", "x", "a"), frame("2", "x2", "c"), frame("3", "x3", "b")];
    const section = houseOf(frames, h, "de").sections[0]!;
    expect(section.rooms.map((r) => r.area.area_id)).toEqual(["c", "a", "b"]);
    expect(section.count).toBe(3);
  });

  it("shows 'Ohne Etage' only for real rooms and 'Ohne Raum' as its own section", () => {
    const h = home([floor("f")], [area("a", "f"), area("loose"), area("ghost", "gone")]);
    const frames = [frame("1", "A", "a"), frame("2", "B", "loose"), frame("3", "C", "ghost"), frame("4", "D", null)];
    const sections = houseOf(frames, h, "de").sections;
    expect(sections.map((s) => s.kind)).toEqual(["floor", "nofloor", "noroom"]);
    expect(sections[1]!.rooms.map((r) => r.area.area_id)).toEqual(["loose", "ghost"]);
    expect(names(sections[2]!.frames)).toEqual(["D"]);
  });

  it("makes no 'Ohne Raum' section when no frame has a room: a flat list", () => {
    const h = home([], [area("unused")]);
    const board = houseOf([frame("2", "B"), frame("1", "A")], h, "de");
    expect(board.sections).toEqual([]);
    expect(board.hasRooms).toBe(false);
    expect(names(board.flat)).toEqual(["A", "B"]);
  });

  it("treats an unknown area id as no room", () => {
    const board = houseOf([frame("1", "A", "deleted"), frame("2", "B", "a")], home([], [area("a")]), "de");
    expect(board.sections.map((s) => s.kind)).toEqual(["nofloor", "noroom"]);
  });

  it("shows floor headings only with a real floor and at least two sections", () => {
    const one = houseOf([frame("1", "A", "a")], home([floor("f")], [area("a", "f")]), "de");
    expect(one.floorHeadings).toBe(false); // one floor holding everything
    const two = houseOf([frame("1", "A", "a"), frame("2", "B", "b")], home([floor("f")], [area("a", "f"), area("b")]), "de");
    expect(two.floorHeadings).toBe(true);
    const noFloors = houseOf([frame("1", "A", "a"), frame("2", "B")], home([], [area("a")]), "de");
    expect(noFloors.floorHeadings).toBe(false); // rooms and a loose section, but no real floor
  });
});

describe("names", () => {
  const h = home([], [area("buero", null, "Büro"), area("kueche", null, "Küche")]);

  it("keeps a unique name as it is", () => {
    const frames = [frame("A0001", "Links", "buero"), frame("A0002", "Rechts", "buero")];
    expect(frameRef(frames[0]!, frames, h, "de")).toBe("Links");
  });

  it("tells equal names apart by room outside a room, by device id inside one", () => {
    const frames = [frame("AA0000000001", "Links", "buero"), frame("AA0000000002", "Links", "kueche")];
    expect(frameRef(frames[0]!, frames, h, "de")).toBe("Links, Büro");
    expect(frameRef(frames[0]!, frames, h, "de", "room")).toBe("Links, 0001");
  });

  it("uses the last four characters of the id for the same room or no room", () => {
    const same = [frame("AA0000000001", "Links", "buero"), frame("AA0000000002", "links", "buero")];
    expect(frameRef(same[0]!, same, h, "de")).toBe("Links, 0001");
    const none = [frame("AA0000000001", "Links"), frame("AA0000000002", "Links")];
    expect(frameRef(none[1]!, none, h, "de")).toBe("Links, 0002");
  });

  it("writes the long reference with a comma, or the name alone", () => {
    expect(longRef(frame("1", "Sofa", "buero"), h)).toBe("Sofa, Büro");
    expect(longRef(frame("1", "Sofa", null), h)).toBe("Sofa");
    expect(longRef(frame("1", "Sofa", "gone"), h)).toBe("Sofa");
  });
});
