/**
 * The page address serve-and-shoot opens for one state: mock transport, fixture, theme, route, language. `clock` ("12", "24"),
 * `numbers` (Home Assistant's number_format) and `week` (first_weekday) stand in for the profile settings of hass.locale.
 */
export const stateUrl = (port, { fixture, route, dark = false, lang = "de", clock = "24", numbers = "language", week = "language" }) =>
  `http://127.0.0.1:${port}/?${new URLSearchParams({ mock: "1", fixture, dark: dark ? "1" : "0", path: `/${route}`, kit: "1", lang, clock, numbers, week })}`;
