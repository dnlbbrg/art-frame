/**
 * Fixture of the activity header with long frame names, as a real household names them. Every name here is invented.
 */
import type { MockData } from "../fixtures";

const LONG_NAMES = ["Galerie im Treppenhaus", "Leseecke am Fenster", "Bilderwand Flur oben", "Atelier unterm Dach"];

/** The default household with its frames renamed to long names, so the Rahmen register is as wide as it gets. */
export const activityLongNames = (_nowMs: number, base: () => MockData): MockData => {
  const data = base();
  const frames = data.bootstrap.frames.map((f, i) => ({ ...f, info: { ...f.info, name: LONG_NAMES[i] ?? `${LONG_NAMES[0]} ${i + 1}` } }));
  return { ...data, bootstrap: { ...data.bootstrap, frames } };
};
