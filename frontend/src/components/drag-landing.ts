/**
 * Landing flights of the shared drag engine (af-drag-ghost) that are still on screen. A panel that would slide
 * over the frame a picture lands in (the delivery dock) waits for them, so the landing is always seen. Its own
 * module: the dock lives in the shell chunk and must not pull the engine in.
 */
const flights = new Set<Promise<unknown>>();

/** Count a landing flight until it settles. */
export function trackLanding(flight: Promise<unknown>): void {
  flights.add(flight);
  void flight.then(
    () => flights.delete(flight),
    () => flights.delete(flight),
  );
}

/** A dropped picture is landing right now. */
export function landing(): boolean {
  return flights.size > 0;
}

/** Resolves once every landing flight that runs now has settled. */
export function afterLanding(): Promise<void> {
  return Promise.allSettled([...flights]).then(() => undefined);
}
