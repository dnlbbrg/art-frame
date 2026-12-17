/** A touch screen without a pointer that hovers: nothing may wait for a hover there. */
export const noHover = (): boolean => typeof matchMedia === "function" && matchMedia("(hover: none)").matches;
