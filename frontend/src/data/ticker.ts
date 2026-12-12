import type { ReactiveController, ReactiveControllerHost } from "lit";
import { renders, watchPhase } from "./activity";

/** One shared one-second clock; it stops when nobody listens. */
const listeners = new Set<() => void>();
let handle = 0;

function start(): void {
  if (handle) return;
  handle = window.setInterval(() => {
    for (const fn of [...listeners]) fn();
  }, 1000);
}

function stopIfIdle(): void {
  if (listeners.size === 0 && handle) {
    window.clearInterval(handle);
    handle = 0;
  }
}

/**
 * Re-renders the host every second while connected and its layer renders (a hidden kept-alive
 * view does not tick). Read `now` for the current epoch ms.
 */
export class TickController implements ReactiveController {
  now = Date.now();
  private visible = true;
  private connected = false;
  private readonly fn = (): void => {
    this.now = Date.now();
    this.host.requestUpdate();
  };
  constructor(private readonly host: ReactiveControllerHost & HTMLElement) {
    watchPhase(host, (p) => {
      const next = renders(p);
      if (next === this.visible) return;
      this.visible = next;
      this.sync();
      if (next && this.connected) this.fn();
    });
    host.addController(this);
  }
  hostConnected(): void {
    this.connected = true;
    this.now = Date.now();
    this.sync();
  }
  hostDisconnected(): void {
    this.connected = false;
    this.sync();
  }
  private sync(): void {
    if (this.connected && this.visible) {
      listeners.add(this.fn);
      start();
    } else {
      listeners.delete(this.fn);
      stopIfIdle();
    }
  }
}
