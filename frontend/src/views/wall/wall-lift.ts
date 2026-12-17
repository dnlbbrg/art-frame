import { shellQuery } from "../nav-ready";

/**
 * What the wall pushes up on the shell around it: the dock above the wide tray (`--af-selbar-lift` on `af-dock`) and
 * the toasts above the phone edit bar (`--af-toast-lift` on the panel, which `af-toast-host` reads). Both are given
 * back when the wall leaves.
 */
export class WallLift {
  private dock = "";
  private toasts = "";
  /** Kept, since a disconnected wall can no longer find them. */
  private dockEl: HTMLElement | null = null;
  private panelEl: HTMLElement | null = null;

  constructor(private readonly host: Element) {}

  /** The dock floats this far higher, "" when it sits at the bottom. */
  dockAbove(lift: string): void {
    if (lift === this.dock) return;
    this.dock = lift;
    if (lift) {
      this.dockEl = shellQuery<HTMLElement>(this.host, "af-dock");
      this.dockEl?.style.setProperty("--af-selbar-lift", lift);
    } else {
      this.dockEl?.style.removeProperty("--af-selbar-lift");
      this.dockEl = null;
    }
  }

  /** The toasts stand this far higher, "" when nothing of the wall sits at the bottom. */
  toastsAbove(lift: string): void {
    if (lift === this.toasts) return;
    this.toasts = lift;
    if (lift) {
      // the toast host sits in the panel's shadow root; the property goes on the panel, which no render of the shell rewrites
      const root = shellQuery<HTMLElement>(this.host, "af-toast-host")?.getRootNode();
      this.panelEl = root instanceof ShadowRoot ? (root.host as HTMLElement) : null;
      this.panelEl?.style.setProperty("--af-toast-lift", lift);
    } else {
      this.panelEl?.style.removeProperty("--af-toast-lift");
      this.panelEl = null;
    }
  }

  release(): void {
    this.dockAbove("");
    this.toastsAbove("");
  }
}
