/** The page address serve-and-shoot opens for one state: mock transport, fixture, theme, route, language. */
export const stateUrl = (port, { fixture, route, dark = false, lang = "de" }) =>
  `http://127.0.0.1:${port}/?${new URLSearchParams({ mock: "1", fixture, dark: dark ? "1" : "0", path: `/${route}`, kit: "1", lang })}`;
