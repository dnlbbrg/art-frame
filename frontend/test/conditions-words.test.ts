import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { RotationCondition, RotationStatus } from "../src/api/contract";
import { setLanguage } from "../src/i18n";
import { conditionParts, type ConditionNames } from "../src/views/schedules/conditions-logic";

const NAMES: ConditionNames = {
  persons: { "person.alex": "Alex", "person.kim": "Kim" },
  entities: {
    "input_boolean.gaestemodus": { name: "Gästemodus", on_label: "an", off_label: "aus" },
    "binary_sensor.fenster_kueche": { name: "Fenster Küche", on_label: "offen", off_label: "geschlossen" },
    "light.flur": { name: "Flur", on_label: null, off_label: null },
  },
};

const presence = (state: "home" | "away", persons: string[] = []): RotationCondition => ({ kind: "presence", entity_id: null, persons, state });
const entity = (entityId: string, state: "on" | "off"): RotationCondition => ({ kind: "entity", entity_id: entityId, persons: [], state });

beforeEach(() => setLanguage("de"));
afterEach(() => setLanguage("en"));

describe("the conditions at the end of a slideshow sentence", () => {
  it.each([
    ["someone is home", presence("home"), "jemand zu Hause ist"],
    ["nobody is home", presence("away"), "niemand zu Hause ist"],
    ["one chosen person is home", presence("home", ["person.kim"]), "Kim zu Hause ist"],
    ["one of two persons is home, joined by oder", presence("home", ["person.alex", "person.kim"]), "Alex oder Kim zu Hause ist"],
    ["one chosen person is away", presence("away", ["person.kim"]), "Kim unterwegs ist"],
    ["two persons are away, joined by und", presence("away", ["person.alex", "person.kim"]), "Alex und Kim unterwegs sind"],
    ["a switch that is off", entity("input_boolean.gaestemodus", "off"), "Gästemodus aus ist"],
    ["a switch that is on", entity("input_boolean.gaestemodus", "on"), "Gästemodus an ist"],
    ["a window with its own state words", entity("binary_sensor.fenster_kueche", "on"), "Fenster Küche offen ist"],
    ["a closed window", entity("binary_sensor.fenster_kueche", "off"), "Fenster Küche geschlossen ist"],
    ["an entity without state words falls back to an and aus", entity("light.flur", "on"), "Flur an ist"],
    ["an entity the panel does not know is named by its id", entity("input_boolean.alt", "off"), "input_boolean.alt aus ist"],
    ["a person the panel does not know is named by the id's end", presence("home", ["person.gast"]), "gast zu Hause ist"],
  ])("%s", (_name, condition, words) => expect(conditionParts([condition], NAMES)).toEqual([words]));

  it("lists one part per condition in the order stored", () => {
    expect(conditionParts([presence("home"), entity("input_boolean.gaestemodus", "off")], NAMES)).toEqual(["jemand zu Hause ist", "Gästemodus aus ist"]);
  });

  it("leaves a broken condition out, its own line says it is broken", () => {
    const status: RotationStatus = {
      holds: false,
      conditions: [
        { index: 0, holds: true, broken: false, detail: null },
        { index: 1, holds: false, broken: true, detail: null },
      ],
    };
    expect(conditionParts([presence("home"), entity("input_boolean.alt", "on")], NAMES, status)).toEqual(["jemand zu Hause ist"]);
  });

  it("says is and are in English by the number of persons", () => {
    setLanguage("en");
    expect(conditionParts([presence("away", ["person.kim"])], NAMES)).toEqual(["Kim is away"]);
    expect(conditionParts([presence("away", ["person.alex", "person.kim"])], NAMES)).toEqual(["Alex and Kim are away"]);
    expect(conditionParts([presence("home", ["person.alex", "person.kim"])], NAMES)).toEqual(["Alex or Kim is home"]);
    expect(conditionParts([entity("light.flur", "on")], NAMES)).toEqual(["Flur is on"]);
  });
});
