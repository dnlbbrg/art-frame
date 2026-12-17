import { DUR, EASE, EASE_NAV, play } from "../../styles/motion";

/** The old scope's parts fade out and drift `drift` px against the switch direction; they hold their end state until removed. */
export function fadeOutParts(parts: readonly HTMLElement[], drift: number): (Animation | null | undefined)[] {
  return parts.map((el) => {
    const base = el.style.transform || "translateY(0px)";
    return play(
      el,
      [
        { opacity: 1, transform: base },
        { opacity: 0, transform: `${base} translateY(${-drift}px)` },
      ],
      { duration: DUR.fadeOut, easing: EASE.std, fill: "forwards" },
    );
  });
}

/** The new scope's parts fade in from the other side of the drift. */
export function fadeInParts(parts: readonly HTMLElement[], drift: number): (Animation | null | undefined)[] {
  return parts.map((el) => {
    el.style.opacity = "";
    return play(
      el,
      [
        { opacity: 0, transform: `translateY(${drift}px)` },
        { opacity: 1, transform: "none" },
      ],
      { duration: DUR.tab, easing: EASE_NAV },
    );
  });
}
