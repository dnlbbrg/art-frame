/** What the delete dialog of a wall says: the schedules and sleep times that go with it. */
import type { Rotation, SleepPlan } from "../../api/contract";
import { t } from "../../i18n";

/** The slideshows and sleep times aimed at the wall: the server deletes them together with it. */
function placeTargets(rotations: readonly Rotation[], plans: readonly SleepPlan[], placeId: string): { shows: number; sleeps: number } {
  const aims = (x: { target_type: string; target_id: string | null }): boolean => x.target_type === "place" && x.target_id === placeId;
  return { shows: rotations.filter(aims).length, sleeps: plans.filter(aims).length };
}

export function deleteText(rotations: readonly Rotation[], plans: readonly SleepPlan[], placeId: string): string {
  const { shows, sleeps } = placeTargets(rotations, plans, placeId);
  if (!shows && !sleeps) return t("wall.deleteText");
  const a = shows ? t("wall.deleteShows", { n: shows }) : t("wall.deleteSleeps", { n: sleeps });
  const what = shows && sleeps ? t("wall.deleteBoth", { a, b: t("wall.deleteSleeps", { n: sleeps }) }) : a;
  return t("wall.deleteTextWith", { what });
}
