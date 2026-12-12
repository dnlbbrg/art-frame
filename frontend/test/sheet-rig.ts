import { ContextProvider } from "@lit/context";
import { sizeContext, type PanelSize } from "../src/data/layout";

/** Panels made by the sheet tests; the tests remove them after each run. */
export const made: Element[] = [];

// inside the test DOM's 1024 x 768 viewport
export const PANEL = { top: 40, left: 256, width: 700, height: 700 };

/** A panel host at PANEL (like HA's panel area beside its sidebar) with a shadow root, at one size. */
export function panel(size: PanelSize): { host: HTMLElement; root: ShadowRoot } {
  const host = document.createElement("div");
  const r = { ...PANEL, right: PANEL.left + PANEL.width, bottom: PANEL.top + PANEL.height, x: PANEL.left, y: PANEL.top };
  host.getBoundingClientRect = () => ({ ...r, toJSON: () => r }) as DOMRect;
  const root = host.attachShadow({ mode: "open" });
  new ContextProvider(host, { context: sizeContext, initialValue: size });
  document.body.append(host);
  made.push(host);
  return { host, root };
}
