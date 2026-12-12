/**
 * Wall backgrounds decoded ahead of a place switch (WALL-4). A stage shows a decoded background at
 * once, without its load fade, so switching places on narrow never flashes the photo.
 */
const decoded = new Set<string>();
const pending = new Map<string, Promise<void>>();

/** Whether `url` was decoded by `preloadBackground` (or reported loaded by a stage). */
export function isDecoded(url: string): boolean {
  return decoded.has(url);
}

/** Record a background a stage has shown, so the next stage with it skips the fade. */
export function markDecoded(url: string): void {
  if (url) decoded.add(url);
}

/** Fetch and decode one background; resolves when it is ready or failed (a failure is not cached). */
export function preloadBackground(url: string): Promise<void> {
  if (!url || decoded.has(url)) return Promise.resolve();
  const known = pending.get(url);
  if (known) return known;
  if (typeof Image !== "function") return Promise.resolve();
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  const done = (img.decode ? img.decode() : Promise.reject(new Error("no decode")))
    .then(() => void decoded.add(url))
    .catch(() => undefined)
    .finally(() => pending.delete(url));
  pending.set(url, done);
  return done;
}

/**
 * Neighbours of the shown place first (they are one tap or swipe away), every other background
 * when the browser is idle. `urls` is in place order; `index` is the shown place.
 */
export function preloadPlaces(urls: string[], index: number): void {
  const near = [urls[index], urls[index + 1], urls[index - 1]].filter((u): u is string => !!u);
  for (const url of near) void preloadBackground(url);
  const rest = urls.filter((u) => u && !near.includes(u) && !decoded.has(u));
  if (rest.length === 0) return;
  const run = (): void => {
    for (const url of rest) void preloadBackground(url);
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 200);
}

/** Tests only: forget every decoded background. */
export function resetPreload(): void {
  decoded.clear();
  pending.clear();
}
