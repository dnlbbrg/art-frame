import { animate, DUR, EASE, prefersReducedMotion, SCALE } from "../../styles/motion";

/** The frame on the stage turns in place from `fromDegrees` and settles; with reduced motion it fades in instead. */
export async function turnStage(root: ParentNode, fromDegrees: number): Promise<void> {
  const frame = root.querySelector(".stage af-frame");
  if (!frame) return;
  if (prefersReducedMotion()) {
    await animate(frame, [{ opacity: 0 }, { opacity: 1 }], { duration: DUR.base, easing: EASE.std });
    return;
  }
  await animate(frame, [{ transform: `rotate(${fromDegrees}deg) scale(${SCALE.select})` }, { transform: "none" }], { duration: DUR.sweep, easing: EASE.out });
}
