/**
 * Contract between a view and the shell's toolbar: a view tells the shell which title and
 * actions the narrow toolbar shows (search, select, upload, the selection count).
 */
export const TOOLBAR_EVENT = "af-toolbar-set";

export interface ToolbarAction {
  id: string;
  /** Icon name; an action without icon renders as a text button. */
  icon?: string;
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  /** Plain text button in the primary ink (for "Fertig"). */
  text?: boolean;
  onSelect: () => void;
}

export interface ToolbarSpec {
  /** Replaces the page title (the selection count). */
  title?: string;
  actions: ToolbarAction[];
  /** The wide toolbar's upload icon names its target ("In „Urlaub“ hochladen"); unset it says "Hochladen". */
  uploadLabel?: string;
}

/** Stable text of a spec, to dispatch only when something visible changed. */
export function toolbarSignature(spec: ToolbarSpec | null): string {
  if (!spec) return "";
  return JSON.stringify([spec.title ?? "", spec.uploadLabel ?? "", spec.actions.map((a) => [a.id, a.icon, a.label, a.pressed ?? false, a.disabled ?? false, a.text ?? false])]);
}

/**
 * A pushed page (the frame detail) offers the way back in the narrow toolbar: it dispatches this
 * window event with its toolbar title and the list it came from, and `href: null` when it leaves.
 * The toolbar shows a back chevron instead of the menu button while its title is that page's title.
 */
export const TOOLBAR_BACK_EVENT = "af-toolbar-back";

export interface ToolbarBack {
  title: string;
  href: string | null;
  /** Accessible name of the chevron ("Zu den Rahmen"). */
  label?: string;
}
