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

/** A phone held sideways: wide enough for the wide layout, too short to give it a tray and a dock bar. */
export const SHORT_VIEWPORT = "(height < 500px) and (width < 1000px)";

/**
 * Reads the panel size from context; `wide` outside a panel. A view that cannot spend a permanent strip at the
 * bottom passes `{ shortIsNarrow: true }`: on a short viewport it then reads `narrow` and flows and scrolls.
 */
export class SizeController implements ReactiveController {
  private readonly consumer: ContextConsumer<typeof sizeContext, ReactiveControllerHost & HTMLElement>;
  private readonly short?: MediaQueryList;
  constructor(
    private readonly host: ReactiveControllerHost & HTMLElement,
    options: { shortIsNarrow?: boolean } = {},
  ) {
    host.addController(this);
    this.consumer = new ContextConsumer(host, { context: sizeContext, subscribe: true });
    if (options.shortIsNarrow) this.short = globalThis.matchMedia?.(SHORT_VIEWPORT);
  }
  get value(): PanelSize {
    return this.short?.matches ? "narrow" : this.panel;
  }
  /** The size the panel itself has, whatever the viewport height: the shell shows its narrow toolbar by this, never by `value`. */
  get panel(): PanelSize {
    return this.consumer.value ?? "wide";
  }
  private readonly onShort = (): void => this.host.requestUpdate();
  hostConnected(): void {
    this.short?.addEventListener("change", this.onShort);
  }
  hostDisconnected(): void {
    this.short?.removeEventListener("change", this.onShort);
  }
}

/** Fired by modal layers so the shell can lock background scroll (detail: +1 open, -1 closed). */
export const MODAL_EVENT = "af-modal-change";
/** Fired by a docked side sheet with its width in px (0 when closed) so the content can make room. */
export const DOCK_EVENT = "af-dock-change";
/** Fired by the wide delivery dock with the height it covers at the bottom of the content (0 when empty or narrow). */
export const DOCK_HEIGHT_EVENT = "af-dock-height";
