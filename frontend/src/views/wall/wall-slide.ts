import { animate, DUR, EASE, play } from "../../styles/motion";

type Waitable = HTMLElement & { updateComplete?: Promise<unknown> };

/** What the slide needs from the wall view: its shadow root, its next render, and the three states it moves through. */
export interface SlideHost {
  root: ParentNode;
  settled: () => Promise<unknown>;
  stage: Waitable | undefined;
  /** Keep the old place's frames in the list under the stage. */
  hold: () => void;
  /** Let the list take the new place's frames. */
  release: () => void;
  /** Show (true) or drop (false) the still old place on top of the live stage. */
  ghost: (on: boolean) => void;
}

/** Where the strip goes: `dir` the way it moves, `dx` where a released swipe left it, `swiped` a swipe (slow) or a tap. */
export interface SlideMotion {
  dir: 1 | -1;
  dx: number;
  swiped: boolean;
}

/**
 * Narrow place switch (WALL-4): the old place stays as a still stage and the new one renders next
 * to it, then both move as one strip by the stage width: a released swipe settles over
 * --af-dur-slow, a tab tap over --af-dur-base so the switch is settled inside
 * the 340 ms mobile tab budget (a tap only starts about 70 ms later on a slow phone). No opacity change:
 * the backgrounds are decoded ahead (preloadPlaces), and the stage box keeps its 4 : 3 aspect.
 * `dx` is where a released swipe left the strip.
 */
export async function slidePlace(host: SlideHost, el: HTMLElement, swap: () => void, { dir, dx, swiped }: SlideMotion): Promise<void> {
  const width = el.clientWidth || 1;
  const out = -dir * width;
  const stage = host.stage;
  // The new place renders into the live stage beside the strip, where the slide starts it: its
  // photo and frames settle out of view, never under the still old place (that counted as a layout
  // shift of the whole stage, CLS 0.0575). The slide takes over from this inline offset.
  stage?.style.setProperty("transform", `translateX(${dx - out}px)`);
  // the list under the stage keeps the old place's frames until it has faded out. Its fade starts on
  // the tap itself, before the new place renders: the first visible change never waits for that
  // render and the photo's decode (it came at 79 to 97 ms on a loaded phone, the budget is 100)
  host.hold();
  const rowFade = crossFadeRow(host);
  // the still old place and the new one render in the same update: the slide starts one frame sooner
  host.ghost(true);
  swap();
  await host.settled();
  const ghostEl = host.root.querySelector<Waitable>("af-wall-stage.ghost");
  await Promise.all([ghostEl?.updateComplete, stage?.updateComplete]);
  const img = stage?.shadowRoot?.querySelector<HTMLImageElement>(".bg.current img");
  // preloaded backgrounds are ready at once; a cold one may hold the slide for one short beat
  await Promise.race([img?.decode?.().catch(() => undefined), new Promise((ok) => setTimeout(ok, DUR.hold))]);
  // the swipe moved the whole strip; from here the two stages move on their own, starting where it was
  el.style.removeProperty("transform");
  // fill backwards only, so the new stage keeps no stacking context after the slide; the old one
  // holds its end position inline, so it never snaps back over the new place before it is removed
  const opts = { duration: swiped ? DUR.slow : DUR.base, easing: EASE.out, fill: "backwards" as const };
  if (ghostEl) ghostEl.style.transform = `translateX(${out}px)`;
  const slides = [
    ghostEl ? animate(ghostEl, [{ transform: `translateX(${dx}px)` }, { transform: `translateX(${out}px)` }], opts) : null,
    stage ? animate(stage, [{ transform: `translateX(${dx - out}px)` }, { transform: "none" }], opts) : null,
  ];
  stage?.style.removeProperty("transform");
  await Promise.all([...slides, rowFade]);
  host.ghost(false);
}

/**
 * Narrow place switch, the list under the stage: it fades out over 100 ms as the
 * stage starts to slide, takes the new place's frames and fades in over 140 ms. Its height is held
 * at the old one meanwhile, so nothing below jumps; a taller new list simply grows.
 */
async function crossFadeRow(host: SlideHost): Promise<void> {
  const section = (): HTMLElement | null => host.root.querySelector<HTMLElement>("section.frames-here");
  const old = section();
  if (old) {
    old.style.minHeight = `${old.offsetHeight}px`;
    // the fade starts before the held row renders: the old cards stop taking taps right away
    old.inert = true;
  }
  const fadeOut = old ? play(old, [{ opacity: 1 }, { opacity: 0 }], { duration: DUR.fadeOut, easing: EASE.in, fill: "forwards" }) : null;
  await fadeOut?.finished.catch(() => undefined);
  host.release();
  await host.settled();
  const next = section();
  // a list that was scrolled sideways starts the new place at its first frame
  const row = next?.querySelector<HTMLElement>(".row");
  if (row) row.scrollLeft = 0;
  const fadeIn = next ? play(next, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR.fast, easing: EASE.out }) : null;
  fadeOut?.cancel();
  await fadeIn?.finished.catch(() => undefined);
  (next ?? old)?.style.removeProperty("min-height");
}
