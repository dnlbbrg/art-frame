/**
 * The wide wall in view mode (af-wall-stage): a filling stage whose box is wider than the photo (3 : 2) shows the
 * photo's whole width, from page edge to page edge, and crops its top and bottom around the frames.
 */
import type { ReactiveController, ReactiveControllerHost } from "lit";
import { cropWindow, PHOTO_ASPECT, type Rect } from "./geometry";

/**
 * The window of the wide wall: a box wider than the photo shows the photo's whole width and crops its top and bottom
 * around the frames. A box as wide as the photo or narrower shows all of it.
 * shortcut: frames spread over more height than the box shows are cut at the top or bottom; the edit mode shows the
 * whole photo, upgrade when a wall needs every frame in view mode too.
 */
export function wideWindow(boxes: Rect[], boxAspect: number): Rect {
  if (!(boxAspect > PHOTO_ASPECT)) return { x: 0, y: 0, w: 1, h: 1 };
  return cropWindow(boxes, boxAspect, { minWidth: 1 });
}

/** The stage's state that decides the window. */
interface StageMode {
  fill: boolean;
  editing: boolean;
  crop: boolean;
  zoom: boolean;
}

/**
 * Measures the width over height of the stage's box (`.fit`) and updates the stage when it changes. `swap` runs before
 * a filling stage renders a change of mode, so the photo glides between the wide window and the whole photo.
 */
export class BoxAspectController implements ReactiveController {
  /** Width over height of the box; 0 until measured. */
  aspect = 0;
  private observer?: ResizeObserver;
  private observed?: Element;
  private editing?: boolean;

  constructor(
    private readonly host: ReactiveControllerHost & StageMode,
    private readonly box: () => Element | null | undefined,
    private readonly swap: () => void,
  ) {
    host.addController(this);
  }

  hostConnected(): void {
    this.observer = new ResizeObserver(() => this.measure());
  }

  hostUpdate(): void {
    if (this.editing !== undefined && this.editing !== this.host.editing && this.host.fill) this.swap();
    this.editing = this.host.editing;
  }

  hostUpdated(): void {
    const el = this.box() ?? undefined;
    if (el === this.observed) return;
    this.observer?.disconnect();
    if (el) this.observer?.observe(el);
    this.observed = el;
  }

  hostDisconnected(): void {
    this.observer?.disconnect();
    this.observed = undefined;
  }

  /** A filling stage in view mode, without crop or zoom, whose box is wider than the photo shows the wide window. */
  get wide(): boolean {
    const s = this.host;
    return s.fill && !s.editing && !s.crop && !s.zoom && this.aspect > PHOTO_ASPECT;
  }

  private measure(): void {
    const r = this.box()?.getBoundingClientRect();
    const aspect = r && r.height > 0 ? r.width / r.height : 0;
    if (Math.abs(aspect - this.aspect) <= 0.0001) return;
    this.aspect = aspect;
    this.host.requestUpdate();
  }
}
