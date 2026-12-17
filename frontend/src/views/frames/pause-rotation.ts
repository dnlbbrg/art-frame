import type { Place, Rotation } from "../../api/contract";
import { t } from "../../i18n";
import "./shows-strings";
import { rotationFor } from "./logic";

/**
 * The slideshow the pause item of a frame's menu flips: admins only, never a static one (nothing runs to pause).
 * `wall` names the wall when the rotation is the wall's, because pausing it stops every frame of that wall.
 */
export function pausableRotation(deviceId: string, places: readonly Place[], rotations: readonly Rotation[], isAdmin: boolean): { rotation: Rotation; wall: string | null } | null {
  if (!isAdmin) return null;
  const rotation = rotationFor(deviceId, places, rotations);
  if (!rotation || rotation.mode === "static") return null;
  const wall = rotation.target_type === "place" ? (places.find((p) => p.id === rotation.target_id)?.name ?? null) : null;
  return { rotation, wall };
}

/** "Diashow pausieren", or "Wand Büro pausieren" for a wall's slideshow. */
export function pauseLabel(pause: { rotation: Rotation; wall: string | null }): string {
  const verb = pause.rotation.enabled ? "pause" : "resume";
  return pause.wall === null ? t(`frames.menu.${verb}`) : t(`shows.menu.${verb}Wall`, { wall: pause.wall });
}
