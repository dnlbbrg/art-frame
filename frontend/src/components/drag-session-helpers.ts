import { SIZE } from "../styles/sizes";

export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** Scrolls every container whose edge the pointer nears, faster the closer it gets; true when one moved. */
export function scrollTowardPointer(els: HTMLElement[], x: number, y: number): boolean {
  const edge = SIZE.dragFinger * 2;
  let moved = false;
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (x < r.left || x > r.right || y < r.top - edge || y > r.bottom + edge) continue;
    const speed = (d: number): number => (d < edge ? Math.ceil((edge - Math.max(0, d)) / 4) : 0);
    const dy = speed(r.bottom - y) - speed(y - r.top);
    const dx = speed(r.right - x) - speed(x - r.left);
    if (dy && el.scrollHeight > el.clientHeight) {
      el.scrollTop += dy;
      moved = true;
    }
    if (dx && el.scrollWidth > el.clientWidth) {
      el.scrollLeft += dx;
      moved = true;
    }
  }
  return moved;
}

/** The click guard armed by the last drag, until its timeout or the next press. */
let clickGuard: ((e: Event) => void) | null = null;

export function releaseClickGuard(): void {
  if (clickGuard) window.removeEventListener("click", clickGuard, { capture: true });
  clickGuard = null;
}

/** A drag or a scroll that ends over its source is no click on it (the click follows the release in the same task). */
export function swallowClick(): void {
  releaseClickGuard();
  const stop = (e: Event): void => {
    e.stopPropagation();
    e.preventDefault();
    releaseClickGuard();
  };
  clickGuard = stop;
  window.addEventListener("click", stop, { capture: true });
  window.setTimeout(() => clickGuard === stop && releaseClickGuard(), 0);
}
