import type { DragPicture, DropHit, Rect } from "./drag-geometry";

export interface DragOptions {
  /** Where the ghost is attached (a view's shadow root): it inherits the panel's tokens from there. */
  host: ParentNode;
  /** The pressed event that may become a drag. */
  down: Pick<PointerEvent, "clientX" | "clientY" | "pointerId" | "pointerType">;
  picture: DragPicture;
  stack?: DragPicture[];
  count?: number;
  /** The source's box on screen, read again for the flight back (a strip may have scrolled). */
  source: () => Rect | null;
  /** The target under a screen point, or null. Called on every move. */
  hit: (x: number, y: number) => DropHit | null;
  /**
   * Decide a pending mouse or pen press after `DRAG_SLOP` px: "drag" lifts the picture, "scroll" hands the
   * gesture to `onScroll` (a sideways pull on a strip), null waits. Default: every move is a drag.
   */
  intent?: (dx: number, dy: number) => "drag" | "scroll" | null;
  /** A finger may lift the picture after `TOUCH_HOLD` ms of holding still; false: touch never drags. */
  touch?: boolean;
  onStart?: () => void;
  onMove?: (x: number, y: number, hit: DropHit | null) => void;
  onScroll?: (dx: number, dy: number) => void;
  /** A drop on a target that accepts, after `hit.commit`. Returns the landing box, or null to fly back. */
  onDrop?: (x: number, y: number, hit: DropHit) => Rect | null | void;
  onCancel?: () => void;
  /** Always last, after the ghost is gone. `dropped`: a target took it. `moved`: the press became a drag or scroll. */
  onEnd?: (dropped: boolean, moved: boolean) => void;
  /** Containers that scroll when the pointer nears their edge while dragging. */
  scrollers?: () => (HTMLElement | null | undefined)[];
}

export type SessionState = "pending" | "scroll" | "drag" | "ending" | "done";
