/** The shapes the router outlet and the shell exchange: what is shown, how it arrives and what the shell is told. */
import type { NavDirection, ParsedRoute } from "../nav";
import type { ToolbarSpec } from "../views/mobile/chrome";
import type { ViewDef } from "../views/registry";

export interface OutletEntry {
  key: string;
  def: ViewDef;
  route: ParsedRoute;
  basePath: string;
}

export interface ShowOptions {
  direction: NavDirection;
  /** Size change, first render, reduced cut: swap in one frame. */
  instant?: boolean;
}

export type LayerState = "preparing" | "incoming" | "active" | "outgoing" | "hidden";

/** Detail of `af-outlet-commit`: the page the shell names from now on. */
export interface OutletCommit {
  key: string;
  route: ParsedRoute;
  def: ViewDef;
  toolbar: ToolbarSpec | null;
}
