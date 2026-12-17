import type { ReactiveController, ReactiveControllerHost } from "lit";

/**
 * Runs a layout read once in the next frame, however often it is asked for before. A read in `updated()` lays the page
 * out while it is still being built, and again for every component that renders after it (a frame's page asked
 * for 140 ms at 4x CPU that way). In the frame callback the browser computes the layout once for the frame anyway,
 * and what the read changes still shows in that frame. Cancelled when the host leaves the page.
 */
export class FrameRead implements ReactiveController {
  private frame = 0;

  constructor(
    host: ReactiveControllerHost,
    private readonly read: () => void,
  ) {
    host.addController(this);
  }

  request(): void {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.read();
    });
  }

  hostDisconnected(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
}
