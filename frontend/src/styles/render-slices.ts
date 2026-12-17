/**
 * Slices a page that is built in the background (the outlet's idle pre-render marks its layer `data-warm` while
 * it is `preparing`). Lit renders a view and every component below it in one chain of microtasks, which no tap
 * can interrupt: a warm page took 300 ms at 4x CPU and held every tap behind it. While such a page builds, a
 * component's update waits for the next task once the current slice has used `SLICE_MS`, so a task stays short
 * and a tap is answered between two slices. Only components inside a layer that is still preparing wait; the
 * page on screen, and a warm page the person opens meanwhile, are never sliced.
 */
export const SLICE_MS = 24;

let sliceStart = 0;
let boundary: Promise<void> | null = null;

/** True while `node` sits in a layer that is pre-rendered and has not been shown. */
function inBackground(node: Node): boolean {
  for (let n: Node | null = node; n; n = (n as Element).assignedSlot ?? n.parentNode ?? (n as ShadowRoot).host ?? null) {
    if (n instanceof HTMLElement && n.hasAttribute("data-warm")) return n.dataset.state === "preparing";
  }
  return false;
}

/**
 * Runs `update` for `node` now, or, when the slice is used up and `node` builds in the background, at the start of
 * the next one. Every waiter asks again when its turn comes: the first of a new slice may use it up.
 */
export function inSlices(node: Node, update: () => void | Promise<unknown>): void | Promise<unknown> {
  if (!inBackground(node)) return update();
  const now = performance.now();
  if (!sliceStart) {
    sliceStart = now;
    // the next task is a new slice
    setTimeout(() => (sliceStart = 0));
  }
  if (now - sliceStart < SLICE_MS) return update();
  boundary ??= new Promise<void>((done) => setTimeout(done)).then(() => {
    boundary = null;
    sliceStart = 0;
  });
  return boundary.then(() => inSlices(node, update));
}
