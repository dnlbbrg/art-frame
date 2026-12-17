import { nothing } from "lit";

export type Force = "rest" | "hover" | "pressed" | "focus" | "selected" | "disabled" | "loading";
export const FORCES: { id: Force; label: string }[] = [
  { id: "rest", label: "Ruhe" },
  { id: "hover", label: "Hover" },
  { id: "pressed", label: "Gedrückt" },
  { id: "focus", label: "Fokus" },
  { id: "selected", label: "Gewählt" },
  { id: "disabled", label: "Gesperrt" },
  { id: "loading", label: "Lädt" },
];
/** Interactive states the lab forces through CDP: `data-force` on the host, `data-force-target` the shadow part. */
export const forced = (f: Force): string | typeof nothing => (f === "hover" || f === "pressed" || f === "focus" ? f : nothing);
