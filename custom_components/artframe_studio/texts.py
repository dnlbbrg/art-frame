"""Server-side words (media browser folders, logbook lines) from the translation files.

Home Assistant offers no translation category for such words to a custom integration, so
they live under ``exceptions.<key>.message`` like the setup summary (config_flow.py). The
integration ships German and English, so a regional language ("de-CH") reads its base
language. ``async_load_texts`` fills the cache (setup and every browse do it), after that
``server_text`` is synchronous and works inside callbacks.
"""

from __future__ import annotations

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.translation import (
    async_get_cached_translations,
    async_get_translations,
)

from .const import DOMAIN


def _languages(hass: HomeAssistant) -> tuple[str, ...]:
    base = (hass.config.language or "en").split("-")[0].lower()
    return (base, "en") if base != "en" else ("en",)


async def async_load_texts(hass: HomeAssistant) -> None:
    """Load the words of the server language (and English) into Home Assistant's cache."""
    for language in _languages(hass):
        await async_get_translations(hass, language, "exceptions", [DOMAIN])


@callback
def server_text(hass: HomeAssistant, key: str, **values: object) -> str:
    """Return ``exceptions.<key>.message`` in the server language, English as fallback."""
    name = f"component.{DOMAIN}.exceptions.{key}.message"
    for language in _languages(hass):
        table = async_get_cached_translations(hass, language, "exceptions", DOMAIN)
        if (template := table.get(name)) is not None:
            return template.format(**values)
    return key


__all__ = ["async_load_texts", "server_text"]
