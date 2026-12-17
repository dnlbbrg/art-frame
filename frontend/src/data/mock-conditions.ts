/** The mock transport's answers about conditions and the nobody-home setting, split from mock.ts. The mock evaluates no condition. */
import type { CommandMap, ConditionCandidate, ConditionCandidates, NobodyHome, SleepState } from "../api/contract";
import { ApiError } from "./transport";

const person = (entity_id: string, name: string, state: string): ConditionCandidate => ({ entity_id, name, area: null, state, on_label: null, off_label: null, tracked: true });
const toggle = (entity_id: string, name: string, state: "on" | "off", labels: [string | null, string | null] = [null, null]): ConditionCandidate => ({
  entity_id,
  name,
  area: null,
  state,
  on_label: labels[0],
  off_label: labels[1],
  tracked: false,
});

const PERSONS = [person("person.alex", "Alex", "home"), person("person.kim", "Kim", "not_home")];
const SWITCHES = [
  toggle("input_boolean.gaestemodus", "Gästemodus", "off"),
  toggle("binary_sensor.fenster_kueche", "Fenster Küche", "on", ["offen", "geschlossen"]),
  toggle("schedule.wochenende", "Wochenende", "off"),
];

/** What the mock's Home Assistant offers; an `include` list adds the light a rotation already names. */
function candidatesFor(include: string[] = []): ConditionCandidates {
  return {
    persons: structuredClone(PERSONS),
    switches: structuredClone([...SWITCHES, ...(include.includes("light.flur") ? [toggle("light.flur", "Flur", "on")] : [])]),
  };
}

/** What the mock holds for the nobody-home setting before anyone changed it. */
const NO_ONE_AWAY: NobodyHome = { device_ids: [], persons: [], away: false, away_since: null, skipped_30d: {} };

/** The two handlers; `admin` is read at call time, `sleep` and `push` are the mock's sleep state and its live event. */
export function mockConditions(host: { admin: () => boolean; sleep: () => SleepState; push: (next: SleepState) => void }) {
  return {
    "artframe_studio/conditions/candidates": ({ include }: CommandMap["artframe_studio/conditions/candidates"]["req"]) => {
      if (!host.admin()) throw new ApiError("Unauthorized", "unauthorized");
      return candidatesFor(include);
    },
    // like the backend: admin only, each list given replaces the stored one, readers get no person list back
    "artframe_studio/sleep/nobody_home": ({ device_ids, persons }: CommandMap["artframe_studio/sleep/nobody_home"]["req"]) => {
      if (!host.admin()) throw new ApiError("Unauthorized", "unauthorized");
      const sleep = host.sleep();
      const now = sleep.nobody_home ?? NO_ONE_AWAY;
      const next: NobodyHome = { ...now, device_ids: device_ids ? [...new Set(device_ids)] : now.device_ids, persons: persons ? [...new Set(persons)] : now.persons };
      host.push({ ...sleep, nobody_home: next });
      return structuredClone(next);
    },
  };
}
