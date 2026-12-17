/**
 * Shell events a view fires at the panel. A leaf module: a view imports these names without pulling
 * `app-shell.ts` (and with it the router outlet and the view registry) into its own chunk.
 */

/** Event for views that hide the bottom navigation (wall edit mode, selection mode). */
export const CHROME_EVENT = "af-chrome-hide";

/** A focused full-content mode (the image editor): the toolbar, the section navigation and the narrow dock hide. */
export const FOCUS_EVENT = "af-focus-mode";

/**
 * How a navigation writes the browser history. `push`: a new entry (every link). `replace`: the entry on screen
 * becomes the target (the next picture of a viewer). `back`: one step back when the entry before this one is exactly
 * the target, else a new entry (closing a layer). `leave`: the same step back, else the entry on screen becomes the
 * target (its page is gone or done, and the system's back must not open it again).
 */
export type NavMode = "push" | "replace" | "back" | "leave";

/** A view asks the shell to go to `detail`, an address with the panel's prefix. */
export class NavigateEvent extends CustomEvent<string> {
  constructor(
    href: string,
    readonly mode: NavMode = "push",
  ) {
    super("af-navigate", { detail: href, bubbles: true, composed: true });
  }
}
