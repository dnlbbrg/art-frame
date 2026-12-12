/**
 * Layer phase of a kept-alive view. The router outlet provides the phase of
 * each layer; views and controllers consume it so a hidden view neither renders, ticks nor listens
 * to the window. Outside the outlet (tests, the kit, a lone view) the phase is "active".
 */
import { ContextConsumer, createContext } from "@lit/context";
import type { ReactiveController, ReactiveControllerHost } from "lit";

export type LayerPhase = "preparing" | "incoming" | "active" | "outgoing" | "hidden";

export const layerPhaseContext = createContext<LayerPhase>("af-layer-phase");

/** The view may render. */
export const renders = (p: LayerPhase): boolean => p !== "hidden";
/** The view owns global input (keyboard, paste, drop). */
const interactive = (p: LayerPhase): boolean => p === "incoming" || p === "active";
/** The view may show fixed overlays. */
const settled = (p: LayerPhase): boolean => p === "active";

export interface ActivityHooks {
  /** Phase entered incoming or active (commit frame, or connect when active). */
  activate?: () => void;
  /** Phase left incoming or active, and on disconnect while interactive. */
  deactivate?: () => void;
  /** Every phase change. */
  phase?: (p: LayerPhase) => void;
}

/** Lifecycle for a view: `activate` / `deactivate` around `interactive`, plus the phase itself. */
export class ActivityController implements ReactiveController {
  private current: LayerPhase = "active";
  private provided = false;
  private on = false;
  private connected = false;

  constructor(
    private readonly host: ReactiveControllerHost & HTMLElement,
    private readonly hooks: ActivityHooks = {},
  ) {
    // The consumer first: its request on connect is answered before this controller connects, so
    // a view connecting inside a hidden layer never sees a spurious activate.
    new ContextConsumer(host, {
      context: layerPhaseContext,
      subscribe: true,
      callback: (p) => {
        this.provided = true;
        this.set(p);
      },
    });
    host.addController(this);
  }

  get phase(): LayerPhase {
    return this.current;
  }
  get interactive(): boolean {
    return interactive(this.current);
  }
  get settled(): boolean {
    return settled(this.current);
  }
  get renders(): boolean {
    return renders(this.current);
  }

  hostConnected(): void {
    this.connected = true;
    // Without a provider the view is simply active; a provider answers synchronously on connect.
    if (!this.provided) this.current = "active";
    this.sync();
  }

  hostDisconnected(): void {
    this.connected = false;
    if (this.on) {
      this.on = false;
      this.hooks.deactivate?.();
    }
  }

  private set(p: LayerPhase): void {
    if (p === this.current && this.on === (this.connected && interactive(p))) return;
    const was = this.current;
    this.current = p;
    if (was !== p) this.hooks.phase?.(p);
    this.sync();
    if (renders(p) && !renders(was)) this.host.requestUpdate();
  }

  private sync(): void {
    if (!this.connected) return;
    const want = interactive(this.current);
    if (want === this.on) return;
    this.on = want;
    if (want) this.hooks.activate?.();
    else this.hooks.deactivate?.();
  }
}

/** Subscribe a controller to the layer phase of its host (no lifecycle hooks). */
export function watchPhase(host: ReactiveControllerHost & HTMLElement, onPhase: (p: LayerPhase) => void): void {
  new ContextConsumer(host, { context: layerPhaseContext, subscribe: true, callback: onPhase });
}
