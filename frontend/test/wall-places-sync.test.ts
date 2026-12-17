import { describe, expect, it } from "vitest";
import type { Place, SleepPlan } from "../src/api/contract";
import { createMockTransport } from "../src/data/mock";
import { Store } from "../src/data/store";
import type { Transport } from "../src/data/transport";
import { setLanguage } from "../src/i18n";
import { deleteText } from "../src/views/wall/delete-text";
import "../src/views/wall/strings";

/** A started store on the default fixture and the commands it sent. */
async function started(fail?: string): Promise<{ store: Store; sent: string[] }> {
  const mock = createMockTransport({ delayScale: 0, fixture: "default" });
  const sent: string[] = [];
  const transport: Transport = {
    ...mock,
    call: (async (type: string, payload: unknown) => {
      sent.push(type);
      if (type === fail) throw new Error("Zeitüberschreitung");
      return mock.call(type as never, payload as never);
    }) as Transport["call"],
    subscribe: mock.subscribe,
  };
  const store = new Store();
  await store.start(transport);
  sent.length = 0;
  return { store, sent };
}

const nightFor = (placeId: string): Omit<SleepPlan, "id"> => ({
  name: "Nacht",
  origin_rotation_id: null,
  target_type: "place",
  target_id: placeId,
  windows: [{ days: [0, 1, 2, 3, 4, 5, 6], start: "22:00", end: "07:00" }],
  enabled: true,
});

describe("deleting a wall that schedules and sleep times aim at", () => {
  it("drops them from the panel together with the wall, others stay", async () => {
    const { store } = await started();
    const wall = store.state.rotations.find((r) => r.target_type === "place")!.target_id;
    const other = store.state.places.find((p) => p.id !== wall && !p.default_name)!;
    await store.actions.upsertSleepPlan(nightFor(wall));
    await store.actions.upsertSleepPlan(nightFor(other.id));
    const rotationsBefore = store.state.rotations.length;
    const dropped = store.state.rotations.filter((r) => r.target_id === wall).length;
    expect(dropped).toBeGreaterThan(0);

    await store.actions.deletePlace(wall);

    expect(store.state.rotations.some((r) => r.target_id === wall)).toBe(false);
    expect(store.state.rotations).toHaveLength(rotationsBefore - dropped);
    expect(store.state.sleep.plans.map((p) => p.target_id)).toEqual([other.id]);
    expect(store.place(wall)).toBeUndefined();
  });

  it("says in the dialog how many slideshows and sleep times go with the wall", async () => {
    const { store } = await started();
    setLanguage("de", "24");
    const wall = store.state.rotations.find((r) => r.target_type === "place")!.target_id;
    const text = (id: string) => deleteText(store.state.rotations, store.state.sleep.plans, id);
    expect(text(wall)).toBe("Die Wand verschwindet. Deine Rahmen und Bilder bleiben erhalten. Gelöscht wird auch: 1\u00a0Diashow.");
    await store.actions.upsertSleepPlan(nightFor(wall));
    await store.actions.upsertSleepPlan({ ...nightFor(wall), name: "Mittag" });
    expect(text(wall)).toContain("Gelöscht wird auch: 1\u00a0Diashow und 2\u00a0Ruhezeiten.");
    expect(text("nothing-aims-here")).toBe("Die Wand verschwindet. Deine Rahmen und Bilder bleiben erhalten.");
    setLanguage("en", "24");
    expect(text(wall)).toBe("The wall goes away. Your frames and images stay. Also deleted: 1\u00a0slideshow and 2\u00a0sleep times.");
    setLanguage("de", "24");
  });
});

describe("reordering walls", () => {
  it("sends one request and every wall takes its place", async () => {
    const { store, sent } = await started();
    const before = store.state.places.map((p) => p.id);
    expect(before.length).toBeGreaterThan(2);
    const moved = [before[2]!, ...before.slice(0, 2), ...before.slice(3)];
    await store.actions.reorderPlaces(moved);
    expect(sent).toEqual(["artframe_studio/place/reorder"]);
    expect(store.state.places.map((p) => p.id)).toEqual(moved);
    expect(store.state.places.map((p) => p.order)).toEqual(moved.map((_, i) => i));
  });

  it("keeps the order when the request fails, so no two walls share a position", async () => {
    const { store } = await started("artframe_studio/place/reorder");
    const before = store.state.places.map((p) => [p.id, p.order]);
    await expect(store.actions.reorderPlaces([...store.state.places.map((p) => p.id)].reverse())).rejects.toThrow("Zeitüberschreitung");
    expect(store.state.places.map((p) => [p.id, p.order])).toEqual(before);
  });
});

describe("the first wall", () => {
  const placement = { device_id: "AA0000000001", x: 0.2, y: 0.3, width: 0.1, rotation: 0 };

  it("is created with its frames in one request", async () => {
    const { store, sent } = await started();
    const place = await store.actions.createPlace("Meine Wand", "wand-sideboard", [placement]);
    expect(sent).toEqual(["artframe_studio/place/create"]);
    expect(store.place(place.id)?.placements).toEqual([placement]);
  });

  it("leaves no empty wall behind when the request fails", async () => {
    const { store } = await started("artframe_studio/place/create");
    const before: Place[] = store.state.places;
    await expect(store.actions.createPlace("Meine Wand", "wand-sideboard", [placement])).rejects.toThrow();
    expect(store.state.places).toEqual(before);
  });
});

describe("wall photos pushed by the server", () => {
  it("lists a photo another panel added, replaced or deleted", async () => {
    const { store } = await started();
    const [first, ...rest] = store.state.backgrounds;
    const own = { ...first!, id: "custom-1", shipped: false, url: "/bg/custom-1?v=1" };
    store.applyEvent({ type: "backgrounds", backgrounds: [...store.state.backgrounds, own] });
    expect(store.background("custom-1")?.url).toBe("/bg/custom-1?v=1");
    store.applyEvent({ type: "backgrounds", backgrounds: [first!, ...rest, { ...own, url: "/bg/custom-1?v=2" }] });
    expect(store.background("custom-1")?.url).toBe("/bg/custom-1?v=2");
    store.applyEvent({ type: "backgrounds", backgrounds: [first!, ...rest] });
    expect(store.background("custom-1")).toBeUndefined();
  });
});
