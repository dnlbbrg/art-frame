import "./app-shell";

// The panel ships no web font: it is set in Home Assistant's own face (--ha-font-family-body, see tokens.css).

// The one allowed console line in production, reached through globalThis so the build keeps it.
globalThis.console.info("%cArt Frame Studio", "font-weight:600");
