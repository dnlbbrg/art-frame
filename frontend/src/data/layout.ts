import { ContextConsumer, createContext } from "@lit/context";
import type { ReactiveController, ReactiveControllerHost } from "lit";

export type PanelSize = "narrow" | "medium" | "wide";

/** Width thresholds of the panel itself, not of the viewport. */
export function sizeForWidth(width: number): PanelSize {
  if (width < 600) return "narrow";
  if (width < 1200) return "medium";
  return "wide";
}

export const sizeContext = createContext<PanelSize>(Symbol.for("artframe-studio-size"));

/** Reads the panel size from context; `wide` outside a panel. */
export class SizeController implements ReactiveController {
  private readonly consumer: ContextConsumer<typeof sizeContext, ReactiveControllerHost & HTMLElement>;
  constructor(host: ReactiveControllerHost & HTMLElement) {
    host.addController(this);
    this.consumer = new ContextConsumer(host, { context: sizeContext, subscribe: true });
  }
  get value(): PanelSize {
    return this.consumer.value ?? "wide";
  }
  hostConnected(): void {}
}

/** Fired by modal layers so the shell can lock background scroll (detail: +1 open, -1 closed). */
export const MODAL_EVENT = "af-modal-change";
/** Fired by a docked side sheet with its width in px (0 when closed) so the content can make room. */
export const DOCK_EVENT = "af-dock-change";
/** Fired by the wide delivery dock with the height it covers at the bottom of the content (0 when empty or narrow). */
export const DOCK_HEIGHT_EVENT = "af-dock-height";
