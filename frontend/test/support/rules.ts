import type { Rotation } from "../../src/api/contract";
import { wireRotation } from "../../src/data/mock-rules-serve";

export { times, window } from "../../src/data/fixture-times";

/** A Thursday noon (2026-12-10): the instant tests wire rotations at, so a weekday names its first date from 10 to 16 December 2026. */
const WIRED_AT = new Date(2026, 11, 10, 12, 0).getTime();

/** The rotation as the backend sends it at `WIRED_AT`: the spans of its rules from 2026-12-10 on. */
export const wired = <T extends Rotation>(rotation: T, at = WIRED_AT): T => wireRotation(rotation, at) as T;
