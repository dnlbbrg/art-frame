import "./app-shell";
import { refreshArtframeIcons, registeredNow } from "./icons";

// A session open during setup never loaded the extra JS url: register the set here and redraw the sidebar icon.
if (registeredNow) void refreshArtframeIcons();

// The panel ships no web font: it is set in Home Assistant's own face (--ha-font-family-body, see tokens.css).

// The one allowed console line in production, reached through globalThis so the build keeps it.
globalThis.console.info("%cArt Frame Studio", "font-weight:600");
