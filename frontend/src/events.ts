/**
 * Shell events a view fires at the panel. A leaf module: a view imports these names without pulling
 * `app-shell.ts` (and with it the router outlet and the view registry) into its own chunk.
 */

/** Event for views that hide the bottom navigation (wall edit mode, selection mode). */
export const CHROME_EVENT = "af-chrome-hide";

/** A focused full-content mode (the image editor): the toolbar, the section navigation and the narrow dock hide. */
export const FOCUS_EVENT = "af-focus-mode";
